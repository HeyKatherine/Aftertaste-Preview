import {norm,splitName,inferCity} from './dianping.mjs';
import {candidate} from './branches.mjs';
import {distanceFrom,validLocation} from './find.mjs';
import {search,geocode} from './places.mjs';

import {cityName as short} from './find.mjs';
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
  // Normalize only an explicit unit number, never a road name like 七号路.
  return key.replace(/([路街巷道])([一二三四五六七八九])(?=号(?:商铺|铺)$)/,
    (_,road,n)=>road+('一二三四五六七八九'.indexOf(n)+1))
    .replace(/首层|首楼/g,'1层')
    .replace(/([一二三四五六七八九十]+)(?:楼|层)/g,(m,n)=>n.length===1?('一二三四五六七八九十'.indexOf(n)+1)+'层':m)
    .replace(/(\d+)(楼|f)(?![a-z])/g,'$1层')
    .replace(/(\d)(商铺|铺位|铺|室)$/,'$1').replace(/[,，·]/g,'');

}
const branchLabel=(s,city)=>local(s,city).replace(/(.{2,})分店$/,'$1店');
const branch=a=>splitName(a.name||'')[1]||a.name||'';
const roadPrefix=/^(.+?(?:路|街|大道|巷|道)\d+(?:-\d+)?号)/;
const unit=s=>s.match(/(?:^|[^\da-z-])([a-z]*\d+(?:-\d+)*[a-z]?)$/)?.[1];
// A bare door can omit a floor or unit, but not an arbitrary building,
// entrance, or numbered sub-address such as 67号之三.
function sameDoorDetail(brand,a,b){
  const city=cityFor(a);
  if(!city||short(b.city)!==city||norm(b.name)!==norm(brand)||
    (branch(a)&&norm(branch(a))!==norm(brand)))return false;
  const left=streetKey(a.street,city,b.district),right=streetKey(b.street,city,b.district);
  const door=left.match(roadPrefix)?.[1];
  if(!door||right.match(roadPrefix)?.[1]!==door||left===right)return false;
  if(left!==door&&right!==door)return false;
  const suffix=(left===door?right:left).slice(door.length);
  return /^(?:b?\d{1,2}层(?:之?[一二三四五六七八九十百零〇\da-z-]+(?:号铺|铺|室)?)?|[a-z]?\d+(?:-\d+)?[a-z]?)$/.test(suffix);
}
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
  const name=branchLabel(branch(a),city);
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
    const other=branchLabel(splitName(p.name)[1],city);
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
  const clean=raw.replace(/([路街巷道]\d+(?:-\d+)?号)(?:首|[一二三四五六七八九十\d]+)[层楼]之[一二三四五六七八九十百零〇\d]+(?:商铺|铺|室)?$/,'$1')
    .replace(/(大厦|广场|商场|购物中心|万象城|商城|商厦)[a-z]{0,3}\d+(?:-\d+)*[a-z]?$/i,'$1')
    .replace(/(?:商铺|铺位|店铺)?\s*[a-z]{0,3}\d+(?:-\d+)*[a-z]?\s*(?:号商铺|号铺|商铺|铺位|店铺|铺|室)$/i,'')
    .replace(/(?:负?[一二三四五六七八九十首]+[层楼]|[bBlL]?\d+(?:层|楼|[fF]))$/,'').trim();
  return clean||raw;
}

// Only trim the search suggestion. The original address stays on the record.
export function locationQuery(brand='',address={}){
  const street=addressQuery(address.street);
  const name=(brand||'').trim(),branchName=(address.name||'').trim();
  if(name&&!validLocation(address.location)&&(!branchName||norm(branchName)===norm(name)))return name;
  if(street)return street;
  if(branchName&&norm(branchName).startsWith(norm(name)))return branchName;
  return [name,branchName].filter(Boolean).join(' ');
}

// A picker opened before import finishes can reuse the same cached brand query.
// Only fall back to an address if the brand search yields no usable store.
export async function openingPlaces(brand,address,city,request=search){
  const street=addressQuery(address.street);
  let data;
  try{data=await request(brand,city)}
  catch(e){if(!street||street===brand)throw e;}
  const sameCity=p=>validLocation(p.location)&&(!p.city||short(p.city)===city);
  const exact=p=>sameCity(p)&&norm(p.name)===norm(brand);
  if(data?.rows.some(p=>sameCity(p)&&norm(splitName(p.name||'')[0])===norm(brand))){
    return {...data,rows:[...data.rows].sort((a,b)=>Number(exact(b))-Number(exact(a)))};
  }
  if(!street||street===brand)return data;
  const fallback=await request(street,city);
  return fallback.rows.length||!data?fallback:data;
}

