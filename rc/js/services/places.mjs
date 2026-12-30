// Store separately from all collections and backups. Preserve existing tab-only settings.
const token='aftertaste-rc9b-map';
function read(persistent){
  try{
    const data=JSON.parse((persistent?localStorage:sessionStorage).getItem(token));
    if(typeof data?.key==='string'&&data.key)return data;
  }catch{}
}
const settings=()=>read(true)||read(false);
export const configured=()=>!!settings();
export const remembered=()=>!!read(true);
export function mapConfigSummary(){
  const saved=settings();
  if(!saved)return null;
  return {maskedKey:'••••'+(saved.key.length>4?saved.key.slice(-4):''),hasCode:!!saved.securityCode};
}
let sdk,loadedKey;
export function configure(key,securityCode,remember=false) {
  const previous=settings();
  if(key){
    (remember?localStorage:sessionStorage).setItem(token,JSON.stringify({key,securityCode}));
    (remember?sessionStorage:localStorage).removeItem(token);
  }else{
    localStorage.removeItem(token);
    sessionStorage.removeItem(token);
  }
  if(loadedKey&&(!key||key!==loadedKey||securityCode!==previous?.securityCode))location.reload();
}
export function updateMapConfig(key,code,remember){
  const saved=settings();
  const nextKey=key||saved?.key;
  if(!nextKey)return;
  // Keep the matching secret on partial edits, never pair it with a different key.
  configure(nextKey,code||(nextKey===saved?.key?saved.securityCode:''),remember);
}
// Only display known status codes. Raw SDK responses can contain request credentials.
export function searchFailure(data){
  const info=[data?.info,data?.infocode,data?.message,typeof data==='string'?data:''].join(' ');
  const errors=[
    [/INVALID_USER_KEY|10001/, 'Key 无效或已过期'],
    [/USERKEY_PLAT_NOMATCH|10009/, 'Key 类型不匹配，请使用 Web 端（JS API）'],
    [/INVALID_USER_DOMAIN|10006/, '域名未获授权，请核对高德控制台的域名白名单'],
    [/INVALID_USER_SCODE|INVALID_USER_SIGNATURE|10008/, '安全验证失败，请核对同一 Key 的安全密钥'],
    [/SERVICE_NOT_AVAILABLE|10002/, '没有此服务的权限，请核对高德控制台'],
    [/LIMIT|TOO_FREQUENT|10003|10004/, '已达到调用限制，请稍后再试或检查配额']
  ];
  for(const [pattern,hint] of errors){
    const code=info.match(pattern)?.[0];
    if(code)return new Error('高德返回 '+code+' · '+hint);
  }
  return new Error('高德查询失败，未返回明确原因。请检查网络并测试已保存的配置。');
}
function load() {
  if (sdk) return sdk;
  const {key,securityCode}=settings()||{};
  if(!key)throw new Error('请先配置高德地图');
  loadedKey=key;
  window._AMapSecurityConfig={securityJsCode:securityCode};
  sdk=new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    script.src='https://webapi.amap.com/maps?v=2.0&key='+encodeURIComponent(key)+'&plugin=AMap.PlaceSearch,AMap.Geocoder';
    script.onload=()=>window.AMap?.PlaceSearch?resolve(window.AMap):reject(new Error('高德服务未加载，请核对配置'));
    script.onerror=()=>reject(new Error('高德加载失败，请检查网络'));
    document.head.append(script);
  }).catch(error=>{sdk=null;throw error;});
  return sdk;
}
function coordinates(p){
  const lng=Number(p?.getLng?.()??p?.lng),lat=Number(p?.getLat?.()??p?.lat);
  return lng>0&&lng<=180&&lat>0&&lat<=90?Utils.gcj02ToWgs84(lng,lat):null;
}
// Limit starts, not completions. Load the SDK before taking slots so a slow
// script download cannot release several seconds of requests at once.
function requestPool(){
  const starts=[],queue=[],pending=new Map(),cache=new Map();
  function drain(){
    while(queue.length){
      const now=performance.now();
      while(starts.length&&now-starts[0]>=1050)starts.shift();
      if(starts.length===3){
        setTimeout(drain,Math.ceil(1050-(now-starts[0])));
        return;
      }
      starts.push(now);
      queue.shift()();
    }
  }
  return async (key,send,fresh=false)=>{
    let timer;
    const api=await Promise.race([load(),new Promise((_,reject)=>{
      timer=setTimeout(()=>reject(Error('高德加载超时，请检查网络')),12000);
    })]).finally(()=>clearTimeout(timer));
    const hit=cache.get(key);
    if(!fresh&&hit?.expires>Date.now())return structuredClone(hit.value);
    cache.delete(key);
    if(!fresh&&pending.has(key))return structuredClone(await pending.get(key));
    const task=new Promise((resolve,reject)=>{
      queue.push(()=>send(api).then(resolve,reject));
      if(queue.length===1)drain();
    });
    if(fresh)return task;
    pending.set(key,task);
    try{
      const value=await task;
      // Keep raw results only. Every import reruns scoring and sibling checks.
      if((value.rows||value).length){
        if(cache.size>=96)cache.delete(cache.keys().next().value);
        cache.set(key,{value,expires:Date.now()+180000});
      }
      return structuredClone(value);
    }finally{pending.delete(key);}
  };
}
const placesPool=requestPool(),geocodePool=requestPool();
export function geocode(address,city){
  return geocodePool(JSON.stringify([city,address]),api=>requestDoor(api,address,city));
}
async function requestDoor(api,address,city){
  if(!api.Geocoder)throw Error('高德地址查询未加载');
  let timeout;
  try{
    return await new Promise((resolve,reject)=>{
      timeout=setTimeout(()=>reject(Error('高德地址查询超时')),6500);
      new api.Geocoder({city}).getLocation(address,(status,data)=>{
        if(status==='no_data')return resolve([]);
        if(status!=='complete'||!Array.isArray(data?.geocodes))return reject(searchFailure(data));
        resolve(data.geocodes.map(g=>({
          city:String(g.addressComponent?.city||''),district:String(g.addressComponent?.district||''),
          formatted:String(g.formattedAddress||''),level:g.level,location:coordinates(g.location)
        })));
      });
    });
  }finally{clearTimeout(timeout);}
}
function request(api,keyword,city,pageIndex){
  return new Promise((resolve,reject)=>{
    const service=new api.PlaceSearch({pageIndex,pageSize:20,city,citylimit:true});
    service.search(keyword,(status,data)=>{
      if(status==='no_data'&&(!data?.infocode||String(data.infocode)==='10000'))return resolve({rows:[],more:false});
      if(status!=='complete'||!Array.isArray(data?.poiList?.pois))return reject(searchFailure(data));
      const rows=data.poiList.pois.map(p=>{
        return {scopedCity:city,id:p.id,name:p.name,address:String(p.address||''),district:p.adname||'',
          city:Utils.shortCityName(p.cityname||''),
          location:coordinates(p.location)};
      });
      resolve({rows,total:Number(data.poiList.count)||rows.length,more:rows.length>0 && pageIndex*20<Number(data.poiList.count)});
    });
  });
}
export function search(keyword,city,page=1,{fresh=false}={}) {
  return placesPool(JSON.stringify([city,keyword,page]),api=>timedSearch(api,keyword,city,page),fresh);
}
async function timedSearch(api,keyword,city,page){
  let timeout;
  try {
    return await Promise.race([request(api,keyword,city,page),new Promise((_,reject)=>{
      timeout=setTimeout(()=>reject(new Error('查询超时，可重试或先存文字地址')),12000);
    })]);
  } finally {clearTimeout(timeout);}
}

