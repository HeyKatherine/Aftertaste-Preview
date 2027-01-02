import {dotBridge} from './dot.mjs';
import {discoveryPanel} from './discovery.mjs';
import {due} from '../../js/services/discovery.mjs';
import {distanceLabel,reviewLimit,cityFor,setMissingPoint,addressQuery,locationQuery,openingPlaces,buildingMatch,mapResults,singleStoreMatch} from '../../js/services/locate.mjs';
import {batchLocations} from './batch.mjs';
import {backupPanel,backupHint} from './backup.mjs?v=8';
import {identify,supplement,shareDefaults} from './supplement.mjs?v=7h';
import {separateBranchNotes} from '../../js/data/migration.mjs?v=7b';
import {loadTrial,createTrial,updateTrial,trialPhoto,trialKeys} from '../../js/data/trial.mjs?v=8';
import {upgrade} from './upgrade.mjs?v=7b';
import {createMap,guangzhou} from './map.mjs?v=6b';
import {cityName,blankFilters,findRows,distanceFrom,validLocation,parsePosition,shuffle} from '../../js/services/find.mjs?v=7h';
import { dishArt, mark, navShape, icon } from './art.mjs?v=journal1';
import {collect,branchSearch} from './collect.mjs?v=7h';
import {parseShare,categoryFor,dpURL,dianpingAppURL,rememberCity,cityViewport,cityCorrections,mergeCityCorrections} from '../../js/services/dianping.mjs?v=7f';
import {configure,configured,remembered,mapConfigSummary,updateMapConfig,search,publicPlaces} from '../../js/services/places.mjs';
import {visitDatePicker,displayDay} from './visit-date.mjs';
import { knownDays,journalOrder,changeNoteDate,supplementVisit,ratingName, locationLabel, label, modes, matches, sorts, searchLibrary, recorded, editVisitNote, undoVisit, readPhoto, writePhotos, deletePhotos } from './collection.mjs?v=7i';

const $ = s => document.querySelector(s);
let recordView=null;
const main = $('main'), dialog = $('dialog');
const esc = value => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const storage='aftertaste.rc9b.collection';
const activeKey='aftertaste.rc9b.trial.active';
let trial,unavailable=false,keys=[];
const active=localStorage.getItem(activeKey);
const trialKey=active==='yes'?'current':active;
try{
  keys=await trialKeys();
  if(keys.includes(trialKey))trial=await loadTrial(trialKey);
}catch{unavailable=true;}
if(active&&active!=='no'&&!trial)unavailable=true;
const inTrial=!!trial;
let saved=localStorage.getItem(storage);
function switchLibrary(key){
  try{localStorage.setItem(activeKey,key==='current'?'yes':key||'no')}
  catch{alert('无法切换食单，请检查浏览器存储权限。已写入的副本可在「切换食单」中找到。');return}
  location.reload();
}
async function install(result,photos){
  const key=keys.length?'trial-'+Date.now()+'-'+Utils.uuid():'current';
  await createTrial(result,photos,Constants.CUISINES,key);
  switchLibrary(key);
}
const libraryName=(m,i)=> (m.restoredFrom?(m.restoredKind==='full'?'完整恢复':'轻量恢复'):'副本')+' '+(i+1);
const stamp=date=>new Date(date).toLocaleString('zh-CN',{hour12:false});
async function libraries(){
  sheet('切换食单','<p id="libraryList">正在读取本机副本…</p>');
  const el=$('#libraryList');
  try{
    keys=await trialKeys();
    const row=(name,n,action,current)=>button('<span class="grow">'+esc(name)+'<small>'+esc(n)+'</small></span>'+(current?'使用中':icon('next')),action,'choice light',current?'disabled':'');
    let html=row('本机主收藏','与导入副本分开保存','librarySource',!inTrial);
    for(let i=keys.length-1;i>=0;i--){
      const {model:m}=await loadTrial(keys[i]);
      html+=row(libraryName(m,i)+' · '+stamp(m.createdAt),m.shops.length+' 家餐厅 · '+m.shops.reduce((n,r)=>n+r.addresses.length,0)+' 个地址','librarySource:'+i,keys[i]===trialKey);
    }
    if(el.isConnected)el.outerHTML='<p class="sub">切换会重新加载页面。各库独立保存，不合并、不覆盖。</p><div class="sources">'+html+'</div>';
  }catch{el.textContent='无法读取本机副本，请刷新后重试。'}
}
const model=inTrial?trial.model:JSON.parse(saved||'null')||
  {shops:[],categories:Constants.CUISINES.slice(),rules:{},renames:{},auto:false};
const shops=model.shops=model.shops.map(separateBranchNotes).map(shareDefaults);
if(model.removed)model.removed=model.removed.map(separateBranchNotes).map(shareDefaults);
let collectActions={};

const dotEnabled=true; // Enabled only by the independent RC build.
const dot=dotEnabled?dotBridge({model,key:inTrial?trialKey:'original',sheet,dialog,esc,render,
  async commit(next,uid,entries=[]){
    const ids=entries.map(([id])=>id);
    if(!inTrial&&entries.length)await writePhotos(entries);
    const i=shops.findIndex(r=>r.id===next.id);
    const old=shops[i],receipts=model.dotReceipts;
    if(i<0)shops.unshift(next);else shops[i]=next;
    model.dotReceipts=[uid,...(receipts||[])].slice(0,100);
    if(!await persist(entries)){
      if(i<0)shops.shift();else shops[i]=old;
      model.dotReceipts=receipts;
      if(!inTrial&&ids.length)await deletePhotos(ids);
      return false;
    }
    view=null;render();return true;
  }}):null;

async function persist(added=[],removed=[]){
  const ok=await writeLibrary(added,removed);
  if(ok)dot?.changed();
  return ok;
}
async function writeLibrary(added,removed){
  if(inTrial){
    document.body.inert=true;
    try{
      await updateTrial(model,trial.revision,added,removed,trialKey);
      trial.revision++;
      return true;
    }catch(err){
      alert('此次修改没有保存，页面将重新读取收藏库。'+err.message);
      location.reload();
      return false;
    }finally{document.body.inert=false;}
  }

  if(localStorage.getItem(storage)!==saved){
    alert('其他标签页已经更新了餐厅库。请刷新后重试，本次未写入。');
    location.reload();return false;
  }
  try{const json=JSON.stringify(model);localStorage.setItem(storage,json);saved=json;return true;}
  catch{alert('本机存储空间不足或不可用。此次修改仅在当前页面可见。');return false;}
}
function pending(r){return !r.addresses.length||r.addresses.some(a=>!validLocation(a.location));}

const state = { tab:0, origin:null, radius:0, map:true, find:'全部', library:'全部',
  filters:blankFilters(), query:'', sort:0 };
const titles = ['找店','餐厅','我的'];
const button = (text,action,cls='',attrs='') =>
  `<button type="button" class="${cls}" data-act="${action}" ${attrs}>${text}</button>`;
