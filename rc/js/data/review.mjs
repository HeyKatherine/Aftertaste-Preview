import {preview,project} from './migration.mjs?v=7b';
import {splitName} from '../services/dianping.mjs';
import {normalizePhoto} from './db.mjs';

// Propose inferred names only here. The migration engine still rejects implicit merges.
export function analyse(source){
  const report=preview(source);
  if(typeof source.includePhotos!=='boolean'||!Array.isArray(source.photos))
    throw Error('缺少照片清单或备份类型，请使用旧版导出的 JSON 文件');
  for(const w of source.wishes){
    if(typeof w.content!=='string')throw Error('心愿内容格式异常，请检查备份');
  }
  const byId=new Map(source.restaurants.map(r=>[r.id,r]));
  const groups=new Map();
  for(const r of source.restaurants){
    const [name,branch]=splitName(r.name.trim());
    const explicit=r.brand?.trim();
    if(!explicit&&!branch)continue;
    const brand=explicit||name;
    if(!groups.has(brand))groups.set(brand,{brand,rows:[],inferred:false});
    const group=groups.get(brand);
    group.rows.push(r);
    if(!explicit)group.inferred=true;
  }
  const candidates=[...groups.values()].filter(g=>g.rows.length>1);
  const linked=source.wishes.filter(w=>byId.has(w.linkedRestaurantId)&&typeof w.content==='string'&&w.content.trim());
  return {report,byId,candidates,linked};
}

// Decode one image at a time. No photo bytes are needed for the text preview.
export async function checkPhotos(source,progress,release=()=>{}){
  const bad=[];
  const photos=source.photos||[];
  for(let i=0;i<photos.length;i++){
    if(!progress(i,photos.length))return null;
    let photo;
    try{photo=await normalizePhoto(photos[i]);}catch{bad.push(photos[i].id);}
    release(i,photo);
    if(i%20===19)await new Promise(resolve=>setTimeout(resolve,0));
  }
  return bad;
}

export function review(source,groups=[],dishes=new Set()){
  const {byId,candidates,linked}=analyse(source);
  const brands=new Map();
  for(const ids of groups){
    const candidate=candidates.find(g=>g.rows.some(r=>r.id===ids[0]));
    const allowed=new Set(candidate?.rows.map(r=>r.id));
    if(!candidate||ids.some(id=>!allowed.has(id)))throw Error('请选择同一品牌的门店');
    for(const id of ids)brands.set(id,candidate.brand);
  }
  const restaurants=source.restaurants.map(r=>brands.has(r.id)?{...r,brand:brands.get(r.id)}:r);
  const result=project({...source,restaurants},groups);
  const targets=new Map();
  for(const r of result.restaurants){
    r.legacy.records=r.addresses.map(a=>byId.get(a.id));
    for(const a of r.addresses)targets.set(a.id,r);
  }
  for(const w of linked)if(dishes.has(w.id)){
    const r=targets.get(w.linkedRestaurantId);
    const text=w.content.trim();
    if(!r.dishes.includes(text))r.dishes.push(text);
  }
  const total=rows=>rows.reduce((sum,r)=>sum+(r.visitCount||0),0);
  const visits=total(source.restaurants);
  if(targets.size!==byId.size||visits!==total(result.restaurants)||
    result.wishes.length!==source.wishes.length||
    result.wishes.some(w=>targets.get(w.legacyRestaurantId)?.id!==(w.linkedRestaurantId??undefined))||
    source.restaurants.some(r=>!targets.has(r.id)||(r.photos||[]).some(id=>!targets.get(r.id).photos.includes(id))))
    throw Error('门店、到访、心愿或照片关联核对失败');
  return {...result,visits};
}