// For occasional, explicit searches in the preview. No GPS or collection data.
const cache=new Map();
export function placeResults(features){
  const points=[];
  for(const feature of features){
    const p=feature.properties;
    if(!p?.name||feature.geometry?.type!=='Point')continue;
    const [lng,lat]=feature.geometry.coordinates;
    if(!Number.isFinite(lng)||!Number.isFinite(lat)||Math.abs(lat)>85||Math.abs(lng)>180)continue;
    if(points.some(v=>v.name===p.name&&Math.hypot(v.lat-lat,v.lng-lng)<.0015))continue;
    const street=[...new Set([p.city,p.district,p.street,p.housenumber].filter(v=>v&&v!==p.name))].join(' · ');
    points.push({name:p.name,street,lat,lng});
  }
  return points;
}
export async function publicPlaces(keyword,city){
  const q=[city,keyword].filter(Boolean).join(' ');
  if(cache.has(q))return cache.get(q);
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),7500);
  try{
    const response=await fetch('https://photon.komoot.io/api/?'+new URLSearchParams({limit:8,q}),
      {signal:controller.signal,credentials:'omit'});
    if(!response.ok)throw Error('搜索服务暂不可用');
    const {features=[]}=await response.json();
    const rows=placeResults(features);
    // A single visible row after filtering/deduplication can still be ambiguous.
    if(features.length===1&&rows.length===1){
      const {city,district,street,housenumber}=features[0].properties;
      Object.assign(rows[0],{unique:true,city,district,address:[street,housenumber].filter(Boolean).join('')});
    }
    if(cache.size>=40)cache.delete(cache.keys().next().value);
    cache.set(q,rows);
    return rows;
  }finally{clearTimeout(timer);}
}