function chips(list,value,action) {
  return '<div class="chips">'+list.map((n,i)=>button(esc(action==='library'||action==='find'?ratingName(n):n),action+':'+i,n===value?'on':'','aria-pressed="'+(n===value)+'"')).join('')+'</div>';
}
function sheet(title,body,footer='') {
  if(recordView&&dialog.classList.contains('record'))recordView.scroll=dialog.scrollTop;
  dialog.classList.remove('record','editing','albumOnly','collecting','launch','filterPanel','drawing','categoryPanel');
  picker?.destroy();picker=null;
  dialog.oninput=null;collectActions={};
  dialog.innerHTML = `<div class="sheet-head row between"><h2 id="sheet-title">${title}</h2>
    ${button(icon('close'),'close','','aria-label="关闭"')}</div><div class="content">${body}</div>
    ${footer?'<footer>'+footer+'</footer>':''}`;
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop=0;fillPhotos(dialog);
}
let timer;
function toast(message,id) {
  const el=$('#toast');
  clearTimeout(timer);
  el.textContent=message;
  if(id!=null)el.insertAdjacentHTML('beforeend',button('撤销','undo:'+id));
  el.hidden=false;
  timer=setTimeout(()=>el.hidden=true,id==null?2600:7000);
}
const tabScroll=[0,0,0];
function go(n){
  tabScroll[state.tab]=window.scrollY;
  $('#toast').hidden=true;
  state.tab=n;
  dialog.close();
  render();
  if(n===1)clipboardHint();
  window.scrollTo(0,tabScroll[n]||0);
}
const coverId=r=>r.photos?.includes(r.coverId)?r.coverId:r.photos?.[0];
const cover=r=>r.photos?.length?image(coverId(r),'art'):dishArt(Object.keys(model.renames||{}).find(c=>model.renames[c]===r.cuisine)||r.cuisine);
const discoveryDue=()=>configured()&&due(shops,model.discovery);
const profile=()=>button(icon('me'),'tab:2',discoveryDue()?'profile checkDue':'profile','aria-label="我的"');
function brand(){return '<header class="brand"><b>回味 <em>Aftertaste</em></b>'+profile()+'</header>'}
function card(r,find=false,reason='',row,index) {
  const addresses=row?.branches,first=row?.first.address;
  const subtitle = [r.cuisine,find?cost({pricePerPerson:row.first.price}):cost(r),find?(first.name||first.street):r.addresses.length?r.addresses.length+' 个地址':'未标记地图位置'];
  const hint = find ? [fmt(row.first.meters),addresses.length>1?addresses.length+' 个符合条件的地址':first.district||r.notes].filter(Boolean).join(' · ') :
    reason || (state.sort===0 && r.dishes?.length?'推荐 · '+r.dishes.join('、'):'') ||
    visitInfo(r)||r.notes||r.subcategory||'想去';

  return button(cover(r)+`<span class="grow">
    <span class="row between"><strong class="cut">${esc(r.name)}</strong>${mark(label(r))}</span>
    <small class="cut">${esc(subtitle.filter(Boolean).join(' · '))}</small>
    <small class="cut ${find?'accent':''}">${esc(hint)}</small></span>`,'detail:'+r.id+(find?':'+row.first.index:index>=0?':'+index:''),'card');
}
const radii=[500,1000,3000,5000,0];
const themeNames=['跟随系统','浅色','深色'];
const themes=['','light','dark'];
const prefKey='aftertaste.rc9b.preferences';
let preferencesData={};
try{preferencesData=JSON.parse(localStorage.getItem(prefKey))||{}}catch{}
let defaultRadius=radii.includes(preferencesData.radius)?preferencesData.radius:1000;
const systemDark=matchMedia('(prefers-color-scheme: dark)');
function syncChrome(){
  const dark=document.documentElement.classList.contains('darkUI');
  document.querySelector('meta[name="theme-color"]').content=document.querySelector('main.discover,main.library')
    ?(dark?'#4c4023':'#ffe27c'):(dark?'#201b19':'#fff9f1');
}
function syncAppearance(){
  document.documentElement.dataset.theme=theme;
  document.documentElement.classList.toggle('darkUI',theme==='dark'||(!theme&&systemDark.matches));
  syncChrome();
}
systemDark.addEventListener('change',syncAppearance);
let theme=themes.includes(preferencesData.theme)?preferencesData.theme:'';
syncAppearance();
function savePreference(radius,appearance){
  try{localStorage.setItem(prefKey,JSON.stringify({radius,theme:appearance}))}
  catch{return toast('浏览器无法保存设置，请检查储存权限')}
  const changeRange=radius!==defaultRadius;
  defaultRadius=radius;theme=appearance;syncAppearance();
  if(state.origin&&changeRange){state.radius=radius;view=null;drawer.selected=null;}
  save();toast('偏好已保存在本机');
}
const fmt=n=>n==null?'':n>=1000?+(n/1000).toFixed(1)+' km':Math.round(n)+' m';
const rangeText=n=>n?fmt(n):'不限距离';
const distance=a=>distanceFrom(state.origin,a.location);
const cost=r=>r.pricePerPerson?'¥'+r.pricePerPerson+'/人':'';
function nearby(r){
  return r.addresses.filter(a=>distance(a)!=null).sort((a,b)=>distance(a)-distance(b));
}
const pool=()=>findRows(shops,state);
const reference=()=>state.origin?.name||'在哪吃？';
let liveMap,picker,view,moveTo,options=[],draftFilters;
function tiles(){
  return '<div class="tiles"></div><button type="button" class="tile-status" aria-live="polite"></button>';
}
function mapPanel(){
  return '<div class="map" id="geo">'+tiles()+
    (!state.radius&&pool().length?button('看全部','overview','mapOverview'):'')+
    (state.origin?button(icon('compass',18),'locateNow','mapLocate','aria-label="重新定位到我"'):'')+
    '<div id="move" hidden>'+button((state.origin?state.radius:defaultRadius)?'在这里找 · '+rangeText(state.origin?state.radius:defaultRadius):'按这里的距离排序','useCentre','solid pill')+'</div></div>';
}
const drawer={stop:1,selected:null,expanded:false,scroll:0};
function selectedBranch(rows){
  const s=drawer.selected;
  if(!s)return;
  const row=rows.find(x=>x.shop.id===s.id);
  const branch=row?.branches.find(b=>b.address.id===s.key);
  if(branch)return {shop:row.shop,...branch};
}
function mountMap(){
  const geo=$('#geo');
  liveMap=createMap(geo,{
    origin:state.origin,myPosition,radius:state.radius,rows:pool(),centre:view?.centre,zoom:view?.zoom,
    marker(group){
      const {shop}=group[0];
      return cover(shop)+(group.length>1?'<i>'+group.length+'</i>':shop.myRating==='必回访'?'<i>♥</i>':'');
    },
    markerReady(el,group){
      el.classList.toggle('chosen',group.some(b=>b.shop.id===drawer.selected?.id&&b.address.id===drawer.selected.key));
      fillPhotos(el);
    },
    onSelect(group){
      if(group.length===1)return selectSpot(group[0].shop,group[0].index);
      sheet('这里有 '+group.length+' 个门店',group.map(b=>button(esc([b.shop.name,b.address.name||b.address.street].filter(Boolean).join(' · ')),'spot:'+b.shop.id+':'+b.index,'light choice')).join(''));
    },
    onMove(p,zoom){view={centre:p,zoom}},
    onBrowse(){
      $('#move').hidden=false;
      geo.classList.add('cross');
    },
    onTap(point,map){
      if(drawer.selected)return showNearby();
      map.panTo(point);$('#move').hidden=false;geo.classList.add('cross');
    }
  });
}
function currentView(){
  return liveMap?{centre:liveMap.map.getCenter(),zoom:liveMap.map.getZoom()}:null;
}
function selectSpot(r,k){
  dialog.close();
  const a=r.addresses[k];
  if(!a?.location)return;
  drawer.selected={id:r.id,key:a.id};
  refreshDrawer();

}
function showNearby(){
  drawer.selected=null;drawer.expanded=false;refreshDrawer();
}
function singlePlace({shop:r,address:a,index:k,meters,price},count){
  const distanceText=fmt(meters);
  const summary=[cost({pricePerPerson:price}),r.notes||r.dishes?.join('、')].filter(Boolean).join(' · ');
  const name='<div class="entryName"><strong class="cut">'+esc(r.name)+'</strong><small>'+esc(r.cuisine||'')+'</small></div>';
  const photos=(r.photos||[]).map((id,i)=>button(image(id),'photo:'+r.id+':'+i,'','aria-label="查看照片 '+(i+1)+'"')).join('');
  const info=drawer.expanded?`<div class="placeBody">
    ${photos?'<div class="stripPhotos">'+photos+'</div>':''}
    <div class="row"><div class="grow">${name}<small>${esc([cost({pricePerPerson:price}),ratingText(r)].filter(Boolean).join(' · '))}</small></div>${mark(label(r))}</div>
    ${r.notes?'<p>'+esc(r.notes)+'</p>':''}
    <div class="wrap">${(r.dishes||[]).map(t=>'<span class="badge">'+esc(t)+'</span>').join('')}</div>
    <div class="where"><b>${esc(a.name||'门店地址')}</b><small>${esc([a.city,a.district,a.street].filter(Boolean).join(' · ')||'已标记位置')}</small></div></div>`:
    button(cover(r)+'<span class="grow">'+name+'<span class="cut excerpt">'+esc(summary)+'</span></span>'+mark(label(r)),'expandSpot','entry peek');
  const dp=dpURL(a.url);
  return `<div class="row between spotHead">${button('‹ '+(state.origin&&state.radius?'附近':'共')+' '+count+' 家','nearby')}${button('餐厅档案 ↗','detail:'+r.id+':'+k)}</div>
    ${info}<div class="row spotFoot"><b class="grow">${distanceText}</b>
    ${drawer.expanded?(dp?appLink('查看点评','accent',dp,dianpingAppURL(dp)):button('收起 ↓','expandSpot')):button('展开 ↑','expandSpot')}
    ${button('去这里 ↗','route:'+r.id+':'+k,'solid pill')}</div>`;
}
function refreshDrawer(){
  const panel=$('#nearby');
  if(!panel)return;
  const rows=pool(),selected=selectedBranch(rows);
  if(!selected){drawer.selected=null;drawer.expanded=false}
  const missing=shops.filter(pending).length;
  const cityConflict=!rows.length&&state.filters.cities.length&&findRows(shops,{
    ...state,filters:{...state.filters,cities:[]}
  }).length;
  panel.dataset.mode=selected?(drawer.expanded?'expanded':'preview'):['low','half','full'][drawer.stop];
  const grip=button('<span></span>','snap','grip','aria-label="轻点或上下拖动调整高度"');
  panel.innerHTML=grip+(selected?singlePlace(selected,rows.length):`
    <div class="row between nearbyHead"><h2>${state.origin&&state.radius?'附近':'共'} ${rows.length} 家</h2>
    ${button(icon('die',17)+'帮我选','draw','pickFrom pill',rows.length?'':'disabled')}</div>
    ${chips(modes.slice(0,4),state.find,'find')}
    <div class="scrollList">${rows.map((row,i)=>libraryCard(row.shop,'',i,'spot:'+row.shop.id+':'+row.first.index,row.first.address)).join('')||
     (!shops.length?button('＋ 收藏第一家餐厅','add','light full'):cityConflict?button('城市筛选隐藏了 '+cityConflict+' 家 · 清除城市限制','clearCity','light full'):button('暂无匹配，重置条件及范围','clear','light full'))}
    ${missing?button(missing+' 家有门店未在地图标记 '+icon('next',14),'pending','sub full'):''}</div>`);
  const list=panel.querySelector('.scrollList');
  if(list){
    list.scrollTop=drawer.scroll;
    list.onscroll=()=>{if(list.isConnected&&list.clientHeight)drawer.scroll=list.scrollTop};
  }
  fillPhotos(panel);
  liveMap?.highlight();
  if(selected&&liveMap){
    const map=liveMap.map;
    map.invalidateSize({animate:false});
    map.panInside(selected.address.location,{padding:[38,38],animate:false});
  }
  const handle=panel.querySelector('.grip');
  handle.onpointerdown=e=>{
    if(e.button!==0||!e.isPrimary)return;
    panel.getAnimations().forEach(a=>a.cancel());
    const height=panel.offsetHeight;
    const max=panel.getBoundingClientRect().bottom-main.querySelector('.mapTools').getBoundingClientRect().bottom;
    let frame=0,dy=0,dragged=false;
    handle.setPointerCapture(e.pointerId);
    handle.onpointermove=m=>{
      dy=e.clientY-m.clientY;
      if(!dragged&&Math.abs(dy)<6)return;
      dragged=true;
      if(!frame)frame=requestAnimationFrame(()=>{
        frame=0;
        panel.classList.add('dragging');
        panel.style.height=Math.max(77,Math.min(max,height+dy))+'px';
      });
    };
    handle.onlostpointercapture=handle.onpointercancel=handle.onpointerup=m=>{
      handle.onpointermove=handle.onlostpointercapture=handle.onpointercancel=handle.onpointerup=null;
      cancelAnimationFrame(frame);
      if(!dragged)return;
      // A touch release can also generate a click on the captured button.
      const block=ev=>{if(ev.detail)ev.stopPropagation()};
      handle.addEventListener('click',block,{once:true});
      setTimeout(()=>handle.removeEventListener('click',block),350);
      const top=panel.getBoundingClientRect().top;
      panel.classList.remove('dragging');
      panel.style.height='';
      if(m.type==='pointerup'&&Math.abs(dy)>=10){
        if(selected){
          if(drawer.expanded!==(dy>0)){drawer.expanded=dy>0;refreshDrawer()}
        }else{
          drawer.stop=Math.max(0,Math.min(2,drawer.stop+Math.sign(dy)*(Math.abs(dy)>max*.55?2:1)));
          panel.dataset.mode=['low','half','full'][drawer.stop];
        }
      }
      if(panel.dataset.mode!=='full')liveMap?.map.invalidateSize({animate:false});
      const offset=top-panel.getBoundingClientRect().top;
      if(offset&&!matchMedia('(prefers-reduced-motion: reduce)').matches)
        panel.animate([{transform:'translateY('+offset+'px)'},{transform:'none'}],{duration:180,easing:'ease-out'});
    };
  };
}
function find(){
  const f=state.filters;
  const n=filterKeys.reduce((sum,k)=>sum+f[k].length,0)+Number(!!(f.min||f.max));
  return brand()+`<h1>今天吃什么？</h1>
    <div class="mapTools row">
     ${button(icon('pin',16)+'<span>'+esc(reference())+'</span>','place','ref pill')}
     ${state.origin?button(rangeText(state.radius),'range','pill'):button(icon('compass',16)+'我的位置','locateNow','pill')}
     ${button('筛选'+(n?' · '+n:'')+icon('down',14),'filters','pill')}
    </div>${mapPanel()}<section id="nearby"></section>`;
}
const placesKey=key=>storage+'.places.'+key;
const recentKey=placesKey(inTrial?trialKey:'main');
let recent=[],myPosition=null,placeRun=0,allPlaces=false;
try{recent=JSON.parse(localStorage.getItem(recentKey)||'[]').filter(p=>validLocation(p)&&typeof p.name==='string').slice(0,3)}catch{}
function rememberPlace(p){
  recent=p?[p,...recent.filter(old=>distanceFrom(old,p)>15)].slice(0,3):[];
  try{localStorage.setItem(recentKey,JSON.stringify(recent))}catch{toast('最近地点仅本次可用')}
}
function setOrigin(p,name,gps=false,remember=false){
  if(!validLocation(p))return toast('坐标无效');
  $('#toast').hidden=true;
  drawer.selected=null;drawer.expanded=false;drawer.scroll=0;drawer.stop=1;
  if(!state.origin)state.radius=defaultRadius;
  state.origin={lat:p.lat,lng:p.lng,name,gps};
  if(gps)myPosition={lat:p.lat,lng:p.lng};
  else if(remember)rememberPlace({lat:p.lat,lng:p.lng,name,street:p.street||''});
  view=null;save();
}
function position(){
  allPlaces=false;
  const allow=window.isSecureContext&&navigator.geolocation;
  const city=cityName(localStorage.getItem('aftertaste.rc9b.city')??commonCity()??'广州');
  sheet('在哪儿找店？',`<div class="positionPanel">
    <div class="placeSearch">${icon('search',18)}
      <input type="search" id="keyword" aria-label="地点" placeholder="搜商圈、地标或店名" enterkeyhint="search" autocomplete="off">
      ${button('在线搜','searchPlace','solid pill')}
    </div>
    <div id="onlineTools" hidden>
      <div class="row"><label for="placeCity">优先城市</label><input id="placeCity" placeholder="不限城市" value="${esc(city)}"></div>
      <small>食单跨城查找，优先显示同城结果。在线搜会把城市和关键词发送给${configured()?'高德':'Photon · © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>'}。</small>
    </div>
    <div id="placeStatus" role="status" class="sub"></div>
    <div id="pois"></div>
    <div id="placeHome">
    <div class="row shortcuts">
      ${allow?button(icon('compass')+'我的位置','gps','solid grow'):''}
      ${button(icon('map')+'地图选点','pick','light grow')}
    </div>
    <p id="geoError" class="accent" role="status">${allow?'':'当前环境不支持自动定位，可以搜索或手动选点。'}</p>
    ${state.origin?'<div class="row activeCentre"><span class="grow"><small>找店中心 · '+rangeText(state.radius)+'</small><b>'+esc(reference())+'</b></span>'+button('清除','unset','accent')+'</div>':''}
    ${recent.length?'<div class="row between"><h3>最近使用</h3>'+button('清空','clearRecent','sub')+'</div>'+recent.map((p,i)=>placeRow(p,'recent:'+i,'clock')).join(''):''}
    ${button(icon('book')+'<span class="grow">从食单选择地点</span>'+icon('next',15),'fromBook','full bookPlaces')}
    <details id="manualPosition">
      <summary>更多方式 · 输入坐标</summary>
      <p class="sub">支持 iPhone 指南针的度分秒，或 GPS 纬度、经度。仅本次使用。</p>
      <input id="positionInput" placeholder="23.126, 113.320" aria-label="纬度、经度" autocomplete="off">
      ${button('使用此位置','coordinates','light full')}
      <small id="coordError" role="alert"></small>
    </details></div></div>`);
  $('#positionInput').onkeydown=e=>{if(e.key==='Enter')coordinates();};
  $('#keyword').onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();searchPlace()}};
  $('#keyword').oninput=()=>{allPlaces=false;refreshPlaces()};
  $('#placeCity').oninput=refreshPlaces;
  refreshPlaces();
}
function placeRow(p,action,symbol='pin'){
  return button(icon(symbol,17)+'<span class="grow">'+esc(p.name)+(p.street?'<small>'+esc(p.street)+'</small>':'')+'</span>'+icon('next',14),action,'placeRow full');
}
function commonCity(){
  const counts=new Map();
  for(const r of shops)for(const a of r.addresses){
    const city=cityName(a.city);
    if(city&&validLocation(a.location))counts.set(city,(counts.get(city)||0)+1);
  }
  return [...counts].sort((a,b)=>b[1]-a[1])[0]?.[0];
}
function localPlace(r,a){
  const {title,address}=locationLabel(a);
  const norm=s=>s.normalize('NFKC').toLowerCase().replace(/\s/g,'');
  const name=!a.name?r.name:norm(title).includes(norm(r.name))?title:r.name+' · '+title;
  return {...a.location,name,street:address,city:cityName(a.city)};
}
function localPlaces(q,city){
  const norm=s=>s.normalize('NFKC').toLowerCase().replace(/\s/g,'');
  const term=norm(q);
  return shops.flatMap(r=>r.addresses.filter(a=>validLocation(a.location)&&
    norm([r.name,a.name,a.street,a.district,a.city,cityName(a.city)].join(' ')).includes(term)).map(a=>localPlace(r,a)))
    .sort((a,b)=>city?Number(b.city===city)-Number(a.city===city):0);
}
function showPlaces(local,online=[]){
  options=[...online,...local];
  const section=(title,list,offset)=>list.length?'<h3>'+title+' · '+list.length+'</h3>'+list.map((p,i)=>placeRow(p,'result:'+(i+offset))).join(''):'';
  $('#pois').innerHTML=(allPlaces?button('‹ 返回最近地点','place','sub'):'')+
    section('在线地点',online,0)+section('我的食单',local,online.length);
}
function refreshPlaces(){
  const q=$('#keyword').value.trim(),city=cityName($('#placeCity').value.trim());
  const local=q||allPlaces?localPlaces(q,city):[];
  $('#placeHome').hidden=!!q||allPlaces;
  const gpsButton=dialog.querySelector('[data-act=gps]');
  if((q||allPlaces)&&gpsButton?.disabled){
    gpsButton.disabled=false;gpsButton.textContent='我的位置';$('#geoError').textContent='';
  }
  $('#onlineTools').hidden=!q;
  showPlaces(local);
  const status=$('#placeStatus'),btn=dialog.querySelector('[data-act=searchPlace]');
  btn.disabled=!q;
  status.textContent=local.length?'':q?'食单里没有匹配地点，可试试在线搜。':allPlaces?'食单中还没有标好位置的门店。':'';
  return {q,city,local,status,btn,run:++placeRun};
}
async function onlinePlaces(q,city){
  if(!configured())return (await publicPlaces(q,city)).filter(validLocation);
  return mapResults(await search(q,city));
}
async function searchPlace(){
  if(dialog.querySelector('[data-act=searchPlace]').disabled)return;
  const {q,city,local,status,btn,run}=refreshPlaces();
  $('#keyword').blur();
  const current=()=>status.isConnected&&dialog.open&&placeRun===run;
  btn.disabled=true;
  status.textContent='正在查找地点…';
  try{localStorage.setItem('aftertaste.rc9b.city',city)}catch{}
  try{
    const online=await onlinePlaces(q,city);
    if(!current())return;
    showPlaces(local,online);
    status.textContent=online.length?'':'没有找到在线地点，可换个地标名或地图选点。';
  }catch{
    if(current())status.textContent='在线搜索暂不可用，仍可选择收藏地址或地图选点。';
  }finally{if(current())btn.disabled=false;}
}
function coordinates(){
  const point=parsePosition($('#positionInput').value);
  if(point)return setOrigin(point,'输入的位置');
  $('#coordError').textContent='请先填纬度，再填经度，例如 23.126, 113.320 或 23°7′34″N 113°19′12″E。';
}
function gps(direct=false){
  if(direct&&(!window.isSecureContext||!navigator.geolocation))return position();
  const shortcut=direct?document.querySelector('[data-act=locateNow]'):null;
  const error=$('#geoError'),btn=shortcut||dialog.querySelector('[data-act=gps]');
  if(!btn)return;
  btn.disabled=true;
  const progress=text=>{if(direct)toast(text);else error.textContent=text};
  const request=++placeRun;
  const current=()=>request===placeRun&&btn.isConnected&&(direct?!dialog.open:dialog.open);
  if(direct){
    progress('正在获取位置…');
    // Ignore late fixes once the user chooses another action.
    document.addEventListener('click',()=>{
      if(btn.isConnected&&btn.disabled){btn.disabled=false;placeRun++;$('#toast').hidden=true}
    },{once:true,capture:true});
  }else btn.textContent='正在获取位置…';
  function failed(e){
    if(!current())return;
    btn.disabled=false;
    if(direct){$('#toast').hidden=true;position()}
    dialog.querySelector('[data-act=gps]').textContent='重试定位';
    $('#geoError').textContent=e.code===1?'未获定位权限，请在手机定位服务及浏览器的网站设置中允许使用位置。':
      e.code===3?'定位超时，请重试或使用地图选点。':'暂时无法取得坐标，请检查定位服务或使用地图选点。';
  }
  function locate(precise){
    let settled=false;
    const deadline=setTimeout(()=>finish(null,{code:3}),precise?12000:8000);
    function finish(coords,e){
      if(settled)return;
      settled=true;
      clearTimeout(deadline);
      if(!current())return;
      if(e){
        if(!precise||e.code===1)return failed(e);
        progress('精确定位暂不可用，正在尝试普通定位…');
        return locate(false);
      }
      const point={lat:coords.latitude,lng:coords.longitude};
      if(!validLocation(point))return failed({});
      setOrigin(point,'我的位置',true);
      window.scrollTo(0,0);
      const accuracy=Number.isFinite(coords.accuracy)?' · 精度约 '+fmt(coords.accuracy):'';
      toast((state.radius&&coords.accuracy>state.radius?'定位误差大于范围，建议地图选点':'已定位到蓝点')+accuracy);
    }
    try{
      navigator.geolocation.getCurrentPosition(
        pos=>finish(pos.coords),err=>finish(null,err),
        {enableHighAccuracy:precise,timeout:precise?9000:6000,maximumAge:precise?0:30000});
    }catch(err){finish(null,err);}
  }
  locate(true);
}
// Viewport hints only. A city or district centre is never a saved shop pin.
function shopView(address){
  const city=address&&cityFor(address);
  if(city==='佛山'&&/^大良/.test(address.district||''))return {centre:[22.81,113.29],zoom:13};
  const viewport=cityViewport(address?.url,city);
  if(viewport&&address?.url)return {centre:viewport,zoom:11};
  const local=city&&shops.flatMap(r=>r.addresses).find(a=>cityName(a.city)===city&&validLocation(a.location));
  if(local)return {centre:local.location,zoom:11};
  const centres={广州:guangzhou,深圳:[22.54,114.06],佛山:[23.02,113.12],东莞:[23.02,113.75],
    珠海:[22.27,113.57],香港:[22.32,114.17],澳门:[22.19,113.54],上海:[31.23,121.47],
    北京:[39.91,116.4],杭州:[30.25,120.16],成都:[30.66,104.07]};
  if(Object.hasOwn(centres,city))return {centre:centres[city],zoom:11};
  return viewport?{centre:viewport,zoom:11}:{centre:[34,106],zoom:4};
}
function pick(r,k){
  const address=r?.addresses[k];
  const located=validLocation(address?.location);
  const query=locationQuery(r?.name,address);
  const city=address?cityFor(address):commonCity();
  const cityInput=city?'':'<input id="pinCity" placeholder="城市" aria-label="搜索城市" style="max-width:25%">';
  moveTo={r,k,points:[],run:0};
  sheet(r?'标记门店位置':'选择找店中心',`
    <p>${r?esc([r.name,address?.name,address?.street].filter(Boolean).join(' · ')):'拖动地图或点击地点，将十字对准目的地。'}</p>
    ${r?'<div class="search">'+cityInput+'<input id="pinQuery" aria-label="搜索门店或地址">'+button('在线搜','searchPin','solid pill')+'</div><div id="pinResults" role="status"></div><small>搜索来源 · '+(configured()?'高德':'Photon')+'。选择结果或拖动地图，确认后只保存位置。</small>':''}
    <div class="map cross" id="pickMap">${tiles()}</div>
    <p class="sub" id="coords"></p>`,button(r?'保存地图位置':'以这里为中心','picked','solid',r&&!located?'disabled':''));
  if(r){
    const input=$('#pinQuery');
    input.value=query;
    input.oninput=()=>{
      if(moveTo.review){
        moveTo.review=false;moveTo.moved=false;
        dialog.querySelector('[data-act=picked]').disabled=true;
      }
      moveTo.run++;
      moveTo.points=[];
      $('#pinResults').replaceChildren();
      dialog.querySelector('[data-act=searchPin]').disabled=false;
    };
    if($('#pinCity'))$('#pinCity').oninput=input.oninput;
    input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();searchPin();}};
  }
  const centre=(located&&address.location)||state.origin||view?.centre||liveMap?.map.getCenter()||shops.flatMap(s=>s.addresses).find(a=>a.location)?.location||guangzhou;
  const onMove=p=>$('#coords').textContent='中心点 · '+p.lat.toFixed(5)+', '+p.lng.toFixed(5);
  const enableSave=()=>{
    if(moveTo.automatic)$('#pinResults').replaceChildren();
    moveTo.review=false;moveTo.automatic=false;moveTo.moved=true;moveTo.door=false;dialog.querySelector('[data-act=picked]').disabled=false;};
  const initial=r&&!located?shopView(address||{city}):{centre,zoom:located?17:13};
  picker=createMap($('#pickMap'),{...initial,myPosition,pick:true,onMove,onBrowse:enableSave,
    onTap:(p,m)=>{m.panTo(p,{animate:false});enableSave();}});
  onMove(picker.map.getCenter());
  if(r&&query)searchPin(true);
}
async function searchPin(onOpen=false){
  const input=$('#pinQuery'),results=$('#pinResults'),btn=dialog.querySelector('[data-act=searchPin]');
  const q=input.value.trim(),{r,k}=moveTo;
  if(btn.disabled)return;
  if(!q){results.textContent='请输入门店名或地址';return;}
  input.blur();
  btn.disabled=true;
  results.textContent='正在搜索…';
  const run=++moveTo.run;
  const current=()=>dialog.open&&results.isConnected&&moveTo.run===run&&input.value.trim()===q;
  try{
    const a=r.addresses[k];
    const city=cityName($('#pinCity')?.value.trim()||(a?cityFor(a):commonCity()));
    if(!city){results.textContent='请先填写门店所在城市';return;}
    const auto=configured()&&a&&!validLocation(a.location)&&q===addressQuery(a.street)&&cityFor(a);
    const byName=onOpen===true&&configured()&&a&&!validLocation(a.location)&&q===r.name;
    const data=byName?await openingPlaces(q,a,city):auto?await search(q,city):null;
    const rows=data?mapResults(data):await onlinePlaces(q,city);
    if(!current())return;
    moveTo.points=rows.filter(p=>!p.city||cityName(p.city)===city).slice(0,4);
    const matched=!moveTo.moved&&singleStoreMatch(r.name,a,rows);
    if(matched){
      moveTo.points=[matched];
      pinResult(0,true);
      return;
    }
    const sameName=byName?rows.filter(p=>p.name===r.name&&cityName(p.city)===city):[];
    const suggested=sameName.length===1&&locationHints.get(a)?.options.find(b=>b.amapId&&b.amapId===sameName[0].amapId);
    if(suggested?.metres>reviewLimit&&!moveTo.moved){
      results.innerHTML='<small>'+esc(distanceLabel(suggested))+'，请核对后选择。</small>'+moveTo.points.map((p,i)=>button(esc([p.name,p.street].filter(Boolean).join(' · ')),'pinResult:'+i,'choice light')).join('');
      return;
    }
    if(!moveTo.moved&&sameName.length===1&&moveTo.points.includes(sameName[0])&&!data.more){
      pinResult(moveTo.points.indexOf(sameName[0]));moveTo.review=true;
      results.textContent=['请核对同名门店',sameName[0].name,sameName[0].street,distanceLabel(suggested)].filter(Boolean).join(' · ');
      return;
    }
    const hit=data&&!moveTo.moved&&!sameName.length&&buildingMatch(a,data.rows);
    if(hit){
      picker.map.setView(hit.location,17,{animate:false});
      moveTo.door=true;
      results.textContent='已选中 '+hit.name+' · 楼栋位置';
      dialog.querySelector('[data-act=picked]').disabled=false;
      return;
    }
    if(!moveTo.moved&&!validLocation(a?.location)&&moveTo.points[0])picker.map.setView(moveTo.points[0],15,{animate:false});
    results.innerHTML=moveTo.points.map((p,i)=>button(esc([p.name,p.street].filter(Boolean).join(' · ')),'pinResult:'+i,'choice light')).join('')||'没搜到，可改搜商场名或直接在地图上标记。';
  }catch{
    if(current())results.textContent='在线搜索暂不可用，可直接在地图上标记。';
  }finally{if(current())btn.disabled=false;}
}
function pinResult(i,automatic=false){
  moveTo.review=false;moveTo.automatic=automatic;
  moveTo.moved=true;
  moveTo.door=false;
  const point=moveTo.points[i];
  picker.map.setView(point,17,{animate:false});
  $('#pinResults').textContent=(automatic?'已自动选中 · ':'请核对位置 · ')+point.name;
  dialog.querySelector('[data-act=picked]').disabled=false;
}
async function picked(){
  const {r,k}=moveTo;
  const {lat,lng}=picker.map.getCenter().wrap();
  if(!r)return setOrigin({lat,lng},'地图选点');
  const next=structuredClone(r);
  if(k==null)next.addresses.push({name:r.name,id:Utils.uuid(),location:{lat,lng}});
  else Object.assign(next.addresses[k],{location:{lat,lng},amapId:null,locationSource:moveTo.door?'door':'manual'});
  const entered=cityName($('#pinCity')?.value.trim());
  if(entered)next.addresses[k??next.addresses.length-1].city=entered;
  view=null;
  if(await replaceShop(next)){
    if(entered)rememberCity(next.addresses[k]?.url,entered);
    detail(next,k);
  }
}
const filterKeys=['categories','subcategories','ratings','cities','scenes'];
let draftRadius,draftMode,adjusting=false,libraryDeck=false,libraryFilters;
function openFilters(fromDeck){
  adjusting=fromDeck;
  const lib=fromDeck&&libraryDeck;
  draftFilters=structuredClone(lib?libraryFilters:state.filters);
  draftMode=lib?state.library:state.find;
  if(draftMode==='必回访'){draftMode='全部';draftFilters.ratings=['必回访'];}
  draftRadius=lib?0:state.radius;
  filters();
}
function libraryRows(mode,f){
  const {hits}=searchLibrary(shops,{...state,library:mode},model.renames);
  return findRows(hits,{origin:state.origin,radius:0,find:mode,filters:f,includeUnlocated:true});
}
function filters(keep=false){
  const f=draftFilters,lib=adjusting&&libraryDeck;
  const unique=a=>[...new Set(a.filter(Boolean))];
  const subs=unique(shops.filter(r=>!f.categories.length||f.categories.includes(r.cuisine))
    .map(r=>r.subcategory));
  f.subcategories=f.subcategories.filter(v=>subs.includes(v));
  const groups=[['分类',model.categories],['细分类',subs],['我的评价',Constants.RATINGS.slice(0,3)],
    ['城市',unique(shops.flatMap(r=>r.addresses.map(a=>cityName(a.city))))],['用餐场景',unique([...Constants.SCENES,...shops.flatMap(r=>r.scene||[])])]];
  const y=keep?dialog.querySelector('.content').scrollTop:0;
  sheet('筛选餐厅',`
    ${lib?'<p class="sub">食单'+(state.query.trim()?' · 搜索「'+esc(state.query)+'」':'')+' · 包含未定位餐厅</p>':state.origin?'<h3>距离 · '+esc(reference())+'</h3>'+chips(radii.map(rangeText),rangeText(draftRadius),'filterRange'):'<p class="sub">尚未选择位置，包含所有已定位门店。</p>'}
    <h3>去过吗？</h3>${chips(modes.slice(0,3),draftMode,'filterMode')}
    <h3>人均预算</h3><div class="row">${['min','max'].map((k,i)=>'<input aria-label="'+['最低人均','最高人均'][i]+'" type="number" inputmode="decimal" min="0" step="any" placeholder="'+['最低 ¥','最高 ¥'][i]+'" id="'+k+'" value="'+esc(f[k])+'">').join(' 至 ')}</div>
    <small>设置预算后，未知价格的门店不参与。</small>
    ${groups.map(([title,values],g)=>values.length?'<h3>'+title+'</h3><div class="chips">'+values.map((v,i)=>{
      const active=f[filterKeys[g]].includes(v);
      return button(esc(g===2?ratingName(v):v),'toggle:'+g+':'+i,active?'on':'','aria-pressed="'+active+'"');
    }).join('')+'</div>':'').join('')}
    <small>同组满足一项即可，不同组需同时满足。踩雷餐厅不参与。</small>`,
    button('重置','resetFilters','light')+button('查看','apply','solid'));
  dialog.classList.add('filterPanel');
  if(adjusting){
    const close=dialog.querySelector('.sheet-head button');
    close.dataset.act='returnTicket';
    close.textContent='返回抽卡';
    close.setAttribute('aria-label','返回抽卡');
  }
  dialog.querySelector('.content').scrollTop=y;
  options=groups.map(g=>g[1]);
  function refresh(){
    f.min=$('#min').value;f.max=$('#max').value;
    const invalid=!$('#min').validity.valid||!$('#max').validity.valid||f.max!==''&&+f.min>+f.max;
    const submit=$('[data-act="apply"]');
    const count=lib?libraryRows(draftMode,f).length:findRows(shops,{...state,find:draftMode,radius:draftRadius,filters:f}).length;
    submit.disabled=invalid||(adjusting&&!count);
    submit.textContent=invalid?'请核对人均范围':adjusting?(count?'从 '+count+' 家中抽取':'没有符合条件的餐厅'):'查看 '+count+' 家';
  }
  dialog.oninput=refresh;refresh();
}
function toggle(g,i){
  const values=draftFilters[filterKeys[g]],v=options[g][i];
  if(values.includes(v))values.splice(values.indexOf(v),1);else values.push(v);
  if(filterKeys[g]==='ratings'&&values.length){
    if(draftMode==='想去'||draftMode==='必回访'&&!values.includes('必回访'))draftMode='全部';
  }
  filters(true);
}

