import {parseShare,norm,categoryFor,shopId} from '../../js/services/dianping.mjs';
import {cityName} from '../../js/services/find.mjs';
import {knownBranch} from '../../js/services/branches.mjs';
import {recorded,editVisitNote} from './collection.mjs';

import {catalog} from './dot-catalog.mjs';
import {requestFields,requireValue,profileLabels,profileValues} from './dot-fields.mjs';
// Construct a new restaurant or a replacement without mutating the active library.
export function prepareChange(model,input,today,photoIds=[]){
  const x=requestFields(input),{kind,name,value}=x;
  const r=model.shops.find(s=>s.id===x.id);
  if(kind!=='add')requireValue(r&&r.name.trim()===name,'餐厅已更改，请重新查询');
  let next,description=value;
  if(kind==='add'||kind==='branch'){
    const f=parseShare(value);
    requireValue(!value||f.urls.length===1,'请粘贴一条完整点评分享，或留空');
    const city=cityName(x.city||f.city),street=x.street||f.street;
    const address={id:crypto.randomUUID(),city,street,name:x.branch||f.branch,district:f.district,
      url:f.url,dianpingId:shopId(f.url),location:null};
    if(f.url)requireValue(!model.shops.some(s=>s.addresses.some(a=>a.url===f.url||
      address.dianpingId&&(a.dianpingId||shopId(a.url))===address.dianpingId)),'该点评门店已经收藏');
    if(kind==='add'){
      requireValue(!model.shops.some(s=>norm(s.name)===norm(name)),'已有同名餐厅，请改用添加分店');
      const c=x.category||categoryFor(f.subcategory,model.rules);
      const cuisine=model.categories.includes(c)?c:model.categories.includes('其他')?'其他':'';
      next={id:Math.max(100,...model.shops.map(s=>s.id),...(model.removed||[]).map(s=>s.id))+1,
        name,status:'wishlist',myRating:'',cuisine,subcategory:f.subcategory,pricePerPerson:Number(f.price)||null,
        dianpingRating:f.stars,notes:'',addresses:street||city||f.url||address.name?[address]:[],
        addedAt:today,tags:[],scene:[],links:[],photos:[],dishes:[],visitCount:0,lastVisitAt:null};
      description=[cuisine,f.price&&'¥'+f.price+'/人',f.stars].filter(Boolean).join(' · ');
    }else{
      requireValue(city&&street,'分店需要城市和详细地址');
      requireValue(!knownBranch(r.addresses,address,r.name),'门店已经存在');
      next={...r,addresses:[...r.addresses,address]};description='';
    }
    description=[description,f.name&&'点评店名 '+f.name,address.name,city,street,f.url&&'含点评链接'].filter(Boolean).join(' · ');
  }else if(kind==='profile'){
    const current=profileValues(catalog({shops:[r]})[0]);
    const lines=[];
    next={...r};
    for(const [field,{before,after}] of Object.entries(x.changes)){
      requireValue(current[field]===before,profileLabels[field]+'已更改，请拒绝并让 Dot 重新查询');
      if(field==='name'){
        requireValue(!model.shops.some(s=>s.id!==r.id&&norm(s.name)===norm(after)),'已有同名餐厅，请核对');
        next.name=after;
      }
      if(field==='category'){
        requireValue(!after||model.categories.includes(after),'食单中没有分类「'+after+'」，请先在手机添加');
        next.cuisine=after;
      }
      if(field==='rating'){
        requireValue(r.status==='visited','请先记录到访，再调整评价');
        next.myRating=after==='心头好'?'必回访':after;
      }
      if(field==='price')next.pricePerPerson=after?Number(after):null;
      if(field==='subcategory')next.subcategory=after;
      if(field==='dishes')next.dishes=after?after.split('、'):[];
      if(field==='scenes')next.scene=after?after.split('、'):[];
      lines.push(profileLabels[field]+' · '+(before||'未填写')+' → '+(after||'清空'));
    }
    description=(r.addresses.length>1?'全部 '+r.addresses.length+' 家门店共用\n':'')+lines.join('\n');
  }else if(kind==='album'){
    next={...r,photos:[...(r.photos||[]),...photoIds]};
    description='追加到餐厅相册 · '+x.photos.length+' 张';
  }else if(kind==='visitPhotos'){
    const notes=r.visitNotes||[],index=notes.findIndex(n=>n.date===x.date);
    const existing=index>=0||r.lastVisitAt===x.date||r.visitDates?.includes(x.date);
    if(index>=0){
      const note=notes[index];
      next=editVisitNote(r,index,[note.text,value].filter(Boolean).join('\n'),[...(note.photoIds||[]),...photoIds]);
    }else if(existing){
      // Preserve the last note position used by legacy visit undo.
      const at=r.undoVisit?.hasNote&&r.undoVisit.date!==x.date?Math.max(0,notes.length-1):notes.length;
      next={...r,photos:[...(r.photos||[]),...photoIds],visitNotes:notes.slice()};
      next.visitNotes.splice(at,0,{date:x.date,text:value,photoIds});
      if(r.undoVisit?.date===x.date)next.undoVisit={...r.undoVisit,hasNote:true};
    }else next=recorded(r,x.date,r.myRating||'',today,value,photoIds);
    description=x.date+' · '+(existing?'追加到已有到访':'新增到访')+' · '+x.photos.length+' 张'+(value?'\n'+value:'');
  }else if(kind==='visit'){
    next=recorded(r,x.date,r.myRating||'',today,value);
    description=x.date+' '+value;
  }else if(kind==='rate'){
    requireValue(r.status==='visited','请先记录到访，再调整评价');
    next={...r,myRating:value==='心头好'?'必回访':value};
  }else if(kind==='dish'){
    const dishes=[...new Set([...(r.dishes||[]),...value.split(/[、，,\n]/).map(v=>v.trim()).filter(Boolean)])];
    requireValue(dishes.length>(r.dishes||[]).length,'推荐菜已存在');
    next={...r,dishes};
  }else if(kind==='note'){
    next={...r,notes:[r.notes,value].filter(Boolean).join('\n')};
  }else if(kind==='price'){
    next={...r,pricePerPerson:Number(value)};
  }
  return {next,description};
}
