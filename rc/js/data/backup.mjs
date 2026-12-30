// Full files: ASCII prefix + byte length of JSON envelope + original image bytes.
// Blob slices keep the photo library out of one giant base64 string on mobile.
const prefix='AFTERTASTE2\n', encoder=new TextEncoder();
const limit=64*1024*1024;
function check(ok,message='备份结构不完整或已损坏'){if(!ok)throw Error(message)}
const object=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
const strings=x=>Array.isArray(x)&&x.every(v=>typeof v==='string');
const all=m=>[...m.shops,...m.removed];
const ids=m=>[...new Set(all(m).flatMap(r=>r.photos))];
const safeId=x=>Number.isSafeInteger(x)||typeof x==='string'&&x.length>0;
const price=p=>p==null||Number.isFinite(p)&&p>=0;
const digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');
export const fingerprint=value=>digest(encoder.encode(JSON.stringify(value)));
function validate(m){
  check(object(m)&&Array.isArray(m.shops)&&Array.isArray(m.removed)&&Array.isArray(m.wishes)&&strings(m.categories));
  for(const map of [m.rules,m.renames])check(object(map)&&strings(Object.values(map)));
  check(m.wishes.every(w=>object(w)&&typeof w.content==='string'));
  if(m.migration)for(const k of ['before','restaurants','addresses','photos','visits','wishes'])check(Number.isSafeInteger(m.migration[k]));
  const seen=new Set();
  for(const r of all(m)){
    check(object(r)&&Number.isSafeInteger(r.id)&&!seen.has(r.id),'餐厅编号无效或重复');
    seen.add(r.id);
    check(typeof r.name==='string'&&r.name.trim()&&['visited','wishlist'].includes(r.status)&&price(r.pricePerPerson));
    for(const key of ['name','notes','cuisine','subcategory','lastVisitAt','myRating','addedAt'])check(r[key]==null||typeof r[key]==='string');
    for(const key of ['scene','tags','dishes','visitDates'])check(r[key]==null||strings(r[key]));
    if(r.visitNotes!=null)check(Array.isArray(r.visitNotes)&&r.visitNotes.every(n=>
      object(n)&&typeof n.text==='string'&&(n.date===null||typeof n.date==='string')),'到访笔记格式异常');
    if(r.undoVisit?.hasNote!=null)check(typeof r.undoVisit.hasNote==='boolean'&&(!r.undoVisit.hasNote||r.visitNotes?.length));
    check(r.visitCount==null||Number.isSafeInteger(r.visitCount)&&r.visitCount>=0);
    check(strings(r.photos)&&r.photos.every(Boolean)&&(!r.coverId||r.photos.includes(r.coverId)),'照片或封面引用异常');
    for(const n of r.visitNotes||[])if(n.photoIds!=null)
      check(strings(n.photoIds)&&new Set(n.photoIds).size===n.photoIds.length&&n.photoIds.every(id=>r.photos.includes(id)),'到访笔记的照片引用异常');
    check(Array.isArray(r.addresses));
    if(r.legacy?.records)check(Array.isArray(r.legacy.records)&&r.legacy.records.every(x=>object(x)&&(x.notes==null||typeof x.notes==='string')));
    if(r.undoVisit)check(object(r.undoVisit.before)&&['visited','wishlist'].includes(r.undoVisit.before.status)&&
      Number.isSafeInteger(r.undoVisit.before.visitCount)&&(r.undoVisit.date==null||typeof r.undoVisit.date==='string'));
    const branches=new Set();
    for(const a of r.addresses){
      check(object(a)&&safeId(a.id)&&!branches.has(a.id),'门店编号无效或重复');
      branches.add(a.id);
      for(const k of ['name','street','city','district','url'])check(a[k]==null||typeof a[k]==='string');
      const p=a.location;
      check(p==null||Number.isFinite(p.lat)&&Math.abs(p.lat)<=90&&Number.isFinite(p.lng)&&Math.abs(p.lng)<=180,'门店坐标异常');
    }
  }
}
// Keep discovery state per library. Never carry raw search responses or credentials.
function portableDiscovery(d){
  if(d===undefined)return;
  check(object(d)&&typeof d.monthly==='boolean'&&strings(d.cities)&&
    [d.include,d.exclude].every(ids=>Array.isArray(ids)&&ids.every(Number.isSafeInteger))&&
    Array.isArray(d.ignored)&&Array.isArray(d.history),'分店检查记录异常');
  const ignored=d.ignored.map(x=>{
    check(object(x)&&Number.isSafeInteger(x.shopId)&&strings([x.name,x.city,x.street,x.amapId]));
    const {shopId,name,city,street,amapId}=x;
    return {shopId,name,city,street,amapId};
  });
  const history=d.history.slice(0,6).map(h=>{
    check(object(h)&&typeof h.complete==='boolean'&&[h.at,h.checked,h.found].every(n=>Number.isSafeInteger(n)&&n>=0)&&h.at<=8640000000000000);
    const {at,checked,found,complete}=h;
    return {at,checked,found,complete};
  });
  return {monthly:d.monthly,include:d.include,exclude:d.exclude,cities:d.cities,ignored,history};
}
export function snapshot(model,light=false){
  const {shops,removed=[],categories,rules={},renames={},wishes=[],migration}=model;
  // Device settings, clipboard permission, map credentials and old backup meta never travel.
  const m=JSON.parse(JSON.stringify({shops,removed,categories,rules,renames,wishes,migration,discovery:portableDiscovery(model.discovery)},
    (k,v)=>/^(?:apiKey|amapKey|securityJsCode|securityCode|mapKey|meta|__proto__)$/i.test(k)?undefined:v));
  for(const r of all(m)){
    r.photos??=[];
    if(light){
      r.photos=[];r.coverId=null;
      for(const n of r.visitNotes||[])delete n.photoIds;
      for(const old of r.legacy?.records||[]){old.photos=[];delete old.coverId}
    }
  }
  validate(m);
  return m;
}
export function summary(m){
  return {shops:m.shops.length,addresses:m.shops.reduce((s,r)=>s+r.addresses.length,0),
    visits:m.shops.reduce((s,r)=>s+(r.visitCount||0),0),photos:ids(m).length,
    removed:m.removed.length,wishes:m.wishes.length,categories:m.categories.length};
}
async function photoHash(blob){
  check(blob instanceof Blob&&blob.size>0&&/^image\/(jpeg|png|webp|gif|avif|heic|heif)$/i.test(blob.type),'照片缺失或格式异常，请检查原库照片');
  const image=await createImageBitmap(blob).catch(()=>null);
  check(image,'照片无法解码，已停止处理');image.close();
  return digest(await blob.arrayBuffer());
}
// Optional v2 envelope extension. Never serialize an entire browser settings object.
function portableSettings(value){
  if(value===undefined)return undefined;
  const valid=ok=>check(ok,'备份中的偏好设置或城市记录异常');
  valid(object(value)&&object(value.cities)&&typeof value.clipboard==='boolean');
  const {radius,theme,city,clipboard,recent}=value;
  valid([0,500,1000,3000,5000].includes(radius)&&['','light','dark'].includes(theme));
  valid(city===null||typeof city==='string'&&city.length<=100);
  const cities={};
  for(const [id,name] of Object.entries(value.cities)){
    valid(/^[1-9]\d*$/.test(id)&&typeof name==='string'&&/^[一-鿿]{2,20}$/.test(name));
    cities[id]=name;
  }
  const settings={cities,radius,theme,city,clipboard};
  if(recent!==undefined){
    valid(Array.isArray(recent)&&recent.length<=3);
    settings.recent=recent.map(p=>{
      valid(object(p)&&typeof p.name==='string'&&typeof p.street==='string'&&
        Number.isFinite(p.lat)&&Math.abs(p.lat)<=85.05113&&Number.isFinite(p.lng)&&Math.abs(p.lng)<=180);
      return {name:p.name,street:p.street,lat:p.lat,lng:p.lng};
    });
  }
  return settings;
}
export async function pack(model,light,read,progress=()=>{},settings){
  const m=snapshot(model,light), keys=ids(m), photos=[], parts=[];
  for(const id of keys){
    progress(photos.length+1,keys.length);
    const blob=await read(id);
    photos.push({id,type:blob?.type,size:blob?.size,hash:await photoHash(blob)});
    parts.push(blob);
  }
  const data={version:2,kind:light?'text':'full',model:m,photos,settings:portableSettings(settings)};
  const hash=await fingerprint(data);
  const header=encoder.encode(JSON.stringify({format:'aftertaste',date:new Date().toISOString(),hash,data}));
  check(header.length<=limit,'文字资料超出当前备份容量');
  return new Blob(light?[header]:[prefix,String(header.length).padStart(10,'0'),header,...parts],
    {type:light?'application/json':'application/octet-stream'});
}
export async function unpack(file,progress=()=>{}){
  const start=prefix.length+10,head=await file.slice(0,start).text();
  const full=head.startsWith(prefix),length=full?Number(head.slice(prefix.length)):file.size;
  let pos=full?start:0;
  check(Number.isSafeInteger(length)&&length>0&&length<=limit&&pos+length<=file.size,'文件不完整或不是 2.0 备份');
  let envelope;
  try{envelope=JSON.parse(await file.slice(pos,pos+length).text())}catch{throw Error('无法读取备份文件，请选择回味 2.0 导出的原文件')}
  check(envelope?.format==='aftertaste'&&envelope.data?.version===2,'请选择 2.0 备份。旧版 JSON 请使用「旧版备份迁移」。');
  const {data,hash,date}=envelope;
  check(Number.isFinite(Date.parse(date))&&data.kind===(full?'full':'text')&&Array.isArray(data.photos));
  check(hash===await fingerprint(data),'备份校验失败，文件可能被修改或损坏');
  validate(data.model);
  const m=snapshot(data.model), keys=ids(m), photos=new Map();
  check(data.photos.length===keys.length&&(full||!keys.length),'照片数量与记录不符');
  pos+=length;
  for(const [i,entry] of data.photos.entries()){
    progress(i+1,keys.length);
    check(entry?.id===keys[i]&&Number.isSafeInteger(entry.size)&&entry.size>0&&pos+entry.size<=file.size,'照片缺失或文件被截断');
    // Do not persist file slices that may depend on the iOS file provider after reload.
    const bytes=await file.slice(pos,pos+entry.size).arrayBuffer();
    const blob=new Blob([bytes],{type:entry.type});
    check(await photoHash(blob)===entry.hash,'照片校验失败，文件可能已损坏');
    photos.set(entry.id,blob);pos+=entry.size;
  }
  check(pos===file.size,'备份文件长度异常');
  return {model:m,photos,hash,date,full,settings:portableSettings(data.settings)};
}