let deck=[],pos=0,source='';
function draw(){
  libraryDeck=false;
  const where=[state.origin?reference()+' · '+rangeText(state.radius):'已定位的餐厅',state.find==='全部'?'':ratingName(state.find)].filter(Boolean).join(' · ');
  startDeck(pool(),where);
}
function drawLibrary(){
  libraryDeck=true;
  libraryFilters=blankFilters();
  drawLibraryRound();
}
function drawLibraryRound(){
  startDeck(libraryRows(state.library,libraryFilters),state.query.trim()?'食单 · 搜索结果':'食单 · '+ratingName(state.library));
}
function applyFilters(){
  if(draftMode==='全部'&&draftFilters.ratings.length===1&&draftFilters.ratings[0]==='必回访'){
    draftMode='必回访';draftFilters.ratings=[];
  }
  if(adjusting&&libraryDeck){
    state.library=draftMode;
    libraryFilters=draftFilters;
    render();
    drawLibraryRound();
    return;
  }
  state.find=draftMode;state.radius=draftRadius;state.filters=draftFilters;view=state.origin&&!draftRadius?currentView():null;
  if(adjusting){render();draw()}else save();
}
function startDeck(rows,title){
  if(!rows.length)return toast('没有可选的店，请改改条件');
  source=title;
  deck=shuffle(rows);
  pos=0;showCard();
}
function reshuffle(){
  const last=deck[pos];
  deck=shuffle(deck);
  if(deck.length>1&&last===deck[0])[deck[0],deck[1]]=[deck[1],deck[0]];
  pos=0;showCard();
}
function stepCard(delta){
  if(!deck[pos+delta])return;
  pos+=delta;showCard();
}
function showCard(){
  const {shop:r,first:b}=deck[pos];
  const meta=[r.cuisine,b?.address.name||b?.address.street].filter(Boolean).join(' · ');
  const facts=[fmt(b?.meters),cost({pricePerPerson:b?.price??r.pricePerPerson})].filter(Boolean).join(' · ');
  const photo=!!r.photos?.length;
  const multi=deck.length>1;
  const last=pos===deck.length-1;
  const branch=r.id+(b?':'+b.index:'');
  sheet('帮我选',`<div class="row between"><h1>就吃这家？</h1>${button(icon('filter',16)+'改改条件','adjustDraw','pill')}</div>
    <p class="sub">${esc(source)} · ${deck.length} 家候选</p>
    <section class="ticket">
      <div class="row between"><b>PICK　${String(pos+1).padStart(2,'0')} / ${String(deck.length).padStart(2,'0')}</b>${mark(label(r))}</div>
      <div class="${photo?'print':'illustration'}">${cover(r)}</div>
      <h2>${esc(r.name)}</h2><small>${esc(meta)}</small>
      <p>${esc(r.notes||r.dishes?.join('、')||'')}</p>
      <div class="stub row between"><b>${esc(facts)}</b>${button('看详情','detail:'+branch,'pill')}</div>
    </section>
    ${multi?'<div class="row">'+button('上一家','prev','grow pill',pos?'':'disabled')+button(last?'再抽一轮':'换一家 →',last?'reshuffle':'next','grow pill')+'</div><p class="sub tip">左右滑动换卡 · 每家餐厅每轮只出现一次</p>':button('返回候选','close','full pill')}
    ${validLocation(b?.address.location)?button('去这里 ↗','route:'+branch,'full direct'):''}`);
  dialog.classList.add('drawing');
  const card=$('.ticket');
  card.querySelector('[data-act^="detail:"]').onclick=e=>{
    e.stopPropagation();
    detail(r,b?.index);

  };
  let start;
  card.ontouchstart=e=>{start=e.touches.length===1?e.touches[0]:null};
  card.ontouchend=e=>{
    if(!start)return;
    const dx=e.changedTouches[0].clientX-start.clientX,dy=e.changedTouches[0].clientY-start.clientY;
    if(Math.abs(dx)>50&&Math.abs(dx)>Math.abs(dy))stepCard(dx<0?1:-1);
  };
}
function appLink(label,cls,web,app){
  const mobile=/iPhone|iPad|iPod|Android/i.test(navigator.userAgent)||navigator.maxTouchPoints>1;
  const attrs=mobile&&app?'href="'+esc(app)+'" data-web="'+esc(web)+'"':'href="'+esc(web)+'" target="_blank"';
  return '<a class="'+cls+'" rel="noopener noreferrer" '+attrs+'>'+label+'</a>';
}
// Keep the native link in the original tap. Never redirect to a browser on return.
document.addEventListener('click',event=>{
  const link=event.target.closest('a[data-web]');
  if(!link||event.defaultPrevented||link.dataset.pending)return;
  link.dataset.pending='1';
  const timer=setTimeout(()=>{
    cleanup();
    if(!link.isConnected||document.hidden)return;
    link.href=link.dataset.web;
    delete link.dataset.web;
    link.target='_blank';
    link.textContent=link.textContent==='百度地图'?'百度地图网页版':'网页查看';
  },1800);
  function cleanup(){
    clearTimeout(timer);
    delete link.dataset.pending;
    document.removeEventListener('visibilitychange',cleanup);
    window.removeEventListener('pagehide',cleanup);
  }
  document.addEventListener('visibilitychange',cleanup);
  window.addEventListener('pagehide',cleanup);
});
function route(r,k){
  const a=r.addresses[k],{lng,lat}=a.location;
  const name=encodeURIComponent(r.name+' '+(a.name||''));
  const gcj=Utils.wgs84ToGcj02(lng,lat);
  const amap='https://uri.amap.com/navigation?to='+gcj.lng+','+gcj.lat+','+name+'&mode=car&coordinate=gaode&callnative=1';
  const baidu='https://api.map.baidu.com/marker?location='+lat+','+lng+'&title='+name+'&content='+name+'&coord_type=wgs84&output=html&src=webapp.aftertaste.aftertaste';
  const nativeBaidu='baidumap://map/direction?origin=我的位置&destination=latlng:'+lat+','+lng+'|name:'+name+'&mode=driving&coord_type=wgs84&src=webapp.aftertaste.aftertaste';
  sheet('选择导航地图','<h2>'+esc(r.name)+'</h2><p>'+esc([a.name,a.street].filter(Boolean).join(' · '))+'</p>'+
    '<a class="dp solid full" rel="noopener" target="_blank" href="'+amap+'">高德地图</a>'+
    appLink('百度地图','dp light full',baidu,nativeBaidu)+'<small>打开地图不会自动打卡。</small>',
    button('返回','detail:'+r.id+':'+k,'light'));
}
function library() {
  return brand()+`<header><h1>我的食单</h1><small>${shops.length} 家餐厅 · ${shops.reduce((n,r)=>n+r.addresses.length,0)} 个地址</small></header>
    <div id="clip"></div><div class="search">${icon('search')}<input type="search" id="query" aria-label="搜索餐厅" placeholder="搜店名、菜品、笔记" value="${esc(state.query)}">${button('补充资料','supplement','accent pill')}</div>
    ${chips(modes,state.library,'library')}<div id="results"></div>`;
}
function visitInfo(r){
  if(r.status!=='visited')return '';
  return [r.visitCount?'去过 '+r.visitCount+' 次':'去过',r.lastVisitAt?'最近 '+displayDay(r.lastVisitAt,Utils.todayISO()) :null].filter(Boolean).join(' · ');
}
function libraryCard(r,reason,index,act='detail:'+r.id,address=preferredAddress(r)){
  const text=[cost(r),reason||r.notes||r.dishes?.join('、')||r.subcategory].filter(Boolean).join(' · ');
  return button(`<i>${String(index+1).padStart(2,'0')}</i>${cover(r)}
    <span class="grow"><span class="entryName"><strong class="cut">${esc(r.name)}</strong><small>${esc(r.cuisine||'')}</small></span>
    ${text?'<span class="cut excerpt">'+esc(text)+'</span>':''}</span>${mark(label(r))}`,act,'entry');
}
function results() {
  const q=state.query.trim();
  const {hits,related,reasons}=searchLibrary(shops,state,model.renames);
  $('#results').innerHTML=`<div class="meta">
    ${button(sorts[state.sort]+icon('down',15),'sort')}
    ${hits.some(r=>r.myRating!=='踩雷')?button(icon('die',16)+'帮我选','drawLibrary','pickFrom'):''}</div>
    ${q||state.library!=='全部'?'<small>符合条件 '+hits.length+' 家</small>':''}
    <div class="entries">${hits.map((r,i)=>libraryCard(r,reasons.get(r.id),i)).join('')}</div>
    ${related.length?'<h3>可能相关</h3><p class="sub">仅按菜系推测，菜品需到店确认</p>'+related.map((r,i)=>libraryCard(r,'菜系相关 · 待确认',i)).join(''):''}
    ${!hits.length&&!related.length?(shops.length?button('没有找到，查看全部餐厅','resetSearch','light full'):button('＋ 收藏第一家餐厅','add','light full')):''}`;
  fillPhotos(main);
}

