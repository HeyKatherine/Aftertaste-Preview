// Resolve historical city labels at read time, leaving saved addresses intact.
export function cityName(value){
  const raw=String(value||'').trim();
  const name=raw.replace(/特别行政区$|[省市]$/,'');
  if(/^(?:佛山市?)?顺德区?$/.test(name))return '佛山';
  return name.length>=2?name:raw;
}
export const blankFilters=()=>({cities:[],categories:[],subcategories:[],ratings:[],scenes:[],min:'',max:''});
const accepts=(set,value)=>!set.length||set.includes(value);
export function validLocation(point){
  return !!point&&Number.isFinite(point.lat)&&Number.isFinite(point.lng)&&
    Math.abs(point.lat)<=85.05113&&Math.abs(point.lng)<=180;
}
export function distanceFrom(origin,point){
  if(!validLocation(origin)||!validLocation(point))return null;
  const rad=Math.PI/180;
  const d=Math.sin((point.lat-origin.lat)*rad/2)**2+
    Math.cos(origin.lat*rad)*Math.cos(point.lat*rad)*Math.sin((point.lng-origin.lng)*rad/2)**2;
  return 12742000*Math.asin(Math.sqrt(Math.min(1,d)));
}

// Category and price belong to the brand. City and distance belong to the same address.
export function findRows(shops,{origin,radius,find,filters:f,includeUnlocated=false}){
  const cities=f.cities.map(cityName);
  const rows=[];
  for(const shop of shops){
    if(shop.myRating==='踩雷'||!accepts(f.ratings,shop.myRating)||!accepts(f.categories,shop.cuisine))continue;
    if(find==='想去'&&shop.status!=='wishlist'||find==='去过'&&shop.status!=='visited'||
      find==='必回访'&&shop.myRating!=='必回访')continue;
    if(f.scenes.length&&!f.scenes.some(s=>shop.scene?.includes(s)))continue;
    const branches=[];
    const allowMissing=includeUnlocated&&(!origin||!radius);
    shop.addresses.forEach((a,index)=>{
      if((!allowMissing&&!validLocation(a.location))||!accepts(cities,cityName(a.city))||!accepts(f.subcategories,shop.subcategory))return;
      const price=shop.pricePerPerson;
      if((f.min!==''||f.max!=='')&&(price==null||f.min!==''&&price<Number(f.min)||f.max!==''&&price>Number(f.max)))return;
      const meters=distanceFrom(origin,a.location);
      if(meters!=null&&radius&&meters>radius)return;
      branches.push({address:a,index,meters,price});
    });
    if(!branches.length){
      const price=shop.pricePerPerson;
      if(allowMissing&&!shop.addresses.length&&!f.cities.length&&accepts(f.subcategories,shop.subcategory)&&
        (f.min===''||price!=null&&price>=Number(f.min))&&(f.max===''||price!=null&&price<=Number(f.max)))
        rows.push({shop,branches});
      continue;
    }
    branches.sort((a,b)=>(a.meters??Infinity)-(b.meters??Infinity));
    rows.push({shop,branches,first:branches[0]});
  }
  return rows.sort((a,b)=>(a.first?.meters??Infinity)-(b.first?.meters??Infinity));
}
export function shuffle(rows){
  const deck=rows.slice();
  for(let i=deck.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1));
    [deck[i],deck[j]]=[deck[j],deck[i]];
  }
  return deck;
}

// WGS84 latitude/longitude, including iPhone Compass degrees, minutes and seconds.
export function parsePosition(text){
  const s=text.trim().normalize('NFKC').toUpperCase().replace(/北纬/g,'N').replace(/南纬/g,'S')
    .replace(/东经/g,'E').replace(/西经/g,'W');
  const decimal=s.match(/^([+-]?\d+(?:\.\d+)?)(?:\s*[,;]\s*|\s+)([+-]?\d+(?:\.\d+)?)$/);
  if(decimal){
    const point={lat:Number(decimal[1]),lng:Number(decimal[2])};
    return validLocation(point)?point:null;
  }
  const parts=s.split(/\s*[,;]\s*|(?<=[NS])\s+|\s+(?=[EW])/);
  if(parts.length!==2)return null;
  function component(part,axis){
    const m=part.match(/^([NSEW])?\s*(\d+(?:\.\d+)?)\s*°?\s*(?:(\d+)\s*['′]\s*(\d+(?:\.\d+)?)\s*(?:"|′′|″|'')?)?\s*([NSEW])?$/);
    if(!m||!!m[1]===!!m[5])return NaN;
    const dir=m[1]||m[5],minutes=Number(m[3]||0),seconds=Number(m[4]||0);
    if(!axis.includes(dir)||minutes>=60||seconds>=60)return NaN;
    return (Number(m[2])+minutes/60+seconds/3600)*('SW'.includes(dir)?-1:1);
  }
  const point={lat:component(parts[0],'NS'),lng:component(parts[1],'EW')};
  return validLocation(point)?point:null;
}
