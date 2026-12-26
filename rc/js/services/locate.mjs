import {norm,splitName,inferCity} from './dianping.mjs';
import {candidate} from './branches.mjs';
import {validLocation} from './find.mjs';
import {search} from './places.mjs';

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
  return key.replace(/(\d)(商铺|铺位|铺)$/,'$1');
}
const branch=a=>splitName(a.name||'')[1]||a.name||'';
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
    const sameStreet=street.length>=4&&street===streetKey(b.street,city,b.district);
    const sameName=named&&name===other;
    const conflict=(named&&!sameName)||(street&&b.street&&!sameStreet);
    b.score=(sameStreet?2:0)+(sameName?1:0);
    b.strong=!!(b.score&&!b.uncertain&&!conflict);
    options.push(b);
  }
  options.sort((x,y)=>y.score-x.score);
  if(options.filter(b=>b.score).length!==1)for(const b of options)b.strong=false;
  return options;
}
export async function lookupLocation(brand,a,siblings=[],request=search){
  const city=cityFor(a);
  if(!city||!brand||validLocation(a.location))return [];
  const detail=[a.name&&branch(a),a.street].filter(x=>x&&norm(x)!==norm(brand)).join(' ');
  const rows=(await request(detail?brand+' '+detail:brand,city)).rows;
  let options=rankedPlaces(brand,a,rows,siblings);
  if(detail&&!options.some(b=>b.strong)){
    const fallback=await request(brand,city);
    options=rankedPlaces(brand,a,rows.concat(fallback.rows),siblings);
  }
  return options;
}
export function setMissingPoint(a,b){
  if(!a||validLocation(a.location)||!validLocation(b?.location))return false;
  a.location={lat:b.location.lat,lng:b.location.lng};
  a.amapId=b.amapId||null;
  return true;
}
