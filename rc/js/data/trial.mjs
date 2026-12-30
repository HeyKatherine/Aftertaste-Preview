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
    migration:{...counts,visits:result.visits},createdAt:new Date().toISOString()};
}

let opening;
function open(){
  if(!opening)opening=new Promise((resolve,reject)=>{
    const req=indexedDB.open('aftertaste-rc9b-copies',1);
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
// The first trial predates multi-library support. Its keys must stay readable.
export const loadTrial=(key='current')=>transaction('library','readonly',tx=>tx.objectStore('library').get(key));
export const trialKeys=()=>transaction('library','readonly',tx=>tx.objectStore('library').getAllKeys());
const imageKey=(key,id)=>key==='current'?id:[key,id];
export const trialPhoto=(id,key='current')=>transaction('images','readonly',tx=>tx.objectStore('images').get(imageKey(key,id)));

export async function createTrial(result,photos,categories,key='current'){
  const model=trialModel(result,photos,categories);
  return writeCopy(model,photos,key);
}

// A new key and add-only writes make duplicate imports atomic across tabs.
export function restoreCopy({model,photos,hash,date,full,settings},another=false,allowClipboard=false){
  const key='restore-'+hash+(another?'-'+crypto.randomUUID():'');
  return writeCopy({...model,createdAt:new Date().toISOString(),restoredFrom:date,
    restoredKind:full?'full':'text',auto:allowClipboard===true&&settings?.clipboard===true},photos,key).then(()=>key);
}
// Photo IDs are immutable. Only refresh still-referenced IDs from this exact backup.
export function repairPhotos({hash,full,photos},key){
  if(!full||!photos.size||!key.startsWith('restore-'+hash)||!(/^[a-f0-9]{64}$/).test(hash))
    throw Error('请使用创建这个副本时的完整备份');
  return transaction(['library','images'],'readwrite',(tx,fail)=>{
    const request=tx.objectStore('library').get(key);
    request.onsuccess=()=>{
      try{
        const model=request.result.model;
        const ids=new Set([...model.shops,...(model.removed||[])].flatMap(r=>r.photos));
        const images=tx.objectStore('images');
        let count=0;
        for(const [id,blob] of photos){
          if(!ids.has(id))continue;
          const target=imageKey(key,id);
          images.put(blob,target);
          const read=images.get(target);
          read.onsuccess=()=>{
            if(!(read.result instanceof Blob)||read.result.size!==blob.size)fail(Error('照片修复核对失败'));
          };
          count++;
        }
        if(!count)fail(Error('没有仍被此收藏库使用的原照片'));
      }catch(e){fail(e)}
    };
  });
}
function writeCopy(model,photos,key){
  return transaction(['library','images'],'readwrite',(tx,fail)=>{
    const library=tx.objectStore('library');
    library.add({model,revision:1},key);
    const images=tx.objectStore('images');
    for(const [id,blob] of photos){
      const storageKey=imageKey(key,id);
      images.add(blob,storageKey);
      const read=images.get(storageKey);
      read.onsuccess=()=>{
        if(!(read.result instanceof Blob)||read.result.size!==blob.size)fail(Error('照片写入核对失败'));
      };
    }
    const read=library.get(key);
    read.onsuccess=()=>{
      const saved=read.result?.model;
      if(!saved||JSON.stringify(saved)!==JSON.stringify(model)||saved.shops.length!==model.shops.length||
        saved.wishes.length!==model.wishes.length||
        saved.shops.some((r,i)=>r.addresses.length!==model.shops[i].addresses.length||
          r.photos.length!==model.shops[i].photos.length||r.visitCount!==model.shops[i].visitCount))
        fail(Error('餐厅、地址或记录数量不符'));
    };
  });
}

export function updateTrial(model,revision,added=[],removed=[],key='current'){
  return transaction(['library','images'],'readwrite',(tx,fail)=>{
    const store=tx.objectStore('library');
    const read=store.get(key);
    read.onsuccess=()=>{
      if(read.result?.revision!==revision)return fail(Error('另一页面已更新试用库'));
      try{
        const images=tx.objectStore('images');
        for(const [id,blob] of added)images.add(blob,imageKey(key,id));
        for(const id of removed)images.delete(imageKey(key,id));
        store.put({model,revision:revision+1},key);
      }catch(err){fail(err);}
    };
  });
}
