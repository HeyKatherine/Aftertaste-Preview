export const places = ['珠江新城','体育西路'];
export const label = r => r.status==='wishlist'?'想去':r.myRating||'去过';
// Persist historical keys so older exports, filters and undo records remain compatible.
export const ratingName=value=>value==='必回访'?'心头好':value;
export const modes = ['全部','想去','去过','必回访','踩雷'];
export function matches(r,mode) {
  return mode==='全部'||mode===label(r)||(mode==='去过'&&r.status==='visited');
}

export const sorts=['最近收藏','最近去过','最久没去','去过最多','我的评价','人均从低到高'];
const ratings=['必回访','不错','一般','踩雷'];
const rank=r=>ratings.includes(r.myRating)?ratings.indexOf(r.myRating):ratings.length;
function compare(a,b,sort){
  if(sort===1||sort===2){
    if(!a.lastVisitAt||!b.lastVisitAt)return Number(!!b.lastVisitAt)-Number(!!a.lastVisitAt);
    return a.lastVisitAt.localeCompare(b.lastVisitAt)*(sort===1?-1:1);
  }
  if(sort===3)return (b.visitCount||0)-(a.visitCount||0);
  if(sort===4)return rank(a)-rank(b);
  if(sort===5)return (a.pricePerPerson??Infinity)-(b.pricePerPerson??Infinity);
  return (b.addedAt||'').localeCompare(a.addedAt||'');
}

const hints=[
  ['粤菜',/烧鹅|烧腊|叉烧|虾饺|肠粉|早茶|云吞/],
  ['日料',/寿司|鳗鱼饭|刺身|拉面|寿喜烧/],
  ['韩料',/部队锅|石锅拌饭/],['甜点',/双皮奶|蛋糕|糖水|提拉米苏/],
  ['咖啡茶饮',/奶茶|拿铁|美式咖啡/],['东南亚菜',/冬阴功|越南粉/],
  ['西餐',/牛排|意面|披萨/],['火锅',/牛肉丸|椰子鸡/],
];
const lower=s=>String(s||'').normalize('NFKC').toLowerCase();
export function searchLibrary(shops,{query,library,sort},renames={}){
  const q=lower(query.trim()), words=q.split(/\s+/);
  const cuisine=hints.find(([,pattern])=>pattern.test(q))?.[0];
  const hits=[],related=[],reasons=new Map();
  for(const r of shops){
    if(!matches(r,library))continue;
    const fields=[['店名',r.name],['推荐菜',...(r.dishes||[])],['分类',r.cuisine,r.subcategory],
      ['标签',...(r.tags||[]),...(r.scene||[])],['笔记',r.notes,...(r.visitNotes||[]).map(n=>n.text)],['评价',ratingName(label(r)),label(r)],
      ...r.addresses.map(a=>['门店',a.name,a.city,a.district,a.street,a.subcategory])];
    const found=words.map(word=>fields.find(([, ...values])=>values.some(v=>lower(v).includes(word))));
    if(!q||found.every(Boolean)){
      hits.push(r);
      if(q){
        const [key,...values]=found.at(-1);
        const value=values.find(v=>lower(v).includes(words.at(-1)));
        if(key!=='店名')reasons.set(r.id,key+' · '+value);
      }
    }else if(cuisine&&words.length===1&&r.myRating!=='踩雷'&&r.cuisine===(renames[cuisine]||cuisine)){
      related.push(r);
    }
  }
  for(const rows of [hits,related])rows.sort((a,b)=>compare(a,b,sort));
  return {hits,related,reasons};
}