const photoUrls=new Map();
const storedPhoto=id=>inTrial?trialPhoto(id,trialKey):readPhoto(id);
function loadPhoto(img){
  const id=img.dataset.photo;
  if(!photoUrls.has(id)){
    photoUrls.set(id,storedPhoto(id).then(blob=>blob&&URL.createObjectURL(blob)).catch(()=>null));
  }
  const pending=photoUrls.get(id);
  const valid=()=>img.isConnected&&img.dataset.photo===id;
  const unavailable=()=>{
    if(!valid())return;
    img.onerror=null;
    const r=shops.find(r=>r.photos?.includes(id));
    if(img.classList.contains('art'))img.outerHTML=dishArt(r?.cuisine);
    else img.replaceWith(document.createTextNode('照片无法读取，请在备份与恢复中选择原完整备份修复照片。'));
  };
  pending.then(url=>{
    if(!valid())return;
    if(!url)return unavailable();
    img.onerror=async()=>{
      // Retry without a blob URL for WebKit and file-backed IndexedDB records.
      img.onerror=unavailable;
      try{
        const blob=await storedPhoto(id);
        const reader=new FileReader();
        reader.onerror=unavailable;
        reader.onload=()=>{if(valid())img.src=reader.result};
        reader.readAsDataURL(blob);
      }catch{unavailable()}
    };
    img.src=url;
  });
}
const covers=typeof IntersectionObserver==='undefined'?null:new IntersectionObserver(entries=>{
  for(const {target,isIntersecting} of entries){
    if(!isIntersecting||!target.isConnected)continue;
    covers.unobserve(target);
    loadPhoto(target);
  }
},{rootMargin:'450px'});
function fillPhotos(root){
  if(root===main)covers?.disconnect();
  for(const img of root.querySelectorAll('img[data-photo]')){
    if(root===main&&covers)covers.observe(img);
    else loadPhoto(img);
  }
}
function image(id,cls=''){
  return `<img class="${cls}" data-photo="${esc(id)}" alt="餐厅照片">`;
}
function visit(r,correct=false,index){
  discardDraft();
  const history=index!==undefined;
  const note=history?r.visitNotes[index]:correct&&r.undoVisit.hasNote?r.visitNotes.at(-1):null;
  const current=draft={visit:true,ids:[...(note?.photoIds||[])],files:new Map(),albumIds:r.photos||[]};
  const action=history?'saveNote:'+r.id+':'+index:(correct?'correct:':'record:')+r.id;
  sheet((history?'编辑到访笔记':correct?'修改最近录入的到访':'记录这次到访')+' · '+esc(r.name),`
    <div id="visitDate"></div><div id="visitMatch" role="status"></div>
    ${!history&&r.status==='wishlist'?ratingField(r):''}
    <label>这次的笔记（选填）<textarea rows="3" id="visitNote" placeholder="点了什么，有什么想记住的？"></textarea></label>
    <h3>这次的照片</h3>
    <input id="images" hidden type="file" accept="image/*" multiple>
    <small>可以只放照片。新照片将加入餐厅相册，移除配图不会删除相册原图。</small>
    <div class="photoRow visitGrid" id="pictures"></div>
    ${current.albumIds.length?'<details class="reuse"><summary>从餐厅相册选取</summary><div class="photoRow" id="reusePhotos"></div></details>':''}
    <p id="visitError" class="accent" role="alert"></p>
    ${history?button('删除这条笔记','deleteNote:'+r.id+':'+index,'accent'):'<small>圆点表示已有到访。选中同一天可补充笔记和照片。</small>'}`,
    button('返回','cancelEdit:'+r.id,'light')+button(history||correct?'保存修改':'保存',action,'solid'));
  dialog.classList.add('editing');
  $('#visitNote').value=note?.text||'';
  const today=Utils.todayISO(),days=knownDays(r);
  const initial=history?note.date:correct?r.undoVisit.date??null:today;
  visitDatePicker($('#visitDate'),today,initial,days,date=>{
    current.date=date;
    const match=$('#visitMatch'),existing=days.has(date);
    match.replaceChildren();
    if(!$('#images').disabled)$('#visitError').textContent='';
    if(history||correct){
      if(existing&&date!==initial)match.textContent='这天已有到访，请选择其他日期。原记录会保留。';
      return;
    }
    dialog.querySelector('footer .solid').textContent=existing?'补充本次记录':'保存';
    if(!existing)return;
    const prior=r.visitNotes?.find(n=>n.date===date);
    match.textContent='这天已来过，追加内容不增加次数。'+(prior?.text?'\n'+prior.text:'');
    if(prior?.photoIds?.length){
      match.insertAdjacentHTML('beforeend','<div>'+prior.photoIds.map(id=>image(id)).join('')+'</div>');
      fillPhotos(match);
    }
  });
  bindPhotos(current,action,$('#visitError'));
}
async function saveNote(r,k,remove=false){
  if(remove&&!confirm('删除这条笔记？到访次数和餐厅相册里的照片会保留。'))return;
  const text=remove?'':$('#visitNote').value.trim(),ids=remove?[]:draft.ids;
  const original=r.visitNotes[k];
  const dateOnly=!remove&&!text&&!ids.length&&!original.text&&!original.photoIds?.length&&draft.date!==original.date;
  if(!remove&&!dateOnly&&!text&&!ids.length)return $('#visitError').textContent='请填写笔记、添加照片或选择删除这条笔记。';
  try{
    const base=remove?r:changeNoteDate(r,k,draft.date,Utils.todayISO());
    await savePhotos(r,dateOnly?base:editVisitNote(base,k,text,ids),draft);
  }catch(e){$('#visitError').textContent=e.message}
}
function ratingField(r){
  const selected=Constants.RATINGS.includes(r.myRating)?r.myRating:'';
  return '<fieldset id="rating"><legend>餐厅整体评价</legend><div class="ratingOptions">'+
    [...Constants.RATINGS,''].map(v=>'<label><input type="radio" name="myRating" value="'+v+'"'+
      (v===selected?' checked':'')+'><span>'+(v?mark(v):'暂不评价')+'</span></label>').join('')+
    '</div></fieldset>';
}
async function replaceShop(r,added,removed){
  const i=shops.findIndex(x=>x.id===r.id);
  const before=shops[i];
  shops[i]=r;
  if(!await persist(added,removed)){shops[i]=before;return false;}
  render();
  return true;
}
async function record(r,quick,correct=false){
  const today=Utils.todayISO();
  const date=quick?today:draft.date;
  const rating=quick||r.status==='visited'?r.myRating:$('#rating input:checked')?.value||'';
  try{
    const base=correct?{...undoVisit(r),myRating:r.myRating}:r;
    const append=!quick&&!correct&&knownDays(base).has(date);
    const next=append?supplementVisit(base,date,today,$('#visitNote').value,draft.ids):
      recorded(base,date,rating,today,quick?'':$('#visitNote').value,quick?[]:draft.ids);
    if(!quick)return await savePhotos(r,next,draft);
    if(!await replaceShop(next))return;
    dialog.close();
    toast(date?date+' · 已记录':'已记录一次到访',r.id);
  }catch(e){
    if(quick)toast(e.message);
    else $('#visitError').textContent=e.message;
  }
}
async function undo(r){
  if(!r?.undoVisit)return;
  const next=undoVisit(r);
  if(await replaceShop(next)){
    if(dialog.open&&recordView?.id===r.id)detail(next);
    else {dialog.close();toast('已撤销到访')}
  }
}