export function mapResults({rows,total,more}){
  const complete=!more&&total===rows.length&&rows.every(p=>validLocation(p.location));
  const unique=complete&&rows.length===1;
  return rows.filter(p=>validLocation(p.location)).map(p=>({...p.location,name:p.name,
    street:p.address,address:p.address,city:p.city,district:p.district,amapId:p.id,unique,complete}));
}

// For manual review only. Never use the merged/deduplicated list to infer uniqueness.
export function pickerResults(rows,city,source){
  const seen=new Set();
  const key=name=>norm(name).replace(/[^a-z0-9一-鿿]/g,'');
  const brand=key(source?.brand);
  const alias=brand.match(/^[a-z]{4,}/)?.[0];
  const score=p=>{
    const name=key(splitName(p.name||'')[0]);
    if(!brand||!name)return 0;
    if(name===brand)return 3;
    if(name.includes(brand)||name.length>=3&&brand.includes(name))return 2;
    return alias&&name.startsWith(alias)?1:0;
  };
  return [...(source?.targeted||[]),...rows]
    .filter(p=>validLocation(p)&&(!p.city||short(p.city)===city))
    .sort((a,b)=>score(b)-score(a))
    .filter(p=>{
      const id=p.amapId||JSON.stringify([p.lat,p.lng,norm(p.name)]);
      if(seen.has(id))return false;
      seen.add(id);
      return true;
    });
}

