import {cityFor,lookupLocation,setMissingPoint} from '../../js/services/locate.mjs';
import {configured} from '../../js/services/places.mjs';
import {cityName,validLocation} from '../../js/services/find.mjs';
import {norm,parseShare,splitName,shopId,inferCity} from '../../js/services/dianping.mjs?v=7f';
import {fromShare} from '../../js/services/branches.mjs';

const identity=a=>a.dianpingId||shopId(a.url);
const equal=(a,b)=>!!a&&!!b&&norm(a)===norm(b);
const sameLink=(a,b)=>!!(identity(a)&&identity(a)===identity(b)||a.url&&a.url===b.url);
const incompatible=(a,b)=>!!(identity(a)&&identity(b)&&identity(a)!==identity(b));
const label=a=>[a.name,a.city,a.street].filter(Boolean).join(' · ')||'未命名门店';
const fields={name:'分店名',city:'城市',district:'商圈',street:'地址',pricePerPerson:'人均',subcategory:'点评分类',dianpingRating:'点评评分',url:'点评链接'};
const present=v=>v!=null&&v!=='';
const sharedKeys=['pricePerPerson','dianpingRating','subcategory'];
// Upgrade earlier copies without losing conflicting historical values.
export function shareDefaults(shop){
  if(!shop.addresses.some(a=>sharedKeys.some(key=>key in a)))return shop;
  const last=shop.addresses.find(a=>a.id!=null&&a.id===shop.lastSupplementId);
  const next={...shop};
  for(const key of sharedKeys){
    const values=shop.addresses.map(a=>a[key]).filter(present);
    if(present(last?.[key]))next[key]=last[key];
    else if(!present(shop[key])&&values.length)next[key]=values[0];
  }
  const history=[];
  next.addresses=shop.addresses.map(a=>{
    const address={...a},original={id:a.id};
    for(const key of sharedKeys){
      if(present(a[key]))original[key]=a[key];
      delete address[key];
    }
    if(Object.keys(original).length>1)history.push(original);
    return address;
  });
  if(history.length)next.oldBranchFacts={brand:Object.fromEntries(sharedKeys.map(key=>[key,shop[key]])),history};
  return next;
}
function valueOf(shop,address,key){
  return sharedKeys.includes(key)?shop[key]:address?.[key];
}
export function identify(text,shops){
  const f=parseShare(text);
  if(f.urls.length!==1)throw Error(f.urls.length?'一次请只粘贴一家门店的分享。':'没有找到大众点评链接，请复制完整分享内容。');
  f.city=inferCity(f,shops);
  const entry=fromShare(f),exact=[],likely=[],brands=[];
  for(const shop of shops){
    const matches=name=>equal(splitName(name||'')[0],f.name);
    const brand=matches(shop.name)||shop.addresses.some(a=>matches(a.name));
    if(brand)brands.push(shop);
    shop.addresses.forEach((a,k)=>{
      if(sameLink(a,entry))exact.push({shop,k});
      if(!brand||incompatible(a,entry)||a.city&&entry.city&&!equal(cityName(a.city),cityName(entry.city)))return;
      const branch=splitName(a.name||'')[1]||a.name;
      if(equal(a.street,entry.street)||equal(branch,entry.name))likely.push({shop,k});
    });
  }
  return {text,f,entry,exact,likely,brands};
}

export function changes(shop,k,entry){
  const old=shop.addresses[k]||{};
  if(incompatible(old,entry))throw Error('点评编号不同，请选择其他门店或添加分店。');
  const list=[];
  for(const [key,title] of Object.entries(fields)){
    const value=entry[key];
    if(key==='city'&&cityName(old.city)===cityName(value))continue;
    if(!present(value))continue;
    if(key==='pricePerPerson'&&!Number.isFinite(value))continue;
    if(key==='url'&&old.url&&sameLink(old,entry))continue;
    const before=valueOf(shop,old,key);
    if(key==='name'&&old.name)continue;
    if(present(before)&&String(before).trim()===String(value).trim())continue;
    list.push({key,title,value,before,conflict:present(before)});
  }
  return list;
}