let draft;
function photoList(){
  if(!draft.ids.includes(draft.cover))draft.cover=draft.ids[0];
  $('#pictures').innerHTML=draft.ids.map((id,i)=>`<figure data-index="${i}">
    <button class="handle" aria-label="照片 ${i+1}，方向键排序">${image(id)}</button>
    <small>${i+1}</small>
    ${draft.visit?'':id===draft.cover?'<b>★ 封面</b>':button('设为封面','front:'+i,'setCover')}
    ${button('移除','unpick:'+i,'removePhoto')}</figure>`).join('')+button(icon('plus',26)+'添加照片','uploadPhoto','uploadPhoto');
  for(const img of $('#pictures').querySelectorAll('img')){
    const entry=draft.files.get(img.dataset.photo);
    if(entry){img.src=entry.url;img.removeAttribute('data-photo');}
  }
  fillPhotos($('#pictures'));
  const reuse=$('#reusePhotos');
  if(reuse){
    const x=reuse.scrollLeft;
    reuse.innerHTML=draft.albumIds.map((id,i)=>button(image(id),'reuse:'+i,'',
      'aria-label="相册照片 '+(i+1)+'" aria-pressed="'+draft.ids.includes(id)+'"')).join('');
    fillPhotos(reuse);reuse.scrollLeft=x;
  }
}
function discardDraft(){
  if(!draft)return;
  for(const file of draft.files.values())URL.revokeObjectURL(file.url);
  draft=null;
}
dialog.addEventListener('close',()=>{if(!dialog.open){recordView=null;discardDraft();picker?.destroy();picker=null;}});
function edit(r,album=false){
  discardDraft();
  const current=draft={album,ids:[...(r.photos||[])],cover:coverId(r),files:new Map()};
  const field=(id,title,value)=>`<label>${title}<input id="${id}" value="${esc(value||'')}"></label>`;
  sheet(album?'照片管理':'编辑餐厅',`
    <div ${album?'hidden':''}>
    ${field('editName','店名',r.name)}
    <div class="row"><label class="grow">分类<select id="editCategory"><option value="">待分类</option>
    ${model.categories.map(c=>'<option '+(r.cuisine===c?'selected':'')+'>'+esc(c)+'</option>').join('')}</select></label>
    <label class="grow">人均 ¥<input id="editPrice" type="number" min="0" step="0.01" value="${esc(r.pricePerPerson??'')}"></label></div>
    <div class="row">${field('editStars','点评评分',r.dianpingRating)}${field('editSub','点评分类',r.subcategory)}</div>
    ${r.addresses.length>1?'<small>人均、点评评分和分类由全部门店共用。</small>':''}
    ${r.status==='visited'?ratingField(r):''}
    ${field('dishes','推荐菜 · 逗号分隔',(r.dishes||[]).join('，'))}
    ${field('tags','标签 · 逗号分隔',(r.tags||[]).join('，'))}
    <fieldset><legend>适合场景</legend><div class="wrap">
    ${Constants.SCENES.map(s=>'<label><input type="checkbox" name="scene" value="'+s+'" '+(r.scene?.includes(s)?'checked':'')+'> '+s+'</label>').join('')}</div></fieldset>
    <label>我的笔记<textarea id="note" rows="3">${esc(r.notes)}</textarea></label>
    </div><input id="images" hidden type="file" accept="image/*" multiple><h3>餐厅照片</h3>
    <small>拖动照片排序，轻点照片设置封面。所有分店共用。</small>
    <div id="pictures" class="photoRow"></div><p id="editError" role="alert" class="accent"></p>`,
    button('取消','cancelEdit:'+r.id,'light')+button('保存','saveEdit:'+r.id,'solid'));
  dialog.classList.add('editing');
  if(album)dialog.classList.add('albumOnly');
  bindPhotos(current,'saveEdit:'+r.id,$('#editError'));
}
function bindPhotos(current,action,error){
  photoList();
  $('#images').onchange=async e=>{
    const files=Array.from(e.target.files);
    const submit=$('[data-act="'+action+'"]');
    e.target.disabled=submit.disabled=true;
    error.textContent='正在处理照片…';
    try{
      for(const file of files){
        const blob=await Utils.compressImage(file);
        if(draft!==current)return;
        const id=Utils.uuid();
        current.files.set(id,{blob,url:URL.createObjectURL(blob)});
        current.ids.push(id);
        photoList();
      }
      if(draft===current)error.textContent='';
    }catch{if(draft===current)error.textContent='图片无法读取，请换一张。';}
    finally{e.target.value='';e.target.disabled=submit.disabled=false;}
  };
}
async function saveEdit(r){
  const name=$('#editName').value.trim();
  if(!draft.album&&!name)return $('#editName').focus();
  if(!draft.album&&!$('#editPrice').reportValidity())return;
  if(name!==r.name&&shops.some(s=>s.id!==r.id&&s.name===name)&&!confirm('已有同名餐厅，仍分别保留吗？'))return;
  const terms=id=>[...new Set($(id).value.split(/[,，、\n]/).map(x=>x.trim()).filter(Boolean))];
  const current=draft;
  const next=current.album?{...r,photos:[...current.ids],coverId:current.cover||null}:{...r,name,notes:$('#note').value.trim(),tags:terms('#tags'),dishes:terms('#dishes'),
    photos:[...draft.ids],coverId:draft.cover||null,cuisine:$('#editCategory').value,
    dianpingRating:$('#editStars').value.trim(),subcategory:$('#editSub').value.trim(),
    pricePerPerson:$('#editPrice').value===''?null:Number($('#editPrice').value),
    scene:Array.from(dialog.querySelectorAll('[name=scene]:checked'),e=>e.value)};
  if(!current.album&&$('#rating'))next.myRating=$('#rating input:checked')?.value||'';
  const linked=r.visitNotes?.some(n=>n.photoIds?.some(id=>!next.photos.includes(id)));
  if(linked){
    if(!confirm('移除的照片也会从到访笔记中移除。仅含这些照片的笔记将删除，到访次数不变。继续吗？'))return;
    for(let i=r.visitNotes.length-1;i>=0;i--){
      const n=r.visitNotes[i];
      if(n.photoIds?.some(id=>!next.photos.includes(id)))
        Object.assign(next,editVisitNote(next,i,n.text,n.photoIds.filter(id=>next.photos.includes(id))));
    }
  }
  await savePhotos(r,next,current);
}
async function savePhotos(r,next,current){
  if(current.saving||$('#images').disabled)return;
  current.saving=true;
  const added=(next.photos||[]).filter(id=>current.files.has(id));
  const removed=(r.photos||[]).filter(id=>!next.photos.includes(id)&&
    ![...shops,...(model.removed||[])].some(other=>other.id!==r.id&&other.photos?.includes(id)));
  const submit=dialog.querySelector('footer .solid');
  submit.disabled=true;
  try{
    const entries=added.map(id=>[id,current.files.get(id).blob]);
    if(!inTrial&&added.length)await writePhotos(entries);
    if(current!==draft||!dialog.open||!await replaceShop(next,entries,removed)){
      if(!inTrial&&added.length)await deletePhotos(added);
      return;
    }
    if(current!==draft||!dialog.open)return;
    discardDraft();
    if(recordView){
      recordView.photo=coverId(next);
      if(current.visit&&(current.ids.length||$('#visitNote')?.value.trim()))recordView.journal=true;
    }
    detail(next);
    for(const id of removed){
      photoUrls.get(id)?.then(url=>url&&URL.revokeObjectURL(url));
      photoUrls.delete(id);
    }
    if(!inTrial&&removed.length)deletePhotos(removed).catch(()=>toast('旧图片清理失败'));
  }catch{if(current===draft)$(current.visit?'#visitError':'#editError').textContent='保存照片失败，请检查手机剩余空间。';}
  finally{current.saving=false;submit.disabled=false;}
}
async function removeWish(r){
  if(r.status!=='wishlist'||!confirm('从食单移除「'+r.name+'」及其所有门店？可在我的页面恢复。'))return;
  model.removed??=[];
  model.removed.unshift(r);
  shops.splice(shops.indexOf(r),1);
  if(!await persist())return;save();toast('已移入回收站，可在「我的」恢复');
}
function mine() {
  const stats=[['餐厅',shops.length],['想去',shops.filter(r=>r.status==='wishlist').length],['心头好',shops.filter(r=>r.myRating==='必回访').length]];
  const row=(name,key)=>button(name+icon('next',16),key,'between full');
  return `<div class="narrow"><header><h1>我的回味</h1><span class="badge must">${inTrial?'独立收藏库':'回味 2.0 RC'}</span></header>
    ${unavailable?'<p>无法读取收藏库，请检查浏览器储存权限。当前为本机主收藏。</p>':''}
    <section class="libraryInfo">
      <b>${inTrial?libraryName(model,keys.indexOf(trialKey))+' · '+stamp(model.createdAt):'本机主收藏'}</b>
      ${inTrial&&model.migration?'<p class="sub">导入时核对 · '+model.migration.before+' 条旧记录 → '+model.migration.restaurants+' 家餐厅 · '+model.migration.addresses+' 个地址 · '+model.migration.photos+' 张照片 · '+model.migration.visits+' 次到访 · '+model.migration.wishes+' 条心愿</p>':''}
      ${button('备份与恢复 '+icon('next'),'backup2','solid full')}
      <small class="bkHint">${esc(backupHint(inTrial?trialKey:null))}</small>
      <div class="row">${button('旧版备份迁移','backup','light grow')}${keys.length?button('切换食单','switchLibrary','light grow'):''}</div>
    </section>
    <div class="stats">${stats.map(([k,v])=>'<span><b>'+v+'</b>'+k+'</span>').join('')}</div>
    <p class="sub">回味 2.0 RC47 · 独立验收库。修改不会同步到体验版或旧版。</p><h3>偏好设置</h3><div class="block">${row('默认找店范围 · '+rangeText(defaultRadius),'defaultRange')}${row('外观 · '+themeNames[themes.indexOf(theme)],'theme')}${row('地图和剪贴板','preferences')}${dot?row('连接 Dot','connectDot'):''}</div>
    <h3>整理食单</h3><div class="block">${row('未标记地图位置 · '+shops.filter(pending).length,'pending')}
    ${row('发现新分店'+(discoveryDue()?'<small class="accent">可检查</small>':''),'discoverBranches')}
    ${row('批量匹配地图位置','batchLocations')}
    ${row('回收站 · '+(model.removed?.length||0),'removed')}${row('分类管理','categories')}${row('以前想吃的','history')}</div>

    <p class="sub">收藏保存在当前浏览器。主动连接 Dot 后会同步精简食单到独立测试库。最近选过的食单和在线地点仅保留三处，可随时清空。GPS 和手填坐标仅本次使用。</p>
    ${button('查看收藏','tab:1','accent full')}</div>`;
}
function render() {
  liveMap?.destroy();liveMap=null;
  main.innerHTML=[find,library,mine][state.tab]();
  if(inTrial)main.dataset.libraryKind=model.restoredKind||'trial';
  else delete main.dataset.libraryKind;
  if(state.tab===1) results();else fillPhotos(main);
  main.classList.toggle('library',state.tab===1);
  main.classList.toggle('profilePage',state.tab===2);
  main.classList.toggle('discover',state.tab===0);
  syncChrome();
  if(state.tab===0){refreshDrawer();mountMap()}

  const tab=(n,title)=>button(icon(n?'book':'map')+title,'tab:'+n,state.tab===n?'on':'',state.tab===n?'aria-current="page"':'');
  $('nav').innerHTML=navShape+tab(0,'找店')+button(icon('plus',27),'add','central','aria-label="收藏餐厅"')+tab(1,'食单');
}


