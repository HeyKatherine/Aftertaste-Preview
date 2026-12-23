// An independent editable copy, never a handle on the live v44 database.
export function trialModel(result,photos,categories){
  const {counts,report,restaurants,wishes}=result;
  if(report.textOnly||report.missing.length||photos.size!==counts.photos||
    restaurants.some(r=>r.photos.some(id=>!photos.has(id))))throw Error('请使用照片齐全的完整备份');
  if(!restaurants.length)throw Error('备份中没有餐厅');
  const ids=new Map(restaurants.map((r,i)=>[r.id,101+i]));
  const shops=restaurants.map(r=>{
    if(r.addresses.some(a=>a.pricePerPerson!=null&&!Number.isFinite(a.pricePerPerson)||
      typeof a.street!=='string')||[...r.scene,...r.tags].some(v=>typeof v!=='string'))
      throw Error('餐厅字段异常，请检查备份');
    return {...r,legacyId:r.id,id:ids.get(r.id)};
  });
  return {shops,auto:false,rules:{},renames:{},removed:[],
    categories:[...new Set([...categories,...shops.map(r=>r.cuisine).filter(Boolean)])],
    wishes:wishes.map(w=>({...w,linkedRestaurantId:ids.get(w.linkedRestaurantId)??null})),
    createdAt:new Date().toISOString()};
}

let opening;
function open(){
  if(!opening)opening=new Promise((resolve,reject)=>{
    const req=indexedDB.open('aftertaste-v2-backup-trial',1);
    req.onupgradeneeded=()=>{
      req.result.createObjectStore('library');
      req.result.createObjectStore('images');
    };
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>reject(req.error);
  });
  return opening;
}
async function transaction(names,mode,run){
  const db=await open();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction(names,mode);
    let request,reason;
    const fail=error=>{reason=error;tx.abort();};
    tx.oncomplete=()=>resolve(request?.result);
    tx.onabort=()=>reject(reason||tx.error||Error('试用库写入中断'));
    try{request=run(tx,fail);}catch(err){fail(err);}
  });
}
export const loadTrial=()=>transaction('library','readonly',tx=>tx.objectStore('library').get('current'));
export const trialPhoto=id=>transaction('images','readonly',tx=>tx.objectStore('images').get(id));

export async function createTrial(result,photos,categories){
  const model=trialModel(result,photos,categories);
  await transaction(['library','images'],'readwrite',(tx,fail)=>{
    // add (not put) prevents another tab or a repeat import replacing a trial.
    tx.objectStore('library').add({model,revision:1},'current');
    const images=tx.objectStore('images');
    for(const [id,blob] of photos)images.add(blob,id);
    const count=images.count();
    count.onsuccess=()=>{if(count.result!==photos.size)fail(Error('照片数量不符'));};
  });
}

export function updateTrial(model,revision,added=[],removed=[]){
  return transaction(['library','images'],'readwrite',(tx,fail)=>{
    const store=tx.objectStore('library');
    const read=store.get('current');
    read.onsuccess=()=>{
      if(read.result?.revision!==revision)return fail(Error('另一页面已更新试用库'));
      try{
        const images=tx.objectStore('images');
        for(const [id,blob] of added)images.add(blob,id);
        for(const id of removed)images.delete(id);
        store.put({model,revision:revision+1},'current');
      }catch(err){fail(err);}
    };
  });
}