export function applyChanges(shop,k,entry,accepted,newId){
  const next=structuredClone(shareDefaults(shop));
  if(k===-1)next.addresses.push({id:newId,name:'',city:'',district:'',street:'',location:null,links:[]});
  const index=k===-1?next.addresses.length-1:k;
  const a=next.addresses[index];
  if(!a||shop.addresses.some((other,i)=>i!==index&&sameLink(other,entry)))throw Error('该链接已属于另一家门店。');
  for(const c of changes(next,k,entry)){
    if(c.conflict&&!accepted.has(c.key))continue;
    if(sharedKeys.includes(c.key))next[c.key]=c.value;
    else a[c.key]=c.value;
    if(c.key==='url')a.dianpingId=entry.dianpingId||null;
  }
  next.lastSupplementId=a.id;
  return {next,index};
}
export function supplement(ctx,target,text='',preferred){
  const {shops,dialog,sheet,esc,detail,openCollect,replaceShop}=ctx;
  const $=q=>dialog.querySelector(q);
  const back=()=>target?detail(target,preferred):dialog.close();
  const on=(id,fn)=>{const el=$('#'+id);if(el)el.onclick=fn};
  const btn=(id,title,cls='light')=>`<button type="button" class="${cls}" id="${id}">${title}</button>`;
  let m;
  function input(error=''){
    sheet('从大众点评补充资料',`${target?'<h3>'+esc(target.name)+'</h3>':''}
      <p>粘贴包含店名、人均、地址和链接的整段分享。只有链接时无法读取网页详情。</p>
      <textarea id="dpText" rows="5" placeholder="长按粘贴大众点评分享"></textarea>
      <small id="dpError" role="status">${esc(error)}</small>${btn('dpPaste','读取剪贴板','accent full')}`,
      btn('dpBack','返回')+btn('dpCheck','核对资料','solid'));
    const area=$('#dpText');
    area.value=text;
    on('dpBack',back);
    on('dpCheck',()=>check(area.value));
    on('dpPaste',async()=>{
      try{
        const raw=await navigator.clipboard.readText();
        if(area.isConnected&&dialog.open)check(raw);
      }catch{if(area.isConnected){$('#dpError').textContent='请长按输入框，选择粘贴。';area.focus()}}
    });
  }
  function check(raw){
    text=raw.trim();
    try{m=identify(text,shops)}catch(err){return input(err.message)}
    const {exact,likely,brands}=m;
    const hits=exact.length?exact:likely;
    if(hits.length===1&&(!target||target===hits[0].shop))return preview(hits[0].shop,hits[0].k);
    if(exact.length)return pick();
    if(target||brands.length===1)return doors(target||brands[0]);
    pick();
  }
  const source=()=>`<div class="dpSource"><small>点评分享</small><h3>${esc([m.f.name,m.f.branch].filter(Boolean).join(' · ')||'仅链接')}</h3><small>${esc(m.entry.street||m.f.url)}</small></div>`;
  function pick(){
    const {exact,brands}=m;
    const candidates=exact.length?[...new Set(exact.map(x=>x.shop))]:[...brands,...shops.filter(s=>!brands.includes(s))];
    sheet('选择已有餐厅',source()+`<p>${exact.length?'此链接已绑定以下餐厅，仅可补全对应门店。':brands.length?'有同名餐厅，请核对门店。':'没有精确匹配，可搜索旧店名或另存新餐厅。'}</p>
      <input id="dpSearch" type="search" placeholder="搜索餐厅或地址"><div id="dpMatches"></div>`,
      btn('dpBack','重新粘贴')+(!exact.length?btn('dpNew','收藏新餐厅','solid'):''));
    const list=$('#dpMatches');
    const filter=()=>{
      const q=norm($('#dpSearch').value);
      list.innerHTML=candidates.map((s,i)=>norm([s.name,...s.addresses.map(label)].join(' ')).includes(q)?
        btn('shop'+i,esc(s.name)+'<small>'+esc(s.addresses.map(label).slice(0,2).join(' / ')||'无地址')+'</small>','dpOption choice light'):'').join('')||'<p>未找到餐厅</p>';
    };
    $('#dpSearch').oninput=filter;filter();
    list.onclick=e=>{const b=e.target.closest('button');if(b)doors(candidates[+b.id.slice(4)])};
    on('dpBack',()=>input());
    on('dpNew',()=>openCollect(null,null,text));
  }
  function doors(shop){
    const {entry,exact}=m;
    const eligible=i=>exact.length?exact.some(x=>x.shop===shop&&x.k===i):!incompatible(shop.addresses[i],entry);
    sheet('选择要补全的门店',source()+`<h3>${esc(shop.name)}</h3><p>请核对门店。不同分店的链接和地址分开保存。</p>`+
      shop.addresses.map((a,i)=>eligible(i)?btn('door'+i,esc(label(a))+(target===shop&&preferred===i?' · 当前门店':''),'choice light'):
      '<p class="sub">'+esc(label(a))+' · 已绑定其他链接</p>').join('')+
      (!exact.length?btn('dpAdd',shop.addresses.length?'＋ 作为新分店添加':'补充首个门店','solid full'):''),
      btn('dpBack','重新粘贴')+(!target?btn('dpOther','选择餐厅'):''));
    shop.addresses.forEach((a,i)=>{if(eligible(i))on('door'+i,()=>preview(shop,i))});
    on('dpAdd',()=>preview(shop,-1));
    on('dpBack',()=>input());
    on('dpOther',pick);
  }
  function preview(shop,k){
    const {entry,exact}=m;
    const list=changes(shop,k,entry), conflicts=list.filter(c=>c.conflict);
    const canLocate=configured()&&!validLocation(shop.addresses[k]?.location)&&!!cityFor({...entry,...shop.addresses[k],city:shop.addresses[k]?.city||entry.city});
    const added=list.filter(c=>!c.conflict);
    const desc=k===-1?'新增门店':label(shop.addresses[k]);
    const warning=target===shop&&preferred>=0&&k>=0&&preferred!==k?'<p class="accent">分享匹配到另一家分店，请核对保存目标。</p>':'';
    const format=(c,v)=>c.key==='url'?'<details><summary>查看链接</summary>'+esc(v)+'</details>':esc(c.key==='pricePerPerson'?'¥'+v+'/人':v);
    const other=['dianpingRating','pricePerPerson','subcategory','district'].filter(key=>!list.some(c=>c.key===key));
    const missing=other.some(key=>!present(entry[key]));
    const summary=other.map(key=>{
      const old=valueOf(shop,shop.addresses[k],key);
      const value=present(entry[key])?entry[key]:old;
      const status=present(entry[key])?'已一致':present(old)?'未识别 · 保留原值':'未识别';
      return `<div class="dpField"><b>${fields[key]}</b><div>${present(value)?format({key},value)+' · ':''}<small>${status}</small></div></div>`;
    }).join('');
    sheet('确认更新',source()+`<small>保存到${exact.length?' · 点评链接匹配':''}</small><h2>${esc(shop.name)}</h2><p>${esc(desc)}</p>${warning}
      ${shop.addresses.length+(k<0?1:0)>1?'<p class="sub">人均、点评评分和点评分类更新整个品牌。地址、商圈和链接只更新所选门店。</p>':''}
      ${added.length?'<h3>补充 '+added.length+' 项</h3>':''}
      ${added.map(c=>`<div class="dpField"><b>${c.title}</b><div>${format(c,c.value)}</div></div>`).join('')}
      ${conflicts.length?'<h3>有差异 · 勾选才更新</h3>':''}
      ${conflicts.map(c=>`<label class="dpDiff"><input type="checkbox" value="${c.key}"><span>${c.title} · 原有 ${format(c,c.before)}<br>改为 ${format(c,c.value)}</span></label>`).join('')}
      ${summary}
      ${!list.length&&!canLocate?'<p>已识别的资料与这家门店一致，无需重复保存。</p>':''}
      <details><summary>查看粘贴原文</summary><p style="white-space:pre-wrap;overflow-wrap:anywhere">${esc(m.text)}</p></details>
      ${missing?'<small>未识别项不会覆盖原值。可展开原文核对。</small>':''}
      ${canLocate?'<p>保存时会用高德匹配地图位置，仅采用明确匹配的结果。</p>':''}
      <p class="sub">保留我的分类、评价、笔记、照片和原定位。地址变更后请核对地图位置。</p>
      <p role="status" id="dpLocation"></p>${btn('dpAgain','重新粘贴','accent full')}`,
      btn('dpBack',exact.length?'返回':'换门店')+(list.length||canLocate?btn('dpSave',k<0?'确认添加':'确认更新','solid'):btn('dpExisting','查看该门店','solid')));
    on('dpBack',()=>exact.length?back():doors(shop));on('dpAgain',()=>input());
    if(!list.length&&!canLocate)return on('dpExisting',()=>detail(shop,k));
    const save=$('#dpSave');
    const selected=()=>new Set([...dialog.querySelectorAll('.dpDiff input:checked')].map(x=>x.value));
    const refresh=()=>{
      const n=added.length+selected().size;
      save.disabled=!n&&!canLocate;
      save.textContent=k<0?'确认添加':n?'补全 '+n+' 项':canLocate?'匹配地图位置':'请选择更新项';
    };
    dialog.oninput=refresh;refresh();
    on('dpSave',async()=>{
      if(save.disabled||!shops.includes(shop))return;
      save.disabled=true;
      const accepted=selected();
      const {next,index}=applyChanges(shop,k,entry,accepted,k<0?Utils.uuid():null);
      const address=next.addresses[index];
      let result=validLocation(address.location)?'已保留原地图位置':'未标记地图位置';
      if(canLocate&&cityFor(address)){
        save.textContent='正在匹配位置…';
        $('.content').inert=true;
        $('#dpBack').disabled=true;
        try{
          const options=await lookupLocation(next.name,address,next.addresses);
          const matched=setMissingPoint(address,options.find(b=>b.strong));
          if(!matched)ctx.locationHints.set(address,{options});
          result=matched?(address.locationSource==='door'?'已按门牌定位 · 楼栋位置':'已匹配地图位置'):'地址已保存';
        }catch(e){result='位置匹配失败 · '+e.message;}
        if(!save.isConnected||!dialog.open||!shops.includes(shop))return;
        $('.content').inert=false;
        $('#dpBack').disabled=false;
        if(!added.length&&!accepted.size&&!validLocation(address.location)){
          refresh();
          save.textContent='重试匹配';
          const host=$('#dpLocation');
          host.replaceChildren();
          const hint=ctx.locationHints.get(address);
          if(hint){
            ctx.locationHints.set(shop.addresses[k],hint);
            ctx.locationChoices(host,shop,k);
          }else host.textContent=result;
          return;
        }
      }
      if(!await replaceShop(next)){save.disabled=false;return}
      const saved=await ctx.readSaved(shop.id).catch(()=>null);
      const stored=saved?.addresses.find(a=>a.id===next.addresses[index].id);
      const applied=list.filter(c=>!c.conflict||accepted.has(c.key));
      if(!stored||applied.some(c=>valueOf(saved,stored,c.key)!==c.value)){
        sheet('未能核实保存结果','<p>请刷新页面核对门店资料，避免重复添加。</p>');
        return;
      }
      const kept=conflicts.filter(c=>!accepted.has(c.key));
      const receipt=applied.map(c=>'<div class="dpField"><b>'+c.title+'</b><div>'+format(c,valueOf(saved,stored,c.key))+'</div></div>').join('')+
        kept.map(c=>'<p class="sub">未勾选，保留原'+c.title+' '+format(c,c.before)+'</p>').join('');
      sheet(k<0?'已添加门店':'资料已更新',`<h2>${esc(next.name)}</h2><p>${esc(label(stored))}</p><p>${esc(result)}</p>${receipt}`+
        btn('dpDone','完成','accent full'),btn('dpUndo','撤销')+btn('dpView','查看档案','solid'));
      ctx.locationChoices($('#dpDone').parentElement,next,index);
      on('dpView',()=>detail(next,index));
      on('dpDone',()=>target?detail(next,index):dialog.close());
      on('dpUndo',async()=>{
        const undo=$('#dpUndo');undo.disabled=true;
        if(shops.includes(next)&&await replaceShop(shop))back();else undo.disabled=false;
      });
    });
  }
  if(text)check(text);else input();
}