export function validDay(date){
  if(typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date))return false;
  const parsed=new Date(date+'T00:00:00Z');
  return Number.isFinite(parsed.getTime())&&parsed.toISOString().slice(0,10)===date;
}
function validateDay(date,today){
  if(date!==null&&(!validDay(date)||date>today))throw Error('请选择今天或之前的有效日期');
}
// RC45 can have just lastVisitAt, including in its one-step undo snapshot.
export function knownDays(r){
  const days=new Set([...(r.visitDates||[]),r.lastVisitAt,r.undoVisit?.before?.lastVisitAt,
    ...(r.visitNotes||[]).map(n=>n.date)].filter(validDay));
  // Older imports kept only the newest branch date in lastVisitAt. Never infer
  // extra days from counts or resurrect the newest date after an RC46 edit.
  if(!r.branchDatesIndexed&&r.legacy?.records?.length>1){
    const dates=r.legacy.records.map(row=>row.lastVisitAt).filter(validDay).sort();
    for(const date of dates)if(date!==dates.at(-1))days.add(date);
  }
  return days;
}
export function journalOrder(notes){
  return notes.map((n,k)=>({n,k,day:validDay(n.date)?n.date:''}))
    .sort((a,b)=>b.day.localeCompare(a.day)||b.k-a.k);
}
export function recorded(r,date,rating,today,note='',photoIds=[]) {
  validateDay(date,today);
  const days=knownDays(r);
  if(days.has(date))throw Error('这天已经记录过到访，请选择其他日期');
  // Preserve the legacy count without inventing dates for earlier visits.
  const {status,myRating,visitCount=0,lastVisitAt=null}=r;
  const visitDates=[...days];
  const before={status,myRating,visitCount,lastVisitAt,visitDates};
  const text=note.trim();
  const hasNote=!!(text||photoIds.length);
  const entry=photoIds.length?{date,text,photoIds:[...photoIds]}:{date,text};
  const visitNotes=hasNote?[...(r.visitNotes||[]),entry]:r.visitNotes;
  // Only a first visit from the wishlist can set the overall rating.
  const overall=status==='wishlist'?rating:myRating;
  return {...withVisitPhotos(r,photoIds),status:'visited',myRating:overall,visitCount:visitCount+1,
    lastVisitAt:date&&(!lastVisitAt||date>lastVisitAt)?date:lastVisitAt,
    visitDates:date?[...visitDates,date]:visitDates,
    visitNotes,undoVisit:{before,date,rating:overall,hasNote}};
}
// The album owns the bytes. A visit only references photo IDs, in its own order.
function withVisitPhotos(r,ids){
  if(!ids.length)return r;
  return {...r,photos:[...new Set([...(r.photos||[]),...ids])]};
}
export function editVisitNote(r,index,text,photoIds){
  const visitNotes=r.visitNotes.slice();
  const next={...withVisitPhotos(r,photoIds),visitNotes};
  if(text.trim()||photoIds.length){
    visitNotes[index]={...visitNotes[index],text:text.trim(),photoIds:[...photoIds]};
  }else{
    if(index===visitNotes.length-1&&r.undoVisit?.hasNote)next.undoVisit={...r.undoVisit,hasNote:false};
    visitNotes.splice(index,1);
  }
  return next;
}
// Supplements are edits. Keep the last recorded visit at the end for RC45 undo.
export function supplementVisit(r,date,today,text,ids=[]){
  validateDay(date,today);
  if(!knownDays(r).has(date))throw Error('找不到这次到访');
  const notes=r.visitNotes||[],k=notes.findIndex(n=>n.date===date);
  const prior=notes[k],photos=[...new Set([...(prior?.photoIds||[]),...ids])];
  if(!text.trim()&&photos.length===(prior?.photoIds?.length||0))throw Error('请补充笔记或添加新照片');
  if(k>=0)return editVisitNote(r,k,[prior.text,text.trim()].filter(Boolean).join('\n'),photos);
  const undo=r.undoVisit;
  const at=undo?.hasNote&&undo.date!==date?Math.max(0,notes.length-1):notes.length;
  const next={...withVisitPhotos(r,photos),visitNotes:notes.slice()};
  next.visitNotes.splice(at,0,{date,text:text.trim(),photoIds:photos});
  if(undo?.date===date)next.undoVisit={...undo,hasNote:true};
  return next;
}

