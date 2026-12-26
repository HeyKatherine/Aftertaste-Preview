export const guangzhou={lat:23.126,lng:113.32};
const layers=[
  ['https://webrd01.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=7&x={x}&y={y}&z={z}','© 高德地图'],
  ['https://tile.openstreetmap.org/{z}/{x}/{y}.png','© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'],
];
// Keep the app, GPS, tap results and persisted addresses in WGS84.
// Only the projection for the domestic layer uses GCJ02.
function domesticCRS(){
  const base=L.CRS.EPSG3857;
  return L.extend({},base,{
    latLngToPoint(p,z){
      const gcj=Utils.wgs84ToGcj02(p.lng,p.lat);
      return base.latLngToPoint(L.latLng(gcj),z);
    },
    pointToLatLng(point,z){
      const p=base.pointToLatLng(point,z);
      const w=Utils.gcj02ToWgs84(p.lng,p.lat);
      const check=Utils.wgs84ToGcj02(w.lng,w.lat);
      return L.latLng(w.lat+p.lat-check.lat,w.lng+p.lng-check.lng);
    }
  });
}

export function createMap(host,options){
  const notice=host.querySelector('.tile-status');
  let active,remaining,dead=false;
  function mount(i,attempts){
    if(dead)return;
    const view=active?{centre:active.map.getCenter(),zoom:active.map.getZoom()}:{};
    active?.destroy();
    remaining=attempts;

    notice.textContent='正在加载底图…';
    active=renderMap(host,{...options,...view},i,ok=>{
      if(dead)return;
      if(ok){
        remaining=layers.length;
        notice.textContent='';
      }else if(remaining>1){
        mount((i+1)%layers.length,remaining-1);
      }else{
        notice.textContent='底图连接失败 · 点此重试';
      }
    });
  }
  const retry=()=>mount(0,layers.length);
  notice.onclick=retry;
  retry();
  const reconnect=()=>{if(notice.textContent)retry();};
  window.addEventListener('online',reconnect);
  return {highlight(){active.highlight()},get map(){return active.map;},destroy(){
    dead=true;
    window.removeEventListener('online',reconnect);
    active.destroy();
  }};
}