// A mall may return many unrelated tenants. Require a complete result set and
// exactly one matching store, without deduplicating similar names or coordinates.
export function singleStoreMatch(brand,address,rows,allowDoorDetail=true){
  if(!brand||!address||validLocation(address.location)||!rows.length)return;
  const city=cityFor(address);
  if(!city||!rows.every(p=>p.complete||rows.length===1&&p.unique))return;
  const expected=branch(address);
  const matches=rows.filter(p=>{
    if(!validLocation(p)||short(p.city)!==city||!p.name)return false;
    const [base,store]=splitName(p.name);
    if(norm(p.name)!==norm(brand)&&norm(base)!==norm(brand))return false;
    if(store&&expected&&norm(expected)!==norm(brand)&&branchLabel(store,city)!==branchLabel(expected,city))return false;
    const street=streetKey(address.street,city,p.district);
    const other=streetKey(p.address,city,p.district);
    return street.length>=4&&street===other;
  });
  if(matches.length===1)return matches[0];
  if(!matches.length&&allowDoorDetail){
    const named=rows.filter(p=>norm(p.name)===norm(brand));
    const p=named[0];
    if(named.length===1&&validLocation(p)&&sameDoorDetail(brand,address,{...p,street:p.address}))return p;
  }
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
  // 七号铺 is a unit, not necessarily building 7. Require the returned unit too.
  const raw=streetKey(a.street,city);
  const number=raw.match(roadPrefix)?.[1];
  const door=number&&/^(商铺|铺)$/.test(raw.slice(number.length))?raw:number;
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
export const reviewLimit=300;
export function distanceLabel(p){
  if(!Number.isFinite(p?.metres))return '';
  return (p.metres>reviewLimit?'地址相距较远 · ':'')+'距地址约 '+Math.round(p.metres)+' 米';
}

// Count the unfiltered city results, before invalid points and saved siblings
// are removed. A missing page or a conflicting POI cannot establish uniqueness.
function uniqueStore(brand,a,chain,other,options){
  const city=cityFor(a),label=norm(branch(a)),base=norm(brand);
  const title=label&&label!==base?base+label:base;
  const exact=p=>norm(p.name)===title;
  if(!chain||chain.more||chain.total!=null&&chain.total!==chain.rows.length)return;
  const named=chain.rows.filter(exact);
  if(named.length!==1)return;
  const [p]=named;
  if(short(p.city)!==city||!validLocation(p.location))return;
  const same=(id,location)=>validLocation(location)&&(!p.id||!id||p.id===id)&&distanceFrom(p.location,location)<2;
  if(other.some(row=>exact(row)&&!same(row.id,row.location)))return;
  return options.find(b=>!b.uncertain&&same(b.amapId,b.location)&&
    (norm(b.name)===title||label&&norm(b.name)===label));
}

// An intersection offset is not a distance to the shared door number.
function sameIntersectionRoad(a,b){
  const city=cityFor(a);
  const street=streetKey(a.street,city,b.district);
  const road=street.match(/^(.{2,}(?:路|街|大道|巷|道))\d+(?:-\d+)?号$/)?.[1];
  const crossing=streetKey(b.street,city,b.district)
    .match(/^([^号]+?)[与和]([^号]+?)交(?:叉|汇)口(?:向?[东西南北]{1,2}(?:约)?\d+米)?$/);
  return !!road&&!!crossing&&(road===crossing[1]||road===crossing[2]);
}

function conflicts(brand,a,b,unique){
  const city=cityFor(a);
  const name=branchLabel(branch(a),city),other=branchLabel(b.name,city);
  if(name&&name!==norm(brand)&&other!==norm(brand)&&name!==other)return true;
  const left=streetKey(a.street,city,b.district),right=streetKey(b.street,city,b.district);
  const road=s=>s.match(roadPrefix)?.[1];
  const floor=s=>s.match(/(b?\d+)层/)?.[1];
  // Different streets can describe different entrances. Keep explicit
  // discrepancies on the same road, floor or unit as manual checks.
  const roadA=road(left),roadB=road(right);
  if(roadA&&roadB&&roadA!==roadB){
    const street=s=>s.replace(/\d+(?:-\d+)?号$/,'');
    if(!unique||street(roadA)===street(roadB))return true;
  }
  const sub=s=>s.match(/号之([一二三四五六七八九十百零〇\d]+)/)?.[1];
  if(sub(left)!==sub(right))return true;
  const room=s=>s.match(/层之([一二三四五六七八九十百零〇\d]+)/)?.[1]||unit(s);
  return [floor,room].some(part=>part(left)&&part(right)&&part(left)!==part(right));
}

function crossCheck(brand,a,options,reference,siblings,complete,unique){
  if(!reference)return;
  for(const b of options){
    b.metres=distanceFrom(reference.location,b.location);
    if(b.metres>tooFar||b.score===1&&b.metres>near)b.strong=false;
  }
  const close=options.filter(b=>b.metres<=isolation);
  if(close.length>1)for(const b of close)if(b.score<2)b.strong=false;
  const best=close[0];
  const occupied=siblings.some(s=>s!==a&&validLocation(s.location)&&distanceFrom(reference.location,s.location)<=isolation);
  const relaxed=!!best&&best===unique;
  if(complete&&close.length===1&&!occupied&&(relaxed||best.metres<=near)&&!best.uncertain&&
    !options.some(b=>b!==best&&b.score)&&!conflicts(brand,a,best,relaxed)){
    best.byDistance=!best.strong;
    best.strong=true;
  }
  options.sort((x,y)=>Number(y.strong)-Number(x.strong)||x.metres-y.metres);
}

// Compare the named complex, not the shared road, a generic mall suffix or a nearby tenant.
function mallParts(street,city,district){
  const raw=streetKey(street,city,district).replace(/[()]/g,'');
  const tail=local(raw.replace(/^.*?\d+(?:-\d+)?号/,''),city);
  const m=tail.match(/^(.{2,}?(?:太古里|太古汇|万象城|万象汇|购物中心|购物广场|商业广场|广场|商场|商城|购物公园|天街|大悦城|凯德城|天地|mall))(.*)$/);
  if(!m)return;
  const [,name,details]=m;
  const phase=details.match(/^([一二三四五六七八九十0-9]+)期/)?.[1];
  const zone=details.match(/^([a-z东西南北中])区/)?.[1];
  const block=details.match(/(?:^|区|期)([a-z]?)(\d+|[a-z])号?(?:栋|座|幢)/);
  const building=block&&((block[1]||(/^[a-z]$/.test(zone)?zone:''))+block[2].replace(/^0+(?=\d)/,''));
  const floor=details.match(/(b?\d+)层/)?.[1];
  const room=details.replace(/^.*(?:栋|座|幢|区|层)/,'').replace(/号$/,'')
    .match(/^([a-z]*\d+(?:-[a-z]*\d+)*[a-z]?)$/)?.[1];
  return {name,phase,zone,building,floor,room};
}

function uniqueMallStore(brand,a,chain,shop,nearby,siblings,reference){
  const single=r=>r&&!r.more&&r.rows.length===1&&(r.total==null||r.total===1);
  if(!single(chain)||!single(shop))return;
  const p=shop.rows[0],other=chain.rows[0],city=cityFor(a);
  if(!p.id||p.id!==other.id)return;
  const mall=mallParts(a.street,city,p.district);
  if(!mall)return;
  const base=norm(brand),stem=norm(brand.split(/[·•]/)[0]);
  const label=s=>branchLabel(s,city).replace(/店$/,'');
  const expected=label(branch(a));
  const sameBrand=name=>{
    const key=norm(splitName(name||'')[0]);
    return key===base||(/^[a-z]{5,}$/.test(stem)&&key.match(/^[a-z]+/)?.[0]===stem);
  };
  // Missing details are fine, but the two POIs must also agree with each other.
  for(const hit of [p,other]){
    if(!sameBrand(hit.name)||short(hit.city||hit.scopedCity)!==city||!validLocation(hit.location))return;
    const store=label(splitName(hit.name)[1]);
    if(store&&store!==(expected&&expected!==base?expected:mall.name))return;
    const target=mallParts(hit.address,city,hit.district);
    if(!target||target.name!==mall.name)return;
    for(const field of ['phase','zone','building','floor','room']){
      if(!target[field])continue;
      if(mall[field]&&mall[field]!==target[field])return;
      mall[field]=target[field];
    }
  }
  if(distanceFrom(p.location,other.location)>near||
    reference&&distanceFrom(reference.location,p.location)>tooFar)return;
  if(siblings.some(s=>s!==a&&(s.amapId===p.id||validLocation(s.location)&&distanceFrom(s.location,p.location)<=isolation)))return;
  if(nearby.some(b=>b.id!==p.id&&sameBrand(b.name)))return;
  return {name:p.name,street:p.address,amapId:p.id,location:p.location,strong:true,score:2,byMall:true,fromAddress:true};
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
    // AMap can omit cityname even with citylimit. Keep exact-name results
    // for the same checks as the picker, without replacing an explicit city.
    if(!pending.has(q))pending.set(q,Promise.resolve().then(()=>request(q,city)).then(result=>({
      ...result,rows:result.rows.map(p=>!p.city&&short(p.scopedCity)===city&&norm(p.name)===norm(brand)
        ?{...p,city}:p)
    })));
    return pending.get(q);
  }
  const [chain,shop,address]=await Promise.allSettled([query(brand),query(full),query(street)]);
  const rows=[...(shop.value?.rows||[]),...(chain.value?.rows||[])];
  const data=address.value||{rows:[]};
  const options=rankedPlaces(brand,a,rows,siblings);
  // Use the full city search, not just the address results, to establish uniqueness.
  const exact=singleStoreMatch(brand,a,mapResults(data),false);
  if(exact&&!siblings.some(s=>s!==a&&s.amapId&&s.amapId===exact.amapId)){
    const location={lat:exact.lat,lng:exact.lng};
    const same=options.find(b=>exact.amapId?b.amapId===exact.amapId:distanceFrom(b.location,location)<1);
    if(!same){
      const competing=options.filter(b=>b.score>=2&&!b.uncertain);
      for(const b of options)b.strong=false;
      options.unshift({name:exact.name,street:exact.address,location,amapId:exact.amapId,
        strong:!competing.length,score:2,fromAddress:true});
    }
  }
  if(chain.status==='rejected'&&!options.length)throw chain.reason;
  const hasBrand=data.rows.some(p=>norm(splitName(p.name||'')[0])===norm(brand));
  const complete=!!address.value&&[chain.value,shop.value].every(result=>
    result&&!result.more&&(result.total==null||result.total===result.rows.length));
  // A door can verify an actual store or supply a fallback only for a complete search.
  const alias=brand.match(/^([a-z][a-z0-9&'-]{3,})\s+(?=.*[烘焙蛋糕茶饮餐咖啡])/i)?.[1]
    ||brand.match(/^([一-鿿]{3,})[·•](?=.+)/)?.[1];
  const unique=uniqueStore(brand,a,chain.value,[...(shop.value?.rows||[]),...data.rows],options);
  const doorMatch=unique&&sameDoorDetail(brand,a,unique)&&!options.some(b=>b!==unique&&b.score)&&
    !siblings.some(s=>s!==a&&validLocation(s.location)&&distanceFrom(s.location,unique.location)<=isolation)&&
    [...rows,...data.rows].every(p=>norm(p.name)!==norm(brand)||!p.address||
      streetKey(p.address,city,p.district)===streetKey(a.street,city,p.district)||
      sameDoorDetail(brand,a,{...p,street:p.address}));
  if(doorMatch){
    unique.score=2;
    unique.strong=true;
  }
  let building=!data.more&&(data.total==null||data.total===data.rows.length)&&buildingMatch(a,data.rows);
  // Spend at most one address refinement: a precise door OR a named building.
  // Never use the coordinates of an unrelated tenant or a road centre.
  let refinement;
  if(!building&&unique&&!unique.strong&&complete&&!data.more&&!streetKey(a.street,city).match(roadPrefix)){
    const name=street.match(/^(.{2,}?(?:大厦|广场|购物中心|万象城|商厦|商业城|写字楼|大楼))(?=.{1,30}$)/)?.[1];
    if(name&&/^(?:[东西南北]区|[a-zA-Z]?座|[a-zA-Z]?\d|首层|[一二三四五六七八九十]+楼)/.test(street.slice(name.length))){
      refinement=name;
      const extra=await query(name).catch(()=>null);
      if(extra&&!extra.more&&(extra.total==null||extra.total===extra.rows.length))building=buildingMatch({...a,street:name},extra.rows);
    }
  }
  const needDoor=!doorMatch&&address.value&&!building&&(options.length||complete&&!hasBrand||alias&&street);
  let doorFailed=false;
  const reference=building||(needDoor?await matchDoor(a,resolve).catch(()=>{doorFailed=true;}):undefined);
  const otherNearby=reference&&data.rows.some(p=>validLocation(p.location)&&
    norm(splitName(p.name||'')[0])===norm(brand)&&distanceFrom(p.location,reference.location)<=isolation&&
    !options.some(b=>p.id?b.amapId===p.id:distanceFrom(b.location,p.location)<1));
  crossCheck(brand,a,options,reference,siblings,complete&&!otherNearby,unique);
  // Both targeted searches must independently return the same unique
  // store. A paginated address search alone cannot establish that.
  const intersection=unique&&!unique.strong&&complete&&!reference&&!doorFailed&&
    !branch(a)&&unique.amapId&&sameIntersectionRoad(a,unique)&&
    shop.value.rows.some(p=>p.id===unique.amapId&&norm(p.name)===norm(brand)&&short(p.city)===city&&
      sameIntersectionRoad(a,{...p,street:p.address}))&&
    !options.some(b=>b!==unique&&b.score)&&
    !siblings.some(s=>s!==a&&validLocation(s.location)&&distanceFrom(s.location,unique.location)<=isolation);
  if(intersection){unique.strong=true;unique.byRoad=true;}
  if(alias&&!unique&&street&&!options.some(b=>b.score||b.strong)){
    const extra=await query(storeQuery(alias,a)).catch(()=>({rows:[]}));
    const hit=rankedPlaces(alias,a,rows.concat(extra.rows,data.rows),siblings).find(b=>b.strong&&b.score>=2);
    if(hit){
      options.unshift({...hit,fromAddress:true});
      crossCheck(brand,a,options,reference,siblings,false);
    }
  }
  // Reuse the two independent queries. A merged picker list cannot prove uniqueness.
  const mall=full!==brand&&!options.some(b=>b.strong)&&
    uniqueMallStore(brand,a,chain.value,shop.value,data.rows,siblings,reference);
  if(mall){
    const existing=options.find(b=>b.amapId===mall.amapId);
    if(existing)Object.assign(existing,mall);
    else options.unshift(mall);
  }
  if(reference&&!options.length&&!hasBrand&&complete){
    options.push(reference);
  }
  // Keep diagnostics in the open form only. Never include credentials or the share URL.
  const details=[];
  for(const [label,q,result] of [['品牌',brand,chain],['门店',full,shop],['地址',street,address]]){
    if(!q||label==='门店'&&full===brand)continue;
    details.push(label+'「'+q+'」 · '+(result.value?result.value.rows.length+' 项'+(result.value.more?'（还有更多）':''):'查询失败'));
  }
  if(mall)details.push('同城同商场，品牌和门店搜索唯一且地点编号一致');
  if(intersection)details.push('同城唯一同名，店名和组合搜索均指向同一路口的门店');
  if(doorMatch)details.push('同城唯一同名，路名和门牌一致');
  if(refinement)details.push('楼栋补查「'+refinement+'」');
  if(doorFailed)details.push('门牌查询失败');
  else if(reference)details.push('已找到'+(building?'楼栋':'门牌')+'位置');
  const targeted=mapResults({rows}).filter(p=>!p.city||short(p.city)===city);
  const picker={brand,city,street,targeted,address:address.value};
  if(!options.length)details.push('未能自动确认本店，请在列表中核对店名和地址');
  for(const b of options.slice(0,3)){
    details.push([b.name,b.street,distanceLabel(b)].filter(Boolean).join(' · '));
  }
  return {rows,options,details,picker,more:chain.value?.more,warning:chain.reason||shop.reason||address.reason};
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
