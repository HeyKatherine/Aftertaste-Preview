// Config is scoped to this tab and is never included in the collection.
const token='aftertaste-preview-map';
export const configured=()=>!!sessionStorage.getItem(token);
let sdk,loadedKey;
export function configure(key,securityCode) {
  if(key)sessionStorage.setItem(token,JSON.stringify({key,securityCode}));
  else sessionStorage.removeItem(token);
  if (loadedKey) location.reload();
}
function load() {
  if (sdk) return sdk;
  const {key,securityCode}=JSON.parse(sessionStorage.getItem(token)||'{}');
  if(!key)throw new Error('请先配置高德地图');
  loadedKey=key;
  window._AMapSecurityConfig={securityJsCode:securityCode};
  sdk=new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    script.src='https://webapi.amap.com/maps?v=2.0&key='+encodeURIComponent(key)+'&plugin=AMap.PlaceSearch';
    script.onload=()=>window.AMap?.PlaceSearch?resolve(window.AMap):reject(new Error('高德服务未加载，请核对配置'));
    script.onerror=()=>reject(new Error('高德加载失败，请检查网络'));
    document.head.append(script);
  }).catch(error=>{sdk=null;throw error;});
  return sdk;
}
async function request(keyword,city,pageIndex){
  const api=await load();
  return new Promise((resolve,reject)=>{
    const service=new api.PlaceSearch({pageIndex,pageSize:20,city,citylimit:true});
    service.search(keyword,(status,data)=>{
      if(status==='no_data')return resolve({rows:[],more:false});
      if(status!=='complete'||!data?.poiList) return reject(new Error('高德查询失败，请检查网络、Key 与域名设置'));
      const rows=data.poiList.pois.map(p=>{
        const lng=Number(p.location?.getLng?.()??p.location?.lng);
        const lat=Number(p.location?.getLat?.()??p.location?.lat);
        return {id:p.id,name:p.name,address:String(p.address||''),district:p.adname||'',
          city:Utils.shortCityName(p.cityname||p.pname||''),
          location:lng>0&&lng<=180&&lat>0&&lat<=90?Utils.gcj02ToWgs84(lng,lat):null};
      });
      resolve({rows,more:rows.length>0 && pageIndex*20<Number(data.poiList.count)});
    });
  });
}
export async function search(keyword,city,page=1) {
  let timeout;
  try {
    return await Promise.race([request(keyword,city,page),new Promise((_,reject)=>{
      timeout=setTimeout(()=>reject(new Error('查询超时，可重试或先存文字地址')),12000);
    })]);
  } finally {clearTimeout(timeout);}
}
