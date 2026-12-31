import {cityName} from '../../js/services/find.mjs';
import {label,ratingName} from '../ui/collection.mjs';

const text=value=>typeof value==='string'?value.trim():'';
const words=value=>Array.isArray(value)?value.map(text).filter(Boolean):[];
const norm=value=>text(value).normalize('NFKC').toLowerCase();

// Project explicitly before filtering. Private notes must not even influence hits.
export function catalog({shops}){
  return shops.map(r=>({
    id:r.id,name:text(r.name),category:text(r.cuisine),subcategory:text(r.subcategory),
    status:r.status==='wishlist'?'想去':'去过',rating:ratingName(label(r)),
    price:Number.isFinite(r.pricePerPerson)?r.pricePerPerson:null,
    dishes:words(r.dishes),scenes:words(r.scene),
    branches:r.addresses.map(a=>({name:text(a.name),city:cityName(a.city),
      area:text(a.district),street:text(a.street)}))
  }));
}

export function lookup(rows,{query='',city='',status='',category='',maxPrice,limit=5}={},pick=false){
  if(!Number.isInteger(limit)||limit<1||limit>20)throw Error('返回数量应为 1 至 20');
  if(maxPrice!==undefined&&(!Number.isFinite(maxPrice)||maxPrice<0))throw Error('人均上限无效');
  const tokens=norm(query).split(/\s+/).filter(Boolean);
  const hits=[];
  for(const r of rows){
    if(pick&&r.rating==='踩雷')continue;
    if(status&&status!==r.rating&&status!==r.status)continue;
    if(category&&![r.category,r.subcategory].includes(category))continue;
    if(maxPrice!==undefined&&(r.price==null||r.price>maxPrice))continue;
    const fields=[r.name,r.category,r.subcategory,r.rating,r.status,...r.dishes,...r.scenes].map(norm);
    const rest=tokens.filter(t=>!fields.some(f=>f.includes(t)));
    const branches=r.branches.filter(b=>(!city||b.city===cityName(city))&&
      rest.every(t=>Object.values(b).some(f=>norm(f).includes(t))));
    if((city||rest.length)&&!branches.length)continue;
    hits.push({...r,branches});
  }
  const results=pick&&hits.length?[hits[Math.floor(Math.random()*hits.length)]]:hits.slice(0,limit);
  return {total:hits.length,results};
}