function renderMap(host,{origin,myPosition,radius,rows=[],pick=false,centre,zoom,onMove,onTap,onSelect,onBrowse,marker,markerReady},index,report){
  const target=host.querySelector('.tiles');
  const map=L.map(target,{fadeAnimation:false,zoomControl:false,attributionControl:true,maxZoom:19,minZoom:3,
    crs:index===0?domesticCRS():L.CRS.EPSG3857});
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
  else if(origin)map.setView(origin,15);
  else if(points.length){
    // Frame the main neighbourhood first, including legacy branches with no city field.
    const focus=initialArea(points);
    map.fitBounds(focus,{padding:[32,32],maxZoom:15});
  }else map.setView(guangzhou,12);
  const [url,attribution]=layers[index];
  const layer=L.tileLayer(url,{attribution,updateWhenZooming:false,updateWhenIdle:true,keepBuffer:3,maxNativeZoom:index===0?18:19,maxZoom:19});
  let timer,check,removed=false;
  // Check visible coverage, not just a single successful request. Leaflet also
  // emits load when every tile failed. Ignore stale tiles after moving the map.
  function inspect(final){
    if(removed)return;
    const box=target.getBoundingClientRect();
    if(!box.width||!box.height)return;
    const cx=box.left+box.width/2,cy=box.top+box.height/2;
    let area=0,center=false;
    for(const img of layer.getContainer().querySelectorAll('.leaflet-tile-loaded')){
      if(!img.naturalWidth)continue;
      const r=img.getBoundingClientRect();
      const w=Math.max(0,Math.min(r.right,box.right)-Math.max(r.left,box.left));
      const h=Math.max(0,Math.min(r.bottom,box.bottom)-Math.max(r.top,box.top));
      area+=w*h;
      if(cx>=r.left&&cx<=r.right&&cy>=r.top&&cy<=r.bottom)center=true;
    }
    const ok=center&&area>=box.width*box.height*.86;
    if(ok||final){
      clearTimeout(timer);
      report(ok);
    }
  }
  function watch(){
    if(removed)return;
    clearTimeout(timer);
    clearTimeout(check);
    timer=setTimeout(()=>inspect(true),5500);
  }
  function schedule(final){
    clearTimeout(check);
    check=setTimeout(()=>inspect(final),final?350:80);
  }
  map.on('movestart',()=>{clearTimeout(timer);clearTimeout(check)});
  layer.on('loading',watch).on('load',()=>schedule(true));
  layer.addTo(map);
  map.on('moveend',()=>{if(!removed){watch();schedule(false);}});
  watch();
  function locationMarker(point,className,size,anchor,title){
    const icon=L.divIcon({className,iconSize:size,iconAnchor:anchor,
      html:className==='target-pin'?'<svg viewBox="0 0 32 40"><path d="M16 38C12 33 2 23 2 16a14 14 0 1 1 28 0c0 7-10 17-14 22Z" fill="#ffe27c" stroke="#24231d" stroke-width="2.5"/><circle cx="16" cy="16" r="5" fill="#24231d"/></svg>':''});
    L.marker(point,{icon,pane:'tooltipPane',interactive:false,keyboard:false,title}).addTo(map);
  }
  if(myPosition)locationMarker(myPosition,'origin-dot',[20,20],[10,10],'我的位置');
  if(!pick&&origin){
    if(radius)L.circle(origin,{radius,color:'#bd452e',dashArray:'5 6',weight:1.6,fillOpacity:0.05,interactive:false}).addTo(map);
    if(!origin.gps)locationMarker(origin,'target-pin',[30,38],[15,38],'找店中心');
  }
  const pins=[];
  for(const group of groups.values()){
    const {address,shop}=group[0];
    const title=group.length>1?group.length+' 个门店':shop.name+' '+address.name;
    const icon=L.divIcon({className:'foodPin',iconSize:[42,42],iconAnchor:[21,21],html:marker(group)});
    const pin=L.marker(address.location,{title,icon,keyboard:true,riseOnHover:true}).addTo(map)
      .on('click',()=>onSelect(group));
    pins.push({pin,group});
  }
  function highlight(){
    for(const {pin,group} of pins){
      const el=pin.getElement();
      markerReady(el,group);
      pin.setZIndexOffset(el.classList.contains('chosen')?2000:0);
    }
  }
  highlight();
  map.on('dragend',()=>onBrowse?.());
  map.on('moveend',()=>{if(!removed)onMove?.(map.getCenter(),map.getZoom());});
  map.on('click',e=>onTap?.(e.latlng,map));
  const resize=new ResizeObserver(()=>{
    if(host.parentElement?.querySelector('#nearby.dragging,#nearby[data-mode=full]'))return;
    const size=map.getSize();
    if(size.x!==target.clientWidth||size.y!==target.clientHeight)map.invalidateSize({animate:false});
  });
  resize.observe(target);
  return {map,highlight,destroy(){removed=true;clearTimeout(timer);clearTimeout(check);resize.disconnect();map.remove();}};
}

// Use neighbouring cells to avoid splitting a city at a grid boundary.
export function initialArea(points){
  if(points.length<2)return points;
  const cells=new Map(),cell=p=>[Math.floor(p.lat*4),Math.floor(p.lng*4)];
  for(const p of points){
    const key=cell(p).join(',');
    cells.set(key,(cells.get(key)||0)+1);
  }
  let best=0,focus;
  for(const p of points){
    const [a,b]=cell(p);
    let count=0;
    for(let x=a-1;x<=a+1;x++)for(let y=b-1;y<=b+1;y++)count+=cells.get(x+','+y)||0;
    if(count>best){best=count;focus=[a,b]}
  }
  return points.filter(p=>cell(p).every((v,i)=>Math.abs(v-focus[i])<=1));
}