export function changeNoteDate(r,index,date,today){
  const old=r.visitNotes[index].date;
  if(date===old)return r;
  validateDay(date,today);
  if(old&&r.visitNotes.some((n,k)=>k!==index&&n.date===old))
    throw Error('这天有多条旧笔记，无法单独调整日期');
  if(knownDays(r).has(date))throw Error('目标日期已有到访，请选择其他日期。原记录未改动。');
  function move(days){
    days.delete(old);
    if(date)days.add(date);
    return {visitDates:[...days],lastVisitAt:[...days].sort().at(-1)||null};
  }
  const visitNotes=r.visitNotes.slice();
  visitNotes[index]={...visitNotes[index],date};
  const next={...r,...move(knownDays(r)),visitNotes};
  // This date edit materializes the complete known set, including old branches.
  if(r.legacy?.records?.length>1)next.branchDatesIndexed=true;
  const undo=r.undoVisit;
  if(undo){
    const days=knownDays({...undo.before,legacy:r.legacy,branchDatesIndexed:r.branchDatesIndexed});
    if(undo.hasNote&&index===visitNotes.length-1){
      next.undoVisit={...undo,date,before:{...undo.before,visitDates:[...days]}};
    }else {
      for(const n of r.visitNotes.slice(0,undo.hasNote?-1:undefined))if(validDay(n.date))days.add(n.date);
      next.undoVisit={...undo,before:{...undo.before,...move(days)}};
    }
  }
  return next;
}
export function undoVisit(r){
  if(!r.undoVisit)return r;
  const {undoVisit,...rest}=r;
  const {before,rating}=undoVisit;
  if(undoVisit.hasNote&&rest.visitNotes?.length)rest.visitNotes=rest.visitNotes.slice(0,-1);
  // Older records also changed the rating on repeat visits. Keep their undo semantics.
  if(before.status==='visited'&&'hasNote' in undoVisit)return {...rest,...before,myRating:r.myRating};
  return {...rest,...before,myRating:r.myRating===rating||before.status==='wishlist'?before.myRating:r.myRating};
}

// The preview uses a separate blob store so a few pictures cannot exhaust
// the text collection's localStorage quota.
let database;
async function photoStore(mode,operation){
  if(!database)database=new Promise((resolve,reject)=>{
    const req=indexedDB.open('aftertaste-rc9b-photos',1);
    req.onupgradeneeded=()=>req.result.createObjectStore('images');
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>reject(req.error);
  });
  const db=await database;
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('images',mode);
    tx.onabort=()=>reject(tx.error);
    try{
      const request=operation(tx.objectStore('images'));
      tx.oncomplete=()=>resolve(request?.result);
    }catch(e){tx.abort();reject(e);}
  });
}
export const readPhoto=id=>photoStore('readonly',store=>store.get(id));
export const writePhotos=entries=>photoStore('readwrite',store=>{
  for(const [id,blob] of entries)store.add(blob,id);
});
export const deletePhotos=ids=>photoStore('readwrite',store=>{
  for(const id of ids)store.delete(id);
});

// Some pasted addresses include a trailing review summary. Strip only in the view.
export function locationLabel(a){
  const clean=value=>String(value||'').replace(/(?:^|[\s·•|｜,，;；])(?:大众点评|点评评分|点评|评分)?\s*[:：]?\s*(?:[★☆⭐✮]{2,}[½]?|(?:点评|评分)\s*[0-5](?:\.\d+)?分?|人均\s*[:：]?\s*[¥￥]?\s*\d+|[¥￥]\s*\d+(?:\.\d+)?\s*元?\s*[/／]\s*人)[\s\S]*$/u,'').replace(/[\s·•|｜,，;；]+$/u,'').trim();
  const street=clean(a.street), name=clean(a.name);
  const line=[...new Set([clean(a.city),clean(a.district),street].filter(Boolean))].join(' · ');
  return {title:name||street||'门店',line:name?line:[clean(a.city),clean(a.district)].filter(Boolean).join(' · '),address:line};
}
