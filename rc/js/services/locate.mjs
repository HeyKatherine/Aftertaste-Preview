import {norm,splitName,inferCity} from './dianping.mjs';
import {candidate} from './branches.mjs';
import {distanceFrom,validLocation} from './find.mjs';
import {search,geocode} from './places.mjs';

const short=s=>(s||'').trim().replace(/(特别行政区|市)$/,'');
export function cityFor(a){
  return short(a.city)||inferCity({street:a.street||'',branch:a.name||'',district:a.district||'',url:a.url||''});
}
// Keep punctuation in shop numbers: 1-02 and 102 can be different units.
function local(s,city){
  const value=(s||'').normalize('NFKC').toLowerCase().replace(/\s/g,'');
  if(!value.startsWith(city))return value;
  const tail=value.slice(city.length);
  return /^(路|街|大道)/.test(tail)?value:tail.replace(/^市/,'');
}
function streetKey(street,city,district){
  let key=local(street,city);
  if(district&&/[区县]$/.test(district)&&key.startsWith(district))key=key.slice(district.length);
  return key.replace(/首层|首楼/g,'1层').replace(/(\d+)(楼|f)(?![a-z])/g,'$1层')
    .replace(/(\d)(商铺|铺位|铺|室)$/,'$1').replace(/[,，·]/g,'');

}
const branch=a=>splitName(a.name||'')[1]||a.name||'';
const roadPrefix=/^(.+?(?:路|街|大道|巷|道)\d+(?:-\d+)?号)/;
const unit=s=>s.match(/(?:^|[^\da-z-])([a-z]*\d+(?:-\d+)*[a-z]?)$/)?.[1];
function compatibleStreet(left,right,sameName){
  if(!left||!right)return false;
  const roadA=left.match(roadPrefix)?.[1],roadB=right.match(roadPrefix)?.[1];
  if(roadA&&roadB&&roadA!==roadB)return false;
  const a=left.replace(roadPrefix,''),b=right.replace(roadPrefix,'');
  // Identical mall and unit, even if only one source includes the street number.
  if(a===b&&a.length>=5&&unit(a)&&/[\u4e00-\u9fff]{2}/.test(a))return true;
  if(!sameName)return false;
  if(roadA&&roadA===roadB&&(!a||!b))return true;
  const floorA=a.match(/(b?\d+)层/)?.[1],floorB=b.match(/(b?\d+)层/)?.[1];
  if(floorA&&floorB&&floorA!==floorB)return false;
  const strip=s=>s.replace(/(北区|南区|东区|西区)?(b?\d+层)/,'$1');
  return strip(a).length>=4&&strip(a)===strip(b);
}

// Search with a short distinguishing phrase. Full receipts often include
// floor and unit text that isn't indexed by the place search service.
export function storeQuery(brand,a){
  const city=cityFor(a);
  const name=local(branch(a),city);
  const street=local(a.street,city);
  const hint=(name&&norm(name)!==norm(brand)?name:'')||
    street.match(roadPrefix)?.[1]||street.match(/^.+?(?:万象城|购物中心|广场|商场|大厦)/)?.[0]||street;
  return hint?brand+' '+hint:brand;
}
// Each source can use the other's street or landmark as its branch label.
// This is evidence for review only: the two door numbers can disagree.
export function crossedBranch(brand,a,b){
  if(!a.name||!a.street||!b.name||!b.street)return false;
  if(a.city&&b.city&&short(a.city)!==short(b.city))return false;
  const label=name=>norm(name).replace(/(?:分店|门店|店)$/,'');
  const original=label(branch(a));
  const parts=b.name.normalize('NFKC').match(/^(.+?)\(([^()]+)\)$/);
  if(parts&&norm(parts[1])!==norm(brand))return false;
  const other=label(parts?parts[2]:b.name);
  return original.length>=3&&other.length>=3&&original!==other&&
    original!==norm(brand)&&other!==norm(brand)&&
    norm(a.street).includes(other)&&norm(b.street).includes(original);
}