function preferredAddress(r){
  return r.addresses.find(a=>a.id!=null&&a.id===r.lastSupplementId)||nearby(r)[0]||
    r.addresses[0];
}
function ratingText(r){
  return r.dianpingRating?'点评 '+r.dianpingRating:'';
}
// Only keep suggestions for the current in-memory address, never in backups.
const locationHints=new WeakMap();
function locationChoices(host,r,k){
  const a=r.addresses[k],hint=locationHints.get(a);
  if(!a||validLocation(a.location)||!hint)return;
  const {options,error}=hint;
  const status=error||(!configured()?'未配置高德，请在「我的 → 地图和剪贴板」设置':!cityFor(a)?'缺少城市，请编辑门店':options.length?'请核对高德门店，选择后保存位置':'高德未找到同城匹配门店');
  const panel=document.createElement('div');
  panel.innerHTML='<small>'+esc(status)+'</small>';
  if(options.length){
    const select=document.createElement('select');
    select.className='full';
    select.setAttribute('aria-label','核对高德门店');
    select.add(new Option('选择门店位置…',''));
    for(const [i,b] of options.entries())select.add(new Option([b.name,b.street,distanceLabel(b)].filter(Boolean).join(' · '),String(i)));
    const confirm=document.createElement('button');
    confirm.type='button';confirm.className='light full';confirm.hidden=true;
    select.onchange=()=>{
      const b=options[select.value];
      confirm.hidden=!b;
      confirm.textContent=b?'确认位置 · '+[b.name,b.street,distanceLabel(b)].filter(Boolean).join(' · '):'';
    };
    confirm.onclick=async()=>{
      if(!shops.includes(r)||confirm.disabled)return;
      const next=structuredClone(r);
      if(!setMissingPoint(next.addresses[k],options[select.value]))return;
      confirm.disabled=true;
      if(await replaceShop(next)){view=null;detail(next,k);}else confirm.disabled=false;
    };
    panel.append(select,confirm);
    if(options.length===1&&options[0].metres>100&&options[0].metres<=reviewLimit){
      select.value='0';select.onchange();
    }
  }
  host.append(panel);
}
function updateBranch(r,k){
  const a=r.addresses[k],multi=r.addresses.length>1;
  recordView.key=a?.id;
  const place=a&&locationLabel(a),addr=place?.address;
  const title=a?(multi?place.title:(addr||place.title)):'补充门店地址';
  const info=a?[multi&&place.line,a.locationSource==='door'&&validLocation(a.location)&&'按门牌定位 · 楼栋位置',!validLocation(a.location)?(a.street?'地址已保存 · 未在地图标记':'未在地图标记'):state.origin?'距'+reference()+' '+fmt(distance(a)):''].filter(Boolean).join(' · '):'';
  const id=r.id+':'+k;
  $('#branchSlot').innerHTML=button(icon('pin',20)+`<span class="grow">${esc(title)}<small>${esc(info)}</small></span>`+
    (multi?`<span>${r.addresses.length} 家</span>`+icon('down',15):icon('next',15)),
    multi?'branches:'+r.id:!a?'address:'+r.id:'options:'+id,'branchLine full');
  locationChoices($('#branchSlot'),r,k);
  const url=a&&dpURL(a.url);
  dialog.querySelector(':scope > footer').innerHTML=(url?appLink('查看点评','light dp',url,dianpingAppURL(url)):'')+
    button(validLocation(a?.location)?'去这里 ↗'+(multi?`<small class="cut">${esc(title)}</small>`:''):'标记地图位置',
      !a?'pinAddress:'+r.id:(validLocation(a.location)?'route:':'pinAddress:')+id,'solid');
  $('#moreProfile').dataset.act='options:'+id;
}
function branches(r){
  const popup=$('#branches');
  const rows=r.addresses.map((a,k)=>({id:a.id,k,d:distance(a),located:validLocation(a.location),...locationLabel(a)})).sort((x,y)=>(x.d??Infinity)-(y.d??Infinity));
  popup.innerHTML=`<div class="sheet-head row between"><h2>选择门店 · ${rows.length} 家</h2>${button('关闭','closeBranches')}</div>
    <div class="content">${rows.map(({id,k,d,located,title,line})=>button(`<span class="grow">${esc(title)}<small>${esc(line)}</small></span>`+
      (fmt(d)||(!located?'未标记':''))+(id===recordView.key?icon('check'):''),'chooseBranch:'+r.id+':'+k,'branchLine full '+(id===recordView.key?'chosen':''))).join('')}</div>
    <footer>${button('管理门店','manage:'+r.id,'solid full')}</footer>`;
  popup.showModal();
  popup.querySelector('.chosen')?.scrollIntoView({block:'nearest'});
}
function optionsSheet(r,k){
  const a=r.addresses[k];
  const item=(text,act)=>button(text,act+':'+r.id,'choice light');
  sheet('餐厅管理',`<h2>${esc(r.name)}</h2>
    ${button('从大众点评补充资料','supplement:'+r.id+':'+k,'choice light')}
    ${item('管理门店 · '+r.addresses.length,'manage')}
    ${item('＋ 添加门店','address')}
    ${a?.location?button('以「'+esc(a.name||a.street||r.name)+'」为找店中心','useAddress:'+r.id+':'+k,'choice light'):''}
    ${item(r.photos?.length?'管理照片':'添加照片','album')}
    ${r.undoVisit?item('修改最近录入的到访'+(r.undoVisit.date?' · '+r.undoVisit.date:''),'changeVisit')+item('撤销最近录入的到访','undo'):''}
    ${r.status==='wishlist'?item('移出食单','removeWish'):''}`,button('返回档案','detail:'+r.id,'solid'));
}
function visitJournal(r){
  if(!r.visitNotes?.length)return '';
  return `<details class="journal" ${recordView.journal?'open':''}><summary>到访笔记 · ${r.visitNotes.length} 条</summary>
    ${journalOrder(r.visitNotes).map(({n,k})=>{
      const thumbs=(n.photoIds||[]).map((id,j)=>button(image(id),'photo:'+r.id+':'+r.photos.indexOf(id),'','aria-label="放大配图 '+(j+1)+'"')).join('');
      return `<div class="journalEntry"><header><small>${esc(displayDay(n.date,Utils.todayISO()))}</small>${button('编辑','editNote:'+r.id+':'+k,'accent')}</header>
        ${n.text?'<p>'+esc(n.text)+'</p>':thumbs?'':'<small>无文字记录 · 可补图</small>'}
        ${thumbs?'<div class="photoRow">'+thumbs+'</div>':''}</div>`;
    }).join('')}</details>`;
}
function detail(r,index){
  if(!dialog.open||recordView?.id!==r.id)recordView={id:r.id,scroll:0,card:dialog.classList.contains('drawing')&&dialog.open};
  const a=r.addresses;
  const remembered=a.find(x=>x.id===recordView.key);
  const k=a[index]?index:a.indexOf(remembered||preferredAddress(r));
  const photos=r.photos||[],tags=[...new Set([...(r.dishes||[]),...(r.scene||[]),...(r.tags||[])])];
  const gallery=photos.map((id,i)=>button(image(id),'photo:'+r.id+':'+i,'slide','aria-label="放大照片 '+(i+1)+'"')).join('');
  const wish=r.status==='wishlist';
  sheet('餐厅档案',`<article class="pass">
    <div class="lineCode row between"><span>NO. ${esc(String(r.id).padStart(3,'0'))}</span><i></i></div>
    ${gallery?`<div class="film"><div class="gallery">${gallery}</div>${photos.length>1?'<span id="pageNum"></span>':''}</div>`:`<div class="bigDish">${cover(r)}</div>`}
    <div class="row between passName"><div class="grow"><h1>${esc(r.name)}</h1><small id="profileFacts">${esc([...new Set([r.cuisine,r.subcategory,cost(r),ratingText(r)].filter(Boolean))].join(' · '))}</small></div>${wish?mark(label(r)):button(mark(label(r)),'rate:'+r.id,'rateShop','aria-label="调整餐厅评价"')}</div>
    <section id="branchSlot"></section>
    ${r.notes||tags.length?`<section class="memo">${r.notes?'<h3>'+(wish?'为什么想去':'我的笔记')+'</h3>':''}
    ${r.notes?'<p>'+esc(r.notes)+'</p>':''}<div class="wrap">${tags.map(t=>'<span class="badge">'+esc(t)+'</span>').join('')}</div></section>`:''}
    ${visitJournal(r)}
    <section class="row between stamp"><span class="grow">${esc(visitInfo(r)||'想去')}</span>${button(wish?'我去过了':'＋ 又去了一次','visit:'+r.id,'light pill')}</section>
    </article><dialog id="branches" aria-label="选择门店"></dialog>`, ' ');
  dialog.classList.add('record');
  $('#sheet-title').insertAdjacentHTML('afterend',(recordView.card?button('返回抽卡','returnTicket','accent'):'')+
    button('编辑','edit:'+r.id,'light pill')+button('•••','options:'+r.id,'','id="moreProfile" aria-label="餐厅管理"'));
  updateBranch(r,k);
  const journal=dialog.querySelector('.journal');
  if(journal)journal.ontoggle=()=>{if(journal.isConnected&&recordView)recordView.journal=journal.open};
  if(gallery){
    const g=dialog.querySelector('.gallery'),counter=$('#pageNum');
    const update=()=>{
      const i=Math.round(g.scrollLeft/g.clientWidth);
      recordView.photo=photos[i];
      if(counter)counter.textContent=(i+1)+' / '+photos.length;
    };
    g.scrollLeft=Math.max(0,photos.indexOf(recordView.photo||coverId(r)))*g.clientWidth;
    g.onscroll=()=>{if(g.isConnected)update()};update();
  }
  dialog.scrollTop=recordView.scroll;
}

