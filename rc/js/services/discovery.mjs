import {cityName,validLocation} from './find.mjs';
import {candidate,knownBranch} from './branches.mjs';
import {norm} from './dianping.mjs';

export const batchSize=20;
export const defaults=()=>({monthly:true,include:[],exclude:[],cities:[],ignored:[],history:[]});
export function watched(r,prefs){
  return prefs.include.includes(r.id)||r.addresses.length>=2&&!prefs.exclude.includes(r.id);
}
export function plan(shops,prefs){
  const tasks=[],missing=[],seen=new Set();
  for(const r of shops){
    if(!watched(r,prefs))continue;
    const cities=new Set([...r.addresses.map(a=>a.city),...prefs.cities].map(cityName).filter(Boolean));
    if(!cities.size)missing.push(r);
    for(const city of cities){
      const key=JSON.stringify([norm(r.name),city]);
      if(seen.has(key))continue;
      seen.add(key);
      tasks.push({shop:r,city,page:1});
    }
  }
  return {tasks,missing};
}
export function due(shops,prefs=defaults(),now=Date.now()){
  if(!prefs.monthly||!plan(shops,prefs).tasks.length)return false;
  const last=prefs.history.find(h=>h.complete);
  return !last||now-last.at>=30*86400000;
}
export function duplicate(addresses,a,brand){
  // Unlabelled branches may share the brand name even at different addresses.
  return addresses.some(b=>{
    if(a.amapId&&a.amapId===b.amapId)return true;
    if(a.city&&b.city&&cityName(b.city)!==cityName(a.city))return false;
    if(a.street&&b.street&&norm(a.street)===norm(b.street))return true;
    return norm(a.name)!==norm(brand)&&knownBranch([b],a,brand);
  });
}
export function discoverRows({shop,city},rows,shops,ignored,found){
  const saved=shops.flatMap(r=>r.addresses);
  const brandRows=shops.filter(r=>norm(r.name)===norm(shop.name)).flatMap(r=>r.addresses);
  for(const p of rows){
    const a=candidate(p,shop.name,city);
    if(!a||!validLocation(a.location)||!a.street&&!a.amapId)continue;
    if(a.amapId&&saved.some(b=>b.amapId===a.amapId))continue;
    if(duplicate(brandRows,a,shop.name)||ignored.some(b=>b.shopId===shop.id&&duplicate([b],a,shop.name)))continue;
    if(found.some(x=>x.shop.id===shop.id&&duplicate([x.a],a,shop.name)||a.amapId&&x.a.amapId===a.amapId))continue;
    if(!a.street||norm(a.name)===norm(shop.name))a.uncertain=true;
    found.push({shop,a,selected:false});
  }
}