export function rankedPlaces(brand,a,rows,siblings=[]){
  const city=cityFor(a);
  if(!city||validLocation(a.location))return [];
  const name=local(branch(a),city);
  const seen=new Set(),options=[];
  for(const p of rows){
    if(!validLocation(p.location)||p.city&&short(p.city)!==city)continue;
    const b=candidate({...p,city:short(p.city)},brand,city);
    if(!b)continue;
    const review=crossedBranch(brand,a,b);
    if(!p.city&&!review)continue;
    const key=b.amapId||JSON.stringify([b.location.lat,b.location.lng,b.name]);
    if(seen.has(key)||siblings.some(s=>s!==a&&s.amapId&&s.amapId===b.amapId))continue;
    seen.add(key);
    const other=local(splitName(p.name)[1],city);
    const named=name&&name!==norm(brand)&&other;
    const street=streetKey(a.street,city,b.district);
    const sameName=named&&name===other;
    const target=streetKey(b.street,city,b.district);
    const sameStreet=(street.length>=4&&street===target)||compatibleStreet(street,target,sameName);
    const conflict=(named&&!sameName)||(street&&b.street&&!sameStreet);
    b.score=(sameStreet?2:0)+(sameName?1:0);
    if(review&&!b.score)b.score=0.5;
    b.strong=!!(b.score&&!review&&!b.uncertain&&!conflict);
    options.push(b);
  }
  options.sort((x,y)=>y.score-x.score);
  if(options.filter(b=>b.score).length!==1)for(const b of options)b.strong=false;
  return options;
}
// Preserve the building and street number. Only shorten the query, never a saved address.
export function addressQuery(street){
  const raw=(street||'').trim().normalize('NFKC');
  const clean=raw.replace(/(大厦|广场|商场|购物中心|万象城|商城|商厦)[a-z]{0,3}\d+(?:-\d+)*[a-z]?$/i,'$1')
    .replace(/(?:商铺|铺位|店铺)?\s*[a-z]{0,3}\d+(?:-\d+)*[a-z]?\s*(?:号商铺|号铺|商铺|铺位|店铺|铺|室)$/i,'')
    .replace(/(?:负?[一二三四五六七八九十首]+[层楼]|[bBlL]?\d+(?:层|楼|[fF]))$/,'').trim();
  return clean||raw;
}

// Only trim the search suggestion. The original address stays on the record.
export function locationQuery(brand='',address={}){
  const street=addressQuery(address.street);
  if(street)return street;
  const name=(brand||'').trim(),branchName=(address.name||'').trim();
  if(branchName&&norm(branchName).startsWith(norm(name)))return branchName;
  return [name,branchName].filter(Boolean).join(' ');
}

export function mapResults({rows,total}){
  const unique=total===1&&rows.length===1;
  return rows.filter(p=>validLocation(p.location)).map(p=>({...p.location,name:p.name,
    street:p.address,address:p.address,city:p.city,district:p.district,unique}));
}

// A map preview needs a full address match, not just the shortened search term.
export function singleStoreMatch(brand,address,rows){
  if(!brand||!address||validLocation(address.location)||rows.length!==1)return;
  const p=rows[0],city=cityFor(address);
  if(!p.unique||!validLocation(p)||!city||short(p.city)!==city||!p.name)return;
  const [base,store]=splitName(p.name);
  const expected=branch(address);
  if(norm(p.name)!==norm(brand)&&norm(base)!==norm(brand))return;
  if(store&&expected&&norm(expected)!==norm(brand)&&norm(store)!==norm(expected))return;
  const street=streetKey(address.street,city,p.district);
  const other=streetKey(p.address,city,p.district);
  if(street.length>=4&&street===other)return p;
}

export function buildingMatch(a,rows){
  const city=cityFor(a);
  if(!city||validLocation(a.location))return;
  const matches=new Map();
  for(const p of rows){
    if(short(p.city)!==city||!validLocation(p.location))continue;
    const query=streetKey(addressQuery(a.street),city,p.district);
    const road=query.match(roadPrefix)?.[1]||'';
    const building=query.slice(road.length);
    if(!/^.{2,}(?:大厦|广场|商场|购物中心|中心|万象城|商厦|百货|商城|商业城|商业街|写字楼|大楼)$/.test(building))continue;
    const name=local(p.name,city),address=streetKey(p.address,city,p.district).replace(/\([^()]*\)$/,'');
    if(name!==building&&name!==query)continue;
    const other=address.match(roadPrefix)?.[1];
    if(road&&other&&road!==other)continue;
    if(road&&address!==road&&address!==query&&name!==query)continue;
    matches.set(p.id||JSON.stringify(p.location),{name:building,street:addressQuery(a.street),location:p.location,door:true,strong:true});
  }
  if(matches.size===1)return matches.values().next().value;
}

// A door number identifies the building, not the restaurant or the unit inside.
export async function matchDoor(a,resolve=geocode){
  const city=cityFor(a);
  if(!city||validLocation(a.location))return;
  const door=local(a.street,city).match(roadPrefix)?.[1];
  if(!door)return;
  const rows=await resolve(city+'市'+door,city);
  if(rows.length!==1)return;
  const g=rows[0];
  if(!validLocation(g.location)||!['门牌号','门牌'].includes(g.level))return;
  const full=g.formatted.normalize('NFKC').replace(/\s/g,'').replace(/^.{2,6}?省/,'');
  if(g.city&&short(g.city)!==city)return;
  if(!g.city&&!full.startsWith(city+'市'))return;
  const returned=local(full,city);
  if(returned!==door&&returned!==g.district+door)return;
  return {name:'门牌位置',street:door,location:g.location,door:true,strong:true};
}
// Distances are in metres. Both POI and geocoder results have
// already been converted to WGS84 by places.mjs.
const near=40, isolation=100, tooFar=200;