function choices(title,options,selected,action) {
  sheet(title,options.map((name,i)=>button(name+(i===selected?icon('check'):''),action+':'+i,
    'choice between '+(i===selected?'on':'light'))).join(''));
}
function save(){
  dialog.close();
  render();
}
function addMenu(){
  sheet('收藏餐厅',`
    <div class="foodHero">${dishArt('粤菜')}${dishArt('轻食快餐')}${dishArt('甜点')}</div>
    <div class="folder">${button('粘贴大众点评'+icon('next'),'shareNew','full between')}
    ${button('手动添加'+icon('plus'),'manualNew','full between')}</div>`);
  dialog.classList.add('launch');
}
function manage(r){
  sheet('管理门店',`<h2>${esc(r.name)}</h2><p class="sub">共 ${r.addresses.length} 家 · 评价、照片和笔记共享</p>`+
    button('搜索同品牌门店','searchBranches:'+r.id,'solid full')+
    button('粘贴点评分享','pasteBranch:'+r.id,'choice light')+
    r.addresses.map((a,i)=>`<section class="journalNote"><b>${esc(locationLabel(a).title)}</b>
     <p>${esc(locationLabel(a).line)}</p>
     <div class="row between">${button('编辑','editAddr:'+r.id+':'+i,'light')}
     ${button(validLocation(a.location)?'校正位置':'标记地图位置','pinAddress:'+r.id+':'+i,'accent')}
     ${button('移除','removeAddr:'+r.id+':'+i,'sub')}</div></section>`).join(''),
    button('返回档案','detail:'+r.id,'light')+button('手动添加','manualBranch:'+r.id,'light'));
  dialog.classList.add('editing');
}
function openCollect(target,editing,raw,manual=false){
  collectActions=collect({sheet,esc,button,shops,model,manual,onlinePlaces,defaultCity:commonCity(),
    mountPoint(host,location,onSelect,address){
      picker?.destroy();host.innerHTML=tiles();
      const initial=location?{centre:location,zoom:17}:shopView(address);
      picker=createMap(host,{pick:true,...initial,onTap:(point,map)=>{map.panTo(point,{animate:false});onSelect(point);},
        onBrowse:()=>onSelect(picker.map.getCenter().wrap())});
      const active=picker;
      return {
        center:(p,zoom=17)=>active.map.setView(p,zoom,{animate:false}),
        destroy(){active.destroy();if(picker===active)picker=null;}
      };
    },
    async commit(r,index,hint,confirmedCity){
    r=shareDefaults(r);
    if(hint&&r.addresses[index])locationHints.set(r.addresses[index],hint);
    const previous=shops.findIndex(x=>x.id===r.id);
    const before=shops[previous];
    if(previous<0)shops.unshift(r);else shops[previous]=r;
    state.query='';state.library='全部';state.sort=0;
    if(!await persist()){
      if(previous<0)shops.shift();else shops[previous]=before;
      return;
    }
    const saved=r.addresses[index];
    if(confirmedCity&&saved?.city===confirmedCity)rememberCity(saved.url,confirmedCity);
    view=null;render();detail(r,index);
  }},target,editing,raw);
}
function preferences(){
  const savedMap=mapConfigSummary();
  const fields=`<label>高德 Key<input type="password" id="key" autocomplete="off"></label>
    <label>安全密钥<input type="password" id="code" autocomplete="off"></label>`;
  sheet('地图和剪贴板',`<h3>高德地图 · ${remembered()?'本机已记住':savedMap?'仅本次有效':'未配置'}</h3>
    ${savedMap?`<div id="savedMap" class="libraryInfo"><b>高德 Key　${esc(savedMap.maskedKey)}</b>
      <p>安全密钥 · ${savedMap.hasCode?'已填写':'未填写'}</p>
      <details class="dpField"><summary>修改配置</summary>
      <small>留空沿用当前配置。更换 Key 时请同时填写对应的安全密钥。</small>${fields}</details></div>`:fields}
    <p class="sub">使用 Web 端 JS API。添加餐厅、补充资料及批量匹配时会将店名、城市和地址关键词发给高德查询。修改配置后可能刷新页面。</p>
    <label><input type="checkbox" id="rememberMap" ${remembered()?'checked':''}> 在本机记住高德配置</label>
    <small>勾选后，Key 和安全密钥将保存在当前浏览器，不随备份导出。请仅在个人设备上开启。</small>
    ${configured()?button('测试已保存的高德配置','testMap','light full')+'<small>用「广州塔」测试地点搜索，不读取当前位置。</small>':''}
    <p id="mapConfigError" role="alert" class="accent"></p>
    ${configured()?button('移除高德配置','unconfigure','accent'):''}
    <h3>剪贴板</h3><label><input id="auto" type="checkbox" ${model.auto?'checked':''}> 进入食单时识别点评分享</label>
    <p class="sub">仅在浏览器已授权时自动识别，不自动收藏。也可将点评分享直接粘贴到食单搜索框。</p>`,
    button('保存设置','configure','solid'));
}
function startSupplement(shop,text='',index){
  async function readSaved(id){
    const db=inTrial?(await loadTrial(trialKey)).model:JSON.parse(localStorage.getItem(storage));
    return db.shops.find(s=>s.id===id);
  }
  supplement({shops,dialog,sheet,esc,detail,openCollect,replaceShop,readSaved,locationHints,locationChoices},shop,text,index);
}
let lastClip='';
async function clipboardHint(){
  const hint=$('#clip');
  const active=()=>hint?.isConnected&&!document.hidden&&!dialog.open&&model.auto;
  if(!active()||!navigator.clipboard?.readText||!navigator.permissions?.query)return;
  try{
    // WebKit may show a Paste popover on readText even when no link is present.
    const permission=await navigator.permissions.query({name:'clipboard-read'});
    if(permission.state!=='granted'||!active())return;
    const text=await navigator.clipboard.readText();
    if(!active()||text===lastClip)return;
    hint.replaceChildren();
    if(!parseShare(text).url)return;
    lastClip=text;
    const {exact,likely,f}=identify(text,shops);
    const hits=exact.length?exact:likely;
    const name=hits.length===1?hits[0].shop.name:f.name;
    hint.innerHTML='<div class="row"><button class="grow on">'+esc(name||'发现点评分享')+' · 核对资料</button><button class="sub">忽略</button></div>';
    hint.querySelector('.grow').onclick=()=>{hint.replaceChildren();startSupplement(null,text)};
    hint.querySelector('.sub').onclick=()=>hint.replaceChildren();
  }catch{/* The manual entry remains available without clipboard permission. */}
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)clipboardHint()});
main.addEventListener('paste',event=>{
  if(event.target.id!=='query')return;
  const text=event.clipboardData?.getData('text/plain')||'';
  if(!parseShare(text).url)return;
  event.preventDefault();startSupplement(null,text);
});
function categories(){
  sheet('分类管理',`<p class="sub">修改名称会同步到餐厅。输入已有名称可合并分类。</p>
    <div class="categoryGrid">${model.categories.map((c,i)=>button(cover({cuisine:c})+'<b>'+esc(c)+'</b><small>'+shops.filter(r=>r.cuisine===c).length+' 家</small>','category:'+i,'light')).join('')}</div>
    <h3>记住的对应关系</h3>
    ${Object.entries(model.rules).map(([sub,cat],i)=>button(esc(sub)+' → '+esc(cat)+'　取消记忆','forget:'+i,'sub')).join('')||'<small>收藏时调整大分类，即可记住选择。</small>'}`,
    button('新增分类','category','solid'));
  dialog.classList.add('categoryPanel');
}
async function changeCategory(i){
  const old=model.categories[i], next=$('#catName').value.trim();
  if(!next||next==='不限'||next==='__proto__')return $('#catName').focus();
  if(next===old)return categories();
  if(old){
    if(model.categories.includes(next)&&!confirm('合并到「'+next+'」？相关餐厅将同步更新。'))return;
    model.categories.splice(i,1,next);
    for(const r of shops){
      if(r.cuisine===old)r.cuisine=next;
      if(r.subcategory&&categoryFor(r.subcategory,model.rules)===old)model.rules[r.subcategory]=next;
    }
    for(const k of Object.keys(model.rules))if(model.rules[k]===old)model.rules[k]=next;
    model.renames={...model.renames,[old]:next};
    for(const k of Object.keys(model.renames))if(model.renames[k]===old)model.renames[k]=next;
  }else model.categories.push(next);
  model.categories=[...new Set(model.categories)];
  state.filters=blankFilters();
  if(!await persist())return;render();categories();
}
const actions={
  startEmpty:()=>{
    try{localStorage.setItem('aftertaste.rc9b.welcomed','1')}catch{}
    dialog.close();
  },close:()=>dialog.close(),tab:go,drawLibrary,
  spot:(id,k,r)=>selectSpot(r,k),nearby:showNearby,
  expandSpot:()=>{drawer.expanded=!drawer.expanded;refreshDrawer()},
  snap:()=>{if(drawer.selected)drawer.expanded=!drawer.expanded;else drawer.stop=(drawer.stop+1)%3;refreshDrawer()},
  find:i=>{state.find=modes[i];if(i===1||i===3)state.filters.ratings=[];view=state.origin&&!state.radius?currentView():null;render();},
  library:i=>{state.library=modes[i];render();},
  sort:()=>choices('排序',sorts,state.sort,'sortBy'),
  sortBy:i=>{state.sort=i;save();},
  resetSearch:()=>{state.query='';state.library='全部';render();},
  useAddress:(id,k,r)=>{state.tab=0;const p=localPlace(r,r.addresses[k]);setOrigin(p,p.name,false,true);window.scrollTo(0,0);},
  place:position,gps:()=>gps(),coordinates,searchPlace,
  overview:()=>{
    const points=pool().flatMap(row=>row.branches.map(b=>b.address.location));
    if(!points.length)return;
    if(state.origin)points.push(state.origin);
    liveMap.map.fitBounds(points,{padding:[32,32],maxZoom:16,animate:false});
    $('#move').hidden=true;$('#geo').classList.remove('cross');
  },
  clearCity:()=>{state.filters.cities=[];drawer.scroll=0;view=null;render()},
  locateNow:()=>gps(true),
  fromBook:()=>{allPlaces=true;refreshPlaces()},
  clearRecent:()=>{rememberPlace(null);position()},
  recent:i=>setOrigin(recent[i],recent[i].name,false,true),
  result:i=>setOrigin(options[i],options[i].name,false,true),
  pick:()=>pick(),searchPin,pinResult,pinAddress:(id,k,r)=>pick(r,k),picked,
  useCentre:()=>setOrigin(liveMap.map.getCenter().wrap(),'地图选点'),
  unset:()=>{state.origin=null;state.radius=0;view=null;save();},
  range:()=>state.origin?choices('距离范围',radii.map(rangeText),radii.indexOf(state.radius),'radius'):position(),
  radius:i=>{state.radius=radii[i];view=state.radius?null:currentView();save();},
  filters:()=>openFilters(false),adjustDraw:()=>openFilters(true),
  toggle,resetFilters:()=>{draftFilters=blankFilters();draftMode='全部';draftRadius=0;filters();},
  filterMode:i=>{
    draftMode=modes[i];
    if(draftMode==='想去'||draftMode==='必回访')draftFilters.ratings=[];
    filters(true);
  },
  filterRange:i=>{draftRadius=radii[i];filters(true)},
  clear:()=>{state.find='全部';state.filters=blankFilters();state.radius=0;view=null;render();},
  apply:applyFilters,
  draw,reshuffle,returnTicket:showCard,next:()=>stepCard(1),prev:()=>stepCard(-1),
  supplement:(id,k,r)=>startSupplement(r,'',k),
  detail:(id,k,r)=>detail(r,k),
  options:(id,k,r)=>optionsSheet(r,k),
  branches:(id,k,r)=>branches(r),
  chooseBranch:(id,k,r)=>{$('#branches').close();updateBranch(r,k);},
  closeBranches:()=>$('#branches').close(),
  add:addMenu,manualNew:()=>openCollect(null,null,'',true),
  shareNew:()=>{openCollect();collectActions.paste()},
  manage:(id,k,r)=>{$('#branches')?.close();manage(r);},
  edit:(id,k,r)=>edit(r),
  saveEdit:(id,k,r)=>saveEdit(r),
  cancelEdit:(id,k,r)=>{discardDraft();detail(r);},
  editNote:(id,k,r)=>visit(r,false,k),
  saveNote:(id,k,r)=>saveNote(r,k),
  deleteNote:(id,k,r)=>saveNote(r,k,true),
  reuse:i=>{
    const id=draft.albumIds[i];
    if(draft.ids.includes(id))draft.ids=draft.ids.filter(v=>v!==id);
    else draft.ids.push(id);
    photoList();
  },
  uploadPhoto:()=>$('#images').click(),
  album:(id,k,r)=>edit(r,true),
  front:i=>{draft.cover=draft.ids[i];photoList();},
  unpick:i=>{draft.ids.splice(i,1);photoList();},
  photo:(id,k,r)=>{
    const fromRecord=recordView?.id===id;
    if(fromRecord)recordView.photo=r.photos[k];
    sheet(esc(r.name)+' · '+(k+1)+' / '+r.photos.length,image(r.photos[k],'viewer'),
    (k?button('上一张','photo:'+id+':'+(k-1),'light'):'')+
    button('返回',fromRecord?'detail:'+id:'close','solid')+
    (k+1<r.photos.length?button('下一张','photo:'+id+':'+(k+1),'light'):''));
  },
  rate:(id,k,r)=>sheet(esc(r.name),ratingField(r),
    button('返回','detail:'+id,'light')+button('保存评价','saveRating:'+id,'solid')),
  saveRating:async(id,k,r)=>{
    const next={...r,myRating:$('#rating input:checked').value};
    if(await replaceShop(next))detail(next);
  },
  visit:(id,k,r)=>visit(r),
  quick:(id,k,r)=>record(r,true),
  record:(id,k,r)=>record(r,false),
  changeVisit:(id,k,r)=>visit(r,true),
  correct:(id,k,r)=>record(r,false,true),
  undo:(id,k,r)=>undo(r),
  removeWish:(id,k,r)=>removeWish(r),
  removed:()=>sheet('回收站',model.removed?.map((r,i)=>button('恢复 · '+esc(r.name),'restore:'+i,'light choice')).join('')||'没有移出的餐厅'),
  restore:async i=>{
    const r=model.removed[i];
    if(shops.some(s=>s.name===r.name)&&!confirm('已有同名餐厅，仍恢复为单独一家吗？'))return;
    model.removed.splice(i,1);shops.unshift(r);if(!await persist())return;save();toast('已恢复到食单');
  },
  searchBranches:(id,k,r)=>{
    collectActions=branchSearch({sheet,button,esc,manage,replaceShop},r);
  },
  manualBranch:(id,k,r)=>openCollect(r,null,'',true),
  pasteBranch:(id,k,r)=>{openCollect(r);collectActions.paste()},
  address:(id,k,r)=>openCollect(r),
  editAddr:(id,k,r)=>openCollect(r,r.addresses[k]),
  removeAddr:async(id,k,r)=>{
    if(!confirm('移除此地址及其门店链接？餐厅和其他地址会保留。'))return;
    const next=structuredClone(r);
    next.addresses.splice(k,1);
    if(await replaceShop(next))manage(next);
  },
  route:(id,k,r)=>route(r,k),
  batchLocations:()=>batchLocations({shops,sheet,dialog,esc,button,async save(updates){
    const before=shops.slice();
    shops.forEach((r,i)=>{if(updates.has(r))shops[i]=updates.get(r);});
    if(!await persist()){before.forEach((r,i)=>shops[i]=r);return false;}
    view=null;render();return true;
  }}),
  pending:()=>sheet('未标记地图位置',button('批量匹配地图位置','batchLocations','solid full')+(shops.filter(pending).map(r=>{
    const index=r.addresses.findIndex(a=>!validLocation(a.location));
    const a=r.addresses[index];
    return card(r,false,a?.street||a?.name||'未标记地图位置',null,index);
  }).join('')||'已全部标记')),
  categories,
  category:i=>sheet('编辑分类','<label>分类名称<input id="catName" maxlength="16" value="'+esc(model.categories[i]||'')+'"></label>',button('保存','rename:'+i,'solid')),
  rename:changeCategory,
  forget:async i=>{delete model.rules[Object.keys(model.rules)[i]];if(!await persist())return;categories();},
  history:()=>sheet('以前想吃的',(model.wishes||[]).map(w=>{
    const r=shops.find(r=>r.id===w.linkedRestaurantId);
    const address=r?.addresses.find(a=>a.id===w.linkedAddressId);
    return '<div class="block"><p>'+esc(w.content)+'</p><small>'+(w.status==='done'?'已完成':'已归档')+'</small>'+
      (r?button(esc(r.name+(address&&address.name!==r.name?' · '+address.name:'')),'detail:'+r.id+(address?':'+r.addresses.indexOf(address):''),'light full'):'')+'</div>';
  }).join('')||'没有旧版心愿记录'),
  switchLibrary:libraries,librarySource:i=>switchLibrary(keys[i]),
  connectDot:()=>dot?.open(),
  discoverBranches:()=>discoveryPanel({model,dialog,sheet,esc,settings:preferences,
    async commit(prefs,changes){
      const previous=model.discovery;
      const before=shops.slice();
      model.discovery=prefs;
      for(const next of changes)shops[shops.findIndex(r=>r.id===next.id)]=next;
      if(!await persist()){
        model.discovery=previous;
        before.forEach((shop,i)=>shops[i]=shop);
        return false;
      }
      if(changes.length)view=null;
      render();
      return true;
    }}),
  backup2:()=>backupPanel({model,key:inTrial?trialKey:null,title:inTrial?libraryName(model,keys.indexOf(trialKey)):'本机主收藏',
    read:id=>inTrial?trialPhoto(id,trialKey):readPhoto(id),sheet,dialog,switchLibrary,esc,render,
    hasRecent:recent.length>0,
    exportSettings(includeRecent){
      return {cities:cityCorrections(),radius:defaultRadius,theme,city:localStorage.getItem('aftertaste.rc9b.city'),
        clipboard:!!model.auto,recent:includeRecent?recent.map(p=>({...p,street:p.street||''})):undefined};
    },
    restoreSettings({cities,radius,theme,city,recent},newKey){
      mergeCityCorrections(cities);
      if(localStorage.getItem(prefKey)===null)localStorage.setItem(prefKey,JSON.stringify({radius,theme}));
      if(city!==null&&localStorage.getItem('aftertaste.rc9b.city')===null)localStorage.setItem('aftertaste.rc9b.city',city);
      if(recent?.length)localStorage.setItem(placesKey(newKey),JSON.stringify(recent));
    },
    async checkCurrent(){
      if(inTrial?(await loadTrial(trialKey))?.revision!==trial.revision:localStorage.getItem(storage)!==saved)
        throw Error('收藏库已经变化，请刷新后重新导出。');
    }}),
  backup:()=>upgrade({dialog,sheet,esc,install:unavailable?null:install,copies:keys.length}),
  preferences,
  testMap:async()=>{
    const msg=$('#mapConfigError'),btn=$('[data-act="testMap"]');
    if($('#key').value.trim()||$('#code').value.trim()){
      msg.textContent='请先保存新配置，再回到这里测试。';return;
    }
    btn.disabled=true;msg.textContent='正在测试高德地点搜索…';
    try{
      const result=await search('广州塔','广州',1,{fresh:true});
      msg.textContent=result.rows.length?'测试通过 · 高德地点搜索可用。分店搜索请核对城市，试试品牌简称。':
        '测试没有返回地点，暂时无法确认配置。请检查网络、Web 端 Key 和配套安全密钥。';
    }catch(e){msg.textContent=e.message}
    finally{btn.disabled=false}
  },
  configure:async()=>{
    const key=$('#key').value.trim(), code=$('#code').value.trim(), keep=$('#rememberMap').checked;
    if(!key&&!configured()&&(code||keep))return $('#mapConfigError').textContent='请填写高德 Key';
    model.auto=$('#auto').checked;if(!await persist())return;
    try{
      if(key||code||remembered()!==keep)updateMapConfig(key,code,keep);
    }catch{return $('#mapConfigError').textContent='无法保存配置，请检查浏览器存储权限。'}
    save();toast(remembered()?'高德配置已在本机记住':configured()?'设置已保存 · 高德配置仅本次有效':'设置已保存');
  },
  unconfigure:()=>{
    try{configure('','');save();toast('已移除高德配置')}
    catch{$('#mapConfigError').textContent='无法移除，请检查浏览器存储权限。'}
  },
  theme:()=>choices('外观',themeNames,themes.indexOf(theme),'setTheme'),
  setTheme:i=>savePreference(defaultRadius,themes[i]),
  defaultRange:()=>choices('默认找店范围',radii.map(rangeText),radii.indexOf(defaultRadius),'setDefaultRange'),
  setDefaultRange:i=>savePreference(radii[i],theme),

};
document.addEventListener('click',e=>{
  if(e.target.id==='branches'){e.target.close();return}
  if(e.target===dialog){
    const b=dialog.getBoundingClientRect();
    if(e.clientY<b.top||e.clientX<b.left||e.clientX>b.right||e.clientY>b.bottom)dialog.close();
    return;
  }
  const btn=e.target.closest('button[data-act]');
  if(!btn)return;
  if(!dialog.open)recordView=null;
  const [action,id,k]=btn.dataset.act.split(':');
  if(['find','apply','clear','radius','unset'].includes(action)&&!(action==='apply'&&adjusting&&libraryDeck)){
    drawer.selected=null;drawer.scroll=0;
    if(!drawer.stop||action==='radius')drawer.stop=1;
  }
  (collectActions[action]||actions[action])(Number(id),k===undefined?undefined:Number(k),shops.find(r=>r.id===Number(id)));
});
main.addEventListener('input',e=>{
  if(e.target.id==='query'){state.query=e.target.value;results();}
});
go(inTrial||location.hash==='#add'?1:0);
if(!saved&&!keys.length&&!unavailable&&!location.hash&&!localStorage.getItem('aftertaste.rc9b.welcomed')){
  sheet('回味 2.0 · 候选版','<p>旧版和体验版的收藏仍在原处。选择一份最新的完整备份导入，两份资料不会自动合并。</p>'+
    button('从 2.0 体验版恢复','backup2','solid full')+
    button('旧版 JSON · 迁移预览','backup','light full')+
    '<p class="sub">建议先添加到主屏幕，再从主屏幕打开并恢复。默认只保存在本机，可选连接 Dot。</p>',
    button('从空食单开始','startEmpty','light full'));
}
if(location.hash==='#add'){history.replaceState(null,'',location.pathname+location.search);openCollect();}

