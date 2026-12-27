import {norm,splitName,inferCity} from './dianping.mjs';
import {candidate} from './branches.mjs';
import {validLocation} from './find.mjs';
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

// Search a short distinguishing phrase first. Full receipts often include
// floor and unit text that isn't indexed by the place search service.
export function storeQuery(brand,a){
  const city=cityFor(a);
  const name=local(branch(a),city);
  const street=local(a.street,city);
  const hint=(name&&norm(name)!==norm(brand)?name:'')||
    street.match(roadPrefix)?.[1]||street.match(/^.+?(?:万象城|购物中心|广场|商场|大厦)/)?.[0]||street;
  return hint?brand+' '+hint:brand;
}
export function rankedPlaces(brand,a,rows,siblings=[]){
  const city=cityFor(a);
  if(!city||validLocation(a.location))return [];
  const name=local(branch(a),city);
  const seen=new Set(),options=[];
  for(const p of rows){
    if(!validLocation(p.location)||short(p.city)!==city)continue;
    const b=candidate({...p,city},brand,city);
    if(!b)continue;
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
    b.strong=!!(b.score&&!b.uncertain&&!conflict);
    options.push(b);
  }
  options.sort((x,y)=>y.score-x.score);
  if(options.filter(b=>b.score).length!==1)for(const b of options)b.strong=false;
  return options;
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
export async function lookupLocation(brand,a,siblings=[],request=search,resolve=geocode){
  const city=cityFor(a);
  if(!city||!brand||validLocation(a.location))return [];
  const query=storeQuery(brand,a);
  const rows=(await request(query,city)).rows;
  let options=rankedPlaces(brand,a,rows,siblings);
  if(query!==brand&&!options.some(b=>b.strong)){
    const fallback=await request(brand,city);
    options=rankedPlaces(brand,a,rows.concat(fallback.rows),siblings);
  }
  if(!options.length){
    const door=await matchDoor(a,resolve);
    if(door)options.push(door);
  }
  return options;
}
export function setMissingPoint(a,b){
  if(!a||validLocation(a.location)||!validLocation(b?.location))return false;
  a.location={lat:b.location.lat,lng:b.location.lng};
  a.amapId=b.amapId||null;
  if(b.door)a.locationSource='door';
  return true;
}