function conflicts(brand,a,b){
  const city=cityFor(a);
  const name=local(branch(a),city),other=local(b.name,city);
  if(name&&name!==norm(brand)&&other!==norm(brand)&&name!==other)return true;
  const left=streetKey(a.street,city,b.district),right=streetKey(b.street,city,b.district);
  const road=s=>s.match(roadPrefix)?.[1];
  const floor=s=>s.match(/(b?\d+)层/)?.[1];
  return [road,floor,unit].some(part=>part(left)&&part(right)&&part(left)!==part(right));
}

function crossCheck(brand,a,options,reference,siblings,complete){
  if(!reference)return;
  for(const b of options){
    b.metres=distanceFrom(reference.location,b.location);
    if(b.metres>tooFar||b.score===1&&b.metres>near)b.strong=false;
  }
  const close=options.filter(b=>b.metres<=isolation);
  if(close.length>1)for(const b of close)if(b.score<2)b.strong=false;
  const best=close[0];
  const occupied=siblings.some(s=>s!==a&&validLocation(s.location)&&distanceFrom(reference.location,s.location)<=isolation);
  if(complete&&close.length===1&&!occupied&&best.metres<=near&&!best.uncertain&&
    !options.some(b=>b!==best&&b.score)&&!conflicts(brand,a,best)){
    best.byDistance=!best.strong;
    best.strong=true;
  }
  options.sort((x,y)=>Number(y.strong)-Number(x.strong)||x.metres-y.metres);
}

// Run independent searches together. A failed address request must not discard
// usable name results; address-only hits must still pass singleStoreMatch.
export async function searchStores(brand,a,siblings=[],request=search,resolve=geocode){
  const city=cityFor(a);
  if(!city||!brand||validLocation(a.location))return {rows:[],options:[]};
  const full=storeQuery(brand,a),street=addressQuery(a.street);
  const pending=new Map();
  function query(q){
    if(!q)return Promise.resolve({rows:[]});
    if(!pending.has(q))pending.set(q,Promise.resolve().then(()=>request(q,city)));
    return pending.get(q);
  }
  const [chain,shop,address]=await Promise.allSettled([query(brand),query(full),query(street)]);
  const rows=[...(shop.value?.rows||[]),...(chain.value?.rows||[])];
  const data=address.value||{rows:[]};
  const options=rankedPlaces(brand,a,rows,siblings);
  const exact=singleStoreMatch(brand,a,mapResults(data));
  if(exact){
    const p=data.rows[0];
    if(!p.id||!siblings.some(s=>s!==a&&s.amapId===p.id)){
      const same=options.find(b=>p.id?b.amapId===p.id:distanceFrom(b.location,p.location)<1);
      if(!same&&!options.some(b=>b.strong)){
        options.unshift({name:p.name,street:p.address,location:p.location,amapId:p.id,strong:true,score:2,fromAddress:true});
      }
    }
  }
  if(chain.status==='rejected'&&!options.length)throw chain.reason;
  const hasBrand=data.rows.some(p=>norm(splitName(p.name||'')[0])===norm(brand));
  const complete=chain.value&&shop.value&&address.value&&!chain.value.more&&!shop.value.more;
  // A door can verify an actual store or supply a fallback only for a complete search.
  const alias=brand.match(/^([a-z][a-z0-9&'-]{3,})\s+(?=.*[烘焙蛋糕茶饮餐咖啡])/i)?.[1];
  const building=buildingMatch(a,data.rows);
  const needDoor=address.value&&!building&&(options.length||complete&&!hasBrand||alias&&street);
  const reference=building||(needDoor?await matchDoor(a,resolve).catch(()=>undefined):undefined);
  const otherNearby=reference&&data.rows.some(p=>validLocation(p.location)&&
    norm(splitName(p.name||'')[0])===norm(brand)&&distanceFrom(p.location,reference.location)<=isolation&&
    !options.some(b=>p.id?b.amapId===p.id:distanceFrom(b.location,p.location)<1));
  crossCheck(brand,a,options,reference,siblings,complete&&!otherNearby);
  if(alias&&street&&!options.some(b=>b.score||b.strong)){
    const extra=await query(storeQuery(alias,a)).catch(()=>({rows:[]}));
    const hit=rankedPlaces(alias,a,rows.concat(extra.rows),siblings).find(b=>b.strong&&b.score>=2);
    if(hit){
      options.unshift({...hit,fromAddress:true});
      crossCheck(brand,a,options,reference,siblings,false);
    }
  }
  if(reference&&!options.length&&!hasBrand&&complete){
    options.push(reference);
  }
  return {rows,options,more:chain.value?.more,warning:chain.reason||shop.reason||address.reason};
}

export async function lookupLocation(...args){
  return (await searchStores(...args)).options;
}
export function setMissingPoint(a,b){
  if(!a||validLocation(a.location)||!validLocation(b?.location))return false;
  a.location={lat:b.location.lat,lng:b.location.lng};
  a.amapId=b.amapId||null;
  if(b.door)a.locationSource='door';
  return true;
}