// Photo positions and cover selection are independent until the user saves.
function movePicture(from,to){
  if(!draft||to<0||to>=draft.ids.length||to===from)return;
  draft.ids.splice(to,0,draft.ids.splice(from,1)[0]);
  photoList();
}
dialog.addEventListener('keydown',e=>{
  if(!e.target.matches('.handle'))return;
  const delta={ArrowLeft:-1,ArrowRight:1,ArrowUp:-2,ArrowDown:2}[e.key];
  if(!delta)return;
  e.preventDefault();
  const from=+e.target.parentElement.dataset.index;
  movePicture(from,from+delta);
  $('#pictures figure[data-index="'+(from+delta)+'"] .handle')?.focus();
});
dialog.addEventListener('pointerdown',e=>{
  const handle=e.target.closest('.handle');
  if(!handle||e.button!==0||!e.isPrimary)return;
  const tile=handle.parentElement,rect=tile.getBoundingClientRect();
  const id=e.pointerId;
  handle.setPointerCapture(id);
  let ghost,target,x,y,frame;
  function track(){
    if(!handle.isConnected){finish();return}
    const bounds=dialog.getBoundingClientRect();
    dialog.scrollTop+=y<bounds.top+75?-6:y>bounds.bottom-100?6:0;
    const next=document.elementFromPoint(x,y)?.closest('#pictures figure');
    if(next!==target){
      target?.classList.remove('drop');
      target=next;
      target?.classList.add('drop');
    }
    frame=requestAnimationFrame(track);
  }
  handle.onpointermove=m=>{
    if(m.pointerId!==id)return;
    x=m.clientX;y=m.clientY;
    if(!ghost){
      if(Math.hypot(x-e.clientX,y-e.clientY)<6)return;
      ghost=handle.querySelector('img').cloneNode();
      ghost.className='movingPhoto';ghost.style.width=rect.width+'px';
      dialog.append(ghost);tile.classList.add('lifting');track();
    }
    ghost.style.left=rect.left+x-e.clientX+'px';
    ghost.style.top=rect.top+y-e.clientY+'px';
  };
  function finish(m){
    if(m&&m.pointerId!==id)return;
    handle.onpointerup=handle.onpointermove=handle.onpointercancel=handle.onlostpointercapture=null;
    if(!ghost){handle.focus();return}
    cancelAnimationFrame(frame);ghost.remove();
    tile.classList.remove('lifting');target?.classList.remove('drop');
    if(m?.type!=='pointerup')return;
    const end=document.elementFromPoint(m.clientX,m.clientY)?.closest('#pictures figure');
    if(end)movePicture(+tile.dataset.index,+end.dataset.index);
  }
  handle.onpointerup=handle.onpointercancel=handle.onlostpointercapture=finish;
});
