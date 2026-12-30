import {cityName} from './find.mjs';
import {norm,splitName,shopId} from './dianping.mjs';

function sameBranch(a,b) {
  if(!a.name||!b.name)return false;
  const city=norm(a.city||b.city);
  const local=name=>city&&norm(name).startsWith(city)?norm(name).slice(city.length):norm(name);
  return local(a.name)===local(b.name);
}
export function sameAddress(a,b) {
  if (a.dianpingId && b.dianpingId) return a.dianpingId===b.dianpingId;
  if (a.url && a.url===b.url) return true;
  if (a.amapId && b.amapId) return a.amapId===b.amapId;
  if (a.city && b.city && cityName(a.city)!==cityName(b.city)) return false;
  return !!((a.street && norm(a.street)===norm(b.street)) ||
    sameBranch(a,b));
}
export function fromShare(f) {
  return {name:f.branch,city:f.city,street:f.street,district:f.district,
    url:f.url,dianpingId:shopId(f.url),dianpingRating:f.stars,pricePerPerson:Number(f.price)||null,
    subcategory:f.subcategory};
}
export function combine(addresses,entry) {
  const index=addresses.findIndex(a=>sameAddress(a,entry));
  if(index<0) {
    addresses.push({...entry,id:crypto.randomUUID?.() ?? Utils.uuid()});
    return addresses.length-1;
  }
  const old=addresses[index];
  // Preserve any non-empty, previously saved address and its identifiers.
  for(const [key,value] of Object.entries(entry)) if(value && !old[key]) old[key]=value;
  return index;
}
export function candidate(p,brand,city) {
  if(!p.name)return null;
  const [base,branch]=splitName(p.name);
  if (p.city && city && norm(p.city)!==norm(city)) return null;
  const title=norm(brand);
  if (!title || !norm(p.name).includes(title)) return null;
  const exact=norm(base)===title;
  return {name:exact&&branch?branch:p.name,city:p.city||city,street:p.address,district:p.district,
    amapId:p.id,location:p.location,uncertain:!exact||!p.city||!p.location};
}
export function exactMatch(a,b) {
  return !b.uncertain && !!b.location && !!(
    sameBranch(a,b) ||
    (a.street && norm(a.street)===norm(b.street)));
}

// Legacy imports often keep the full brand and branch in the name.
export function knownBranch(addresses,entry,brand){
  return addresses.some(a=>{
    if(sameAddress(a,entry))return true;
    const [base,branch]=splitName(a.name||'');
    if(!branch||!norm(base).startsWith(norm(brand)))return false;
    return sameBranch({...a,name:branch},entry)&&
      (!a.city||!entry.city||cityName(a.city)===cityName(entry.city));
  });
}
