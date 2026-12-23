export const guangzhou={lat:23.126,lng:113.32};
const gray=part=>'https://services.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_'+part+'/MapServer/tile/{z}/{y}/{x}';
const layers=[
  ['标准','https://tile.openstreetmap.org/{z}/{x}/{y}.png','© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'],
  ['浅灰',gray('Base'),'Tiles © Esri, HERE, Garmin, OpenStreetMap contributors',gray('Reference')],
];
export function createMap(host,{origin,radius,rows=[],pick=false,centre,zoom,onMove,onTap,onSelect}){
  const target=host.querySelector('.tiles');
  const map=L.map(target,{zoomControl:false,attributionControl:true,maxZoom:19,minZoom:3});
  map.attributionControl.setPrefix(false);
  L.control.zoom({position:'bottomright'}).addTo(map);
  const groups=new Map();
  for(const row of rows)for(const branch of row.branches){
    const {lat,lng}=branch.address.location;
    const key=lat+','+lng;
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push({shop:row.shop,...branch});
  }
  const points=[...groups.values()].map(g=>g[0].address.location);
  if(centre)map.setView(centre,zoom||15);
  else if(origin&&radius){
    const bounds=L.latLng(origin).toBounds(radius*2);
    map.setView(origin,Math.min(17,map.getBoundsZoom(bounds,false,L.point(28,28))));
  }
  else if(origin?.gps)map.setView(origin,15);
  else if(points.length)map.fitBounds(origin?[origin,...points]:points,{padding:[32,32],maxZoom:16});
  else map.setView(origin||guangzhou,origin?15:12);
  const notice=host.querySelector('.tile-status'),toggle=host.querySelector('.base');
  let layer,labels,timer,tries=0,removed=false;
  function mount(n){
    if(removed)return;
    clearTimeout(timer);
    if(layer)map.removeLayer(layer);
    if(labels){map.removeLayer(labels);labels=null;}
    const [name,url,attribution,reference]=layers[n];
    toggle.textContent=name+' ⇄';
    toggle.onclick=()=>{tries=0;mount((n+1)%layers.length);};
    let loaded=false;
    const limits={maxNativeZoom:reference?16:19,maxZoom:19};
    const active=layer=L.tileLayer(url,{attribution,...limits});
    const fallback=()=>{
      if(loaded||layer!==active||removed)return;
      if(++tries<layers.length)mount((n+1)%layers.length);
      else notice.textContent='底图暂不可用，点右上角切换';
    };
    notice.textContent='正在加载底图…';
    active.on('tileload',()=>{
      if(layer!==active||removed)return;
      loaded=true;
      clearTimeout(timer);
      notice.textContent='';
      sessionStorage.setItem('aftertaste-base',String(n));
    });
    active.on('load',fallback);
    timer=setTimeout(fallback,6500);
    active.addTo(map);
    if(reference)labels=L.tileLayer(reference,{...limits,zIndex:2}).addTo(map);
  }
  mount(sessionStorage.getItem('aftertaste-base')==='1'?1:0);
  if(!pick&&origin){
    if(radius)L.circle(origin,{radius,color:'#bd452e',dashArray:'5 6',weight:1.6,fillOpacity:0.05,interactive:false}).addTo(map);
    const icon=L.divIcon({className:'origin-dot',iconSize:[20,20],iconAnchor:[10,10]});
    L.marker(origin,{icon,pane:'tooltipPane',interactive:false,keyboard:false}).addTo(map);
  }
  for(const group of groups.values()){
    const {address,shop}=group[0];
    const title=group.length>1?group.length+' 个门店':shop.name+' '+address.name;
    const symbol=group.length>1?group.length:shop.status==='wishlist'?'♡':'✓';
    const icon=L.divIcon({className:'pin '+(shop.status==='wishlist'?'wish':''),iconSize:[30,30],iconAnchor:[15,30],html:'<span>'+symbol+'</span>'});
    L.marker(address.location,{title,icon,keyboard:true,riseOnHover:true}).addTo(map)
      .on('click',()=>onSelect(group));
  }
  map.on('moveend',()=>onMove?.(map.getCenter(),map.getZoom()));
  map.on('click',e=>onTap?.(e.latlng,map));
  const resize=new ResizeObserver(()=>map.invalidateSize({pan:false}));
  resize.observe(target);
  return {map,destroy(){removed=true;clearTimeout(timer);resize.disconnect();map.remove();}};
}
