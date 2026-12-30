import {defaults,plan,watched,batchSize,discoverRows,duplicate} from '../../js/services/discovery.mjs';
import {cityName} from '../../js/services/find.mjs';
import {configured,search} from '../../js/services/places.mjs';

export function discoveryPanel({model,dialog,sheet,esc,commit,settings}){
  const shops=model.shops;
  let prefs=structuredClone(model.discovery||defaults());
  let queue=[],found=[],extra=[],checked=0,running=false,stop=false,error='',recorded=false;
  const action=(text,key,style='accent',disabled=false)=>
    '<button type="button" data-discover="'+key+'" class="'+style+'" '+(disabled?'disabled':'')+'>'+text+'</button>';
  sheet('发现新分店','<div id="discovery"></div>',' ');
  dialog.classList.add('filterPanel');
  const root=dialog.querySelector('#discovery'),footer=dialog.querySelector('footer');
  const live=()=>root.isConnected&&dialog.open;
  const date=at=>new Date(at).toLocaleDateString('zh-CN');
  const line=(title,key)=>action(title+' ›',key,'full between');
  const label=a=>esc([a.city,a.street].filter(Boolean).join(' · '));
  function draw(body,buttons,keep=false){
    if(!live())return;
    root.innerHTML=body;
    footer.innerHTML=buttons;
    if(!keep)root.parentElement.scrollTop=0;
  }
  async function save(next,changes=[]){
    if(!live()||!await commit(next,changes))return false;
    prefs=structuredClone(next);
    return live();
  }
  function home(){
    const {tasks,missing}=plan(shops,prefs),last=prefs.history[0];
    const brands=new Set(tasks.map(t=>t.shop.id)).size;
    draw(`<section class="scanIntro"><small>${last?'上次检查 · '+date(last.at)+(last.complete?'':' · 未完成'):'首次检查'}</small>
      <h2>${brands} 个品牌 · ${tasks.length} 组查询</h2>
      <p>查找高德上还没收藏的门店，不一定是最近开业。</p>
      <small>每个品牌在每座城市先查一页，最多 20 条。每批最多 ${batchSize} 次查询，翻页由你决定。</small></section>
      ${!tasks.length?'<p>默认检查有两家及以上门店的品牌。可在检查范围中加入单店。</p>':''}
      ${missing.length?'<p class="sub">'+missing.length+' 个品牌缺少城市，请补充城市或设置额外城市。</p>':''}
      <div class="block">${line('检查范围 · '+(prefs.cities.length?'另查 '+esc(prefs.cities.join('、')):'已有城市'),'scope')}
      ${line('已忽略 · '+prefs.ignored.length+' 家','ignored')}</div>
      <label class="row"><input type="checkbox" id="monthly" ${prefs.monthly?'checked':''}>每 30 天提醒我检查</label>
      <small>到期后在「我的」显示提醒，不会自动查询。</small>
      ${prefs.history.length?'<h3>最近检查</h3>'+prefs.history.map(h=>'<p class="sub">'+date(h.at)+' · 已查 '+h.checked+' 组 · 发现 '+h.found+' 家'+(h.complete?'':' · 未完成')+'</p>').join(''):''}
      ${configured()?'':'<p>检查需要高德地图，请先设置 Key。</p>'}`,
      configured()?action('开始检查','start','solid',!tasks.length):action('设置高德地图','settings','solid'));
  }
  function scope(){
    draw(`<label>额外城市<input id="extraCities" placeholder="例如 深圳、珠海" value="${esc(prefs.cities.join('、'))}"></label>
      <small>除各品牌已有城市外，所有勾选品牌也会查询这些城市。</small>
      <div class="row between"><h3>检查品牌</h3>${action('恢复默认','reset')}</div>
      ${shops.map((r,i)=>'<label class="row"><input type="checkbox" data-watch="'+i+'" '+(watched(r,prefs)?'checked':'')+'><span class="grow">'+esc(r.name)+'</span><small>'+r.addresses.length+' 家</small></label>').join('')||'<p>先收藏一家餐厅</p>'}`,
      action('返回','home','light')+action('保存范围','saveScope','solid'));
  }
  function ignored(keep=false){
    draw('<small>忽略的门店不会再次推荐。恢复后，下次检查会重新匹配。</small>'+
      (prefs.ignored.map((a,i)=>'<div class="poi"><div class="grow"><b>'+esc(shops.find(r=>r.id===a.shopId)?.name||'原品牌')+' · '+esc(a.name)+'</b><small>'+label(a)+'</small></div>'+action('恢复','restore:'+i)+'</div>').join('')||'<p>没有已忽略的门店</p>'),action('返回','home','light'),keep);
  }
  function refresh(){
    const count=found.filter(x=>x.selected).length;
    footer.innerHTML=action('返回','home','light')+action('确认添加 '+count+' 家','add','solid',!count);
  }
  function results(keep=false){
    const groups=new Map();
    found.forEach(({shop,a,selected},i)=>{
      if(!groups.has(shop))groups.set(shop,[]);
      groups.get(shop).push(`<div class="poi"><label class="row"><input type="checkbox" data-hit="${i}" ${selected?'checked':''}>
        <span class="grow">${esc(a.name)}<small>${label(a)}</small>${a.uncertain?'<small class="accent">请单独核对</small>':''}</span></label>
        ${action('忽略','ignore:'+i,'sub')}</div>`);
    });
    draw(`<h2>发现 ${found.length} 家未收藏门店</h2><small>已查 ${checked} 组 · 添加后与原品牌共享评价和笔记</small>
      ${error?'<p role="alert">'+esc(error)+'</p>':''}
      ${queue.length?action('继续检查 · 剩余 '+queue.length+' 组','run','light full'):''}
      ${extra.length?action('查下一页 · '+extra.length+' 组可翻页','more','light full'):''}
      ${found.length?'<div class="row between">'+action('全选明确匹配','select')+action('清空','clear','sub')+'</div>':''}
      ${[...groups].map(([shop,rows])=>'<h3>'+esc(shop.name)+' · '+rows.length+' 家</h3>'+rows.join('')).join('')}`,'',keep);
    refresh();
  }
  async function run(paging=false){
    if(running)return;
    running=true;stop=false;error='';
    const pending=paging?extra:queue,limit=Math.min(batchSize,pending.length);
    draw('<h2>正在检查门店</h2><progress class="full" max="'+limit+'" value="0"></progress><p role="status"></p>',action('停止并查看结果','stop','light'));
    let pages=0;
    for(;pages<limit&&!stop&&live();pages++){
      const task=pending[0];
      root.querySelector('p').textContent=(pages+1)+' / '+limit+' · '+task.city+' · '+task.shop.name;
      try{
        const result=await search(task.shop.name,task.city,task.page);
        if(!live())return;
        discoverRows(task,result.rows,shops,prefs.ignored,found);
        pending.shift();
        if(!paging)checked++;
        if(result.more&&result.rows.length)extra.push({...task,page:task.page+1});
        root.querySelector('progress').value=pages+1;
      }catch(e){error=e.message+'。检查已暂停。';break;}
    }
    if(!live())return;
    running=false;
    if(pages){
      const next=structuredClone(prefs);
      if(recorded)next.history.shift();
      next.history.unshift({at:Date.now(),checked,found:found.length,complete:!queue.length});
      next.history.length=Math.min(6,next.history.length);
      if(await save(next))recorded=true;
    }
    if(live())results();
  }
  async function handle(key,i){
    const next=structuredClone(prefs);
    switch(key){
      case 'home':return home();
      case 'settings':return settings();
      case 'scope':return scope();
      case 'reset':
        root.querySelector('#extraCities').value='';
        root.querySelectorAll('[data-watch]').forEach((el,j)=>el.checked=shops[j].addresses.length>=2);
        return;
      case 'saveScope':
        next.cities=[...new Set(root.querySelector('#extraCities').value.split(/[、，,\s]+/).map(cityName).filter(Boolean))];
        next.include=[];next.exclude=[];
        root.querySelectorAll('[data-watch]').forEach((el,j)=>{
          if(el.checked!==(shops[j].addresses.length>=2))next[el.checked?'include':'exclude'].push(shops[j].id);
        });
        if(await save(next))home();
        return;
      case 'ignored':return ignored();
      case 'restore':
        next.ignored.splice(i,1);
        if(await save(next))ignored(true);
        return;
      case 'start':
        queue=plan(shops,prefs).tasks;found=[];extra=[];checked=0;recorded=false;
        return run();
      case 'run':return run();
      case 'more':return run(true);
      case 'stop':stop=true;footer.textContent='正在结束本次查询…';return;
      case 'select':case 'clear':
        for(const x of found)x.selected=key==='select'&&!x.a.uncertain;
        return results(true);
      case 'ignore':{
        const {shop,a}=found[i];
        next.ignored.push({shopId:shop.id,name:a.name,street:a.street||'',city:a.city,amapId:String(a.amapId||'')});
        if(await save(next)){found.splice(i,1);results(true);}
        return;
      }
      case 'add':{
        const changes=new Map();
        for(const {shop,a,selected} of found){
          if(!selected)continue;
          const copy=changes.get(shop)||{...shop,addresses:shop.addresses.slice()};
          if(duplicate(copy.addresses,a,shop.name))continue;
          copy.addresses.push({...a,id:crypto.randomUUID?.()??Utils.uuid()});
          changes.set(shop,copy);
        }
        const count=found.filter(x=>x.selected).length;
        if(await save(next,[...changes.values()])){
          found=found.filter(x=>!x.selected);
          error='已添加 '+count+' 家门店';
          results();
        }
      }
    }
  }
  root.onclick=footer.onclick=e=>{
    const btn=e.target.closest('[data-discover]');
    if(btn){const [key,i]=btn.dataset.discover.split(':');handle(key,Number(i));}
  };
  root.onchange=async e=>{
    if(e.target.id==='monthly'){
      if(!await save({...prefs,monthly:e.target.checked}))e.target.checked=prefs.monthly;
    }else if(e.target.dataset.hit!==undefined){
      found[+e.target.dataset.hit].selected=e.target.checked;refresh();
    }
  };
  home();
}
