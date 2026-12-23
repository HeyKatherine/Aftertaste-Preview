export const guangzhou={lat:23.126,lng:113.32};
const gray=part=>'https://services.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_'+part+'/MapServer/tile/{z}/{y}/{x}';
const layers=[
  ['高德','https://webrd01.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=7&x={x}&y={y}&z={z}','© 高德地图'], 
  ['标准','https://tile.openstreetmap.org/{z}/{x}/{y}.png','© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'],
  ['浅灰',gray('Base'),'Tiles © Esri, HERE, Garmin, OpenStreetMap contributors',gray('Reference')],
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

// Native-size tiles keep the original label edges. Major names use neutral
// dark ink, while minor POIs use blue-grey and street names use ochre.
function simplify(ctx){
  const bitmap=ctx.getImageData(0,0,256,256),p=bitmap.data;
  // Preserve complete glyph edges near dark neutral strokes. Using a single
  // intensity cutoff leaves isolated dark specks in anti-aliased POI labels.
  const ink=new Uint8Array(256*256);
  for(let n=0;n<ink.length;n++){
    const i=n*4;
    if(Math.max(p[i],p[i+1],p[i+2])>55)continue;
    const x=n%256,y=n>>8;
    for(let row=Math.max(0,y-2);row<=Math.min(255,y+2);row++){
      ink.fill(1,row*256+Math.max(0,x-2),row*256+Math.min(256,x+3));
    }
  }
  for(let i=0;i<p.length;i+=4){
    const r=p[i],g=p[i+1],b=p[i+2];
    const light=.30*r+.59*g+.11*b;
    const chroma=Math.max(r,g,b)-Math.min(r,g,b);
    let value;
    if(ink[i>>2]&&chroma<38){
      value=35+.84*light;
    }else if(chroma>95&&r>g&&g<120){
      value=110+.38*light;
    }else if(chroma>90&&r>g&&g>=120&&b<85){
      value=201;
    }else if(light<190){
      value=214+.085*light;
    }else{
      value=70+.69*light;
    }
    p[i]=p[i+1]=p[i+2]=value;
  }
  ctx.putImageData(bitmap,0,0);
}

function quietLayer(url,options){
  const Quiet=L.TileLayer.extend({
    createTile(coords,done){
      const canvas=document.createElement('canvas');
      canvas.width=canvas.height=256;
      const ctx=canvas.getContext('2d',{willReadFrequently:true});
      const src=this.getTileUrl(coords);
      function load(process){
        const img=new Image();
        if(process)img.crossOrigin='anonymous';
        img.onload=()=>{
          ctx.drawImage(img,0,0);
          if(process){
            try{simplify(ctx);}catch{canvas.style.filter='grayscale(1)';}
          }else canvas.style.filter='grayscale(1)';
          done(null,canvas);
        };
        img.onerror=()=>process?load(false):done(Error('底图加载失败'),canvas);
        img.src=src;
      }
      load(true);
      return canvas;
    }
  });
  return new Quiet(url,options);
}

export function createMap(host,options){
  const toggle=host.querySelector('.base'),notice=host.querySelector('.tile-status');
  const key='aftertaste-map-v5';
  const styles=['简约','浅灰','标准','原色'];
  function applyStyle(style){
    host.dataset.tone=style;
    toggle.textContent=style+' ⇄';
    toggle.title='切换底图样式';
    toggle.setAttribute('aria-label','切换底图样式，当前'+style);
  }
  const preferred=localStorage.getItem('aftertaste-map-style')||localStorage.getItem('aftertaste-map-tone');
  applyStyle(styles.includes(preferred)?preferred:styles[0]);
  let active,remaining,provider,dead=false;
  function mount(i,attempts){
    if(dead)return;
    const view=active?{centre:active.map.getCenter(),zoom:active.map.getZoom()}:{};
    active?.destroy();
    remaining=attempts;
    provider=i;

    notice.textContent='正在加载底图…';
    active=renderMap(host,{...options,...view},i,ok=>{
      if(dead)return;
      if(ok){
        remaining=layers.length;
        notice.textContent='';
        sessionStorage.setItem(key,String(i));
      }else if(remaining>1){
        mount((i+1)%layers.length,remaining-1);
      }else{
        notice.textContent='底图连接失败 · 点此重试';
      }
    });
  }
  const retry=()=>mount(0,layers.length);
  toggle.onclick=()=>{
    const next=styles[(styles.indexOf(host.dataset.tone)+1)%styles.length];
    const changeDetail=next==='简约'||host.dataset.tone==='简约';
    applyStyle(next);
    localStorage.setItem('aftertaste-map-style',next);
    if(changeDetail)mount(provider,layers.length);
  };
  notice.onclick=retry;
  const saved=Number(sessionStorage.getItem(key));
  mount(layers[saved]?saved:0,layers.length);
  const reconnect=()=>{if(notice.textContent)retry();};
  window.addEventListener('online',reconnect);
  return {get map(){return active.map;},destroy(){
    dead=true;
    window.removeEventListener('online',reconnect);
    active.destroy();
  }};
}

function renderMap(host,{origin,radius,rows=[],pick=false,centre,zoom,onMove,onTap,onSelect},index,report){
  const target=host.querySelector('.tiles');
  const map=L.map(target,{zoomControl:false,attributionControl:true,maxZoom:19,minZoom:3,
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
  else if(origin?.gps)map.setView(origin,15);
  else if(points.length)map.fitBounds(origin?[origin,...points]:points,{padding:[32,32],maxZoom:16});
  else map.setView(origin||guangzhou,origin?15:12);
  const [,url,attribution,reference]=layers[index];
  const limits={maxNativeZoom:reference?16:index===0?18:19,maxZoom:19};
  const simplified=host.dataset.tone==='简约'&&index===0;
  const layer=simplified?quietLayer(url,{attribution,...limits}):L.tileLayer(url,{attribution,...limits});
  host.classList.toggle('quiet-native',simplified);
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
      if(img.tagName==='IMG'&&!img.naturalWidth)continue;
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
  layer.on('loading',watch).on('tileload',()=>schedule(false)).on('load',()=>schedule(true));
  layer.addTo(map);
  if(reference)L.tileLayer(reference,{...limits,zIndex:2}).addTo(map);
  map.on('moveend',()=>{watch();schedule(false);});
  watch();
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
  return {map,destroy(){removed=true;clearTimeout(timer);clearTimeout(check);resize.disconnect();map.remove();}};
}
