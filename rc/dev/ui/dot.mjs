import {catalog} from './dot-catalog.mjs';
import {prepareChange} from './dot-actions.mjs';
import {kinds} from './dot-fields.mjs';

async function decodeDotPhotos(photos=[]){
  return Promise.all(photos.map(async data=>{
    const bytes=Uint8Array.from(atob(data),c=>c.charCodeAt(0));
    const blob=new Blob([bytes],{type:'image/jpeg'});
    const url=URL.createObjectURL(blob);
    try{
      const img=new Image();
      img.src=url;
      await img.decode();
      if(!img.naturalWidth||Math.max(img.naturalWidth,img.naturalHeight)>1280)throw Error();
      return [Utils.uuid(),blob];
    }catch{throw Error('照片无法读取，未保存，请拒绝后重新提交。')}
    finally{URL.revokeObjectURL(url)}
  }));
}
const endpoint='https://aftertaste-dot-lab.heyheykatherine.workers.dev';
export function dotBridge({model,key,commit,sheet,dialog,esc,render}){
  const storage='aftertaste.dot.'+location.pathname.replace(/index\.html$/,'')+':'+key;
  function device(){
    try{return localStorage.getItem(storage)}catch{return null}
  }
  let timer,tail=Promise.resolve();
  const send=(path,data={},token=device())=>{
    const call=async()=>{
      if(!token||token!==device())throw Error('连接已变更，请重新打开');
      const res=await fetch(endpoint+'/api/'+path,{method:'POST',credentials:'omit',referrerPolicy:'no-referrer',
        headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
        body:JSON.stringify(data),signal:AbortSignal.timeout(18000)});
      const result=await res.json();
      if(!res.ok){
        if(res.status===410&&device()===token)localStorage.removeItem(storage);
        throw Error(result.error||'同步失败');
      }
      return result;
    };
    tail=tail.then(call,call);
    return tail;
  };
  // Foreground only. Never upload a stale tab's catalog just to keep the link alive.
  const renewed=storage+'.renewed';
  let retryAfter=0;
  async function keepPaired(){
    const token=device(),now=Date.now();
    if(!token||document.hidden||now<retryAfter)return;
    try{
      const age=now-Number(localStorage.getItem(renewed)||0);
      if(age>=0&&age<86400000)return;
      retryAfter=now+60000;
      await send('renew',{},token);
      if(device()===token)localStorage.setItem(renewed,String(now));
    }catch{/* A later foreground event can retry without interrupting local use. */}
  }
  document.addEventListener('visibilitychange',keepPaired);
  window.addEventListener('online',keepPaired);
  keepPaired();
  function sync(){
    clearTimeout(timer);
    return send('sync',{rows:catalog(model)});
  }
  function changed(){
    clearTimeout(timer);
    if(device())timer=setTimeout(()=>sync().catch(()=>{}),1500);
  }
  function open(){
    sheet('连接 Dot','<div id="dotPanel"></div>');
    dialog.classList.add('filterPanel');
    const root=dialog.querySelector('#dotPanel');
    const live=()=>root.isConnected&&dialog.open;
    const button=(text,action,cls='light full')=>'<button type="button" class="'+cls+'" data-dot="'+action+'">'+text+'</button>';
    const privacy='<p class="sub">只与配对的浏览器共享本食单的餐厅名、门店地址、分类、评价、人均、推荐菜和场景。不会上传原有笔记、照片、到访日期、坐标或密钥。</p>'+
      '<small>配对后修改会同步至独立 Cloudflare 测试库。Dot 提交的照片仅供预览，手机确认保存或拒绝后从测试库删除。未处理的配图请求 24 小时后过期。打开回味或用 Dot 查食单都会自动续期，连续 90 天未使用才会过期，断开时删除云端副本。</small>';
    const message=m=>{if(live())root.querySelector('[role=status]').textContent=m};
    function home(){
      if(!live())return;
      root.innerHTML=(device()?'<h3>已配对 · '+model.shops.length+' 家餐厅</h3>'+
        button('同步并刷新待确认','refresh','solid full')+'<p role="status"></p><div id="dotInbox"></div>'+
        button('断开并删除云端副本','disconnect','accent full')+privacy:
        '<h3>让 Dot 查食单、帮你选店</h3><p>把下方网址发给你的 Dot，请它打开并点击「获取配对码」。只输入你本人发起的配对码。</p>'+
        '<p style="overflow-wrap:anywhere">'+endpoint+'/</p>'+button('复制给 Dot 的指令','copy')+
        '<label>配对码<input id="dotCode" autocomplete="off" autocapitalize="characters" placeholder="12 位配对码"></label>'+
        privacy+button('配对并同步 '+model.shops.length+' 家餐厅','pair','solid full')+'<p role="status"></p>');
    }
    let requests=[];
    async function refresh(previous){
      message('正在同步…');
      const {synced}=previous||await sync();
      const {pending}=await send('inbox');
      if(!live())return;
      requests=pending;
      message(new Date(synced).toLocaleString('zh-CN')+' 已同步 · '+pending.length+' 条待确认');
      root.querySelector('#dotInbox').innerHTML=pending.map((p,i)=>{
        const applied=model.dotReceipts?.includes(p.uid);
        let valid=true,detail;
        try{detail=prepareChange(model,p,Utils.todayISO()).description}
        catch(e){valid=false;detail=e.message}
        return '<div class="block"><b>'+esc(kinds[p.kind]||'请求')+' · '+esc(p.name)+'</b>'+
          '<p style="white-space:pre-wrap">'+esc(applied?'已在本机保存，等待回执':detail||'加入想去')+'</p>'+
          (p.photos?'<div class="row" style="overflow:auto">'+p.photos.map((data,j)=>'<img style="width:30%;height:108px;object-fit:contain" alt="待确认照片 '+(j+1)+'" src="data:image/jpeg;base64,'+esc(data)+'">').join('')+'</div><small>请在 '+esc(new Date(p.photoExpiry).toLocaleString('zh-CN'))+' 前处理</small>':'')+
          '<div class="row">'+(applied?'':button('拒绝','reject:'+i,'sub grow'))+
          (valid||applied?button(applied?'重发回执':'确认写入','accept:'+i,'solid grow'):'')+'</div></div>';
      }).join('');
    }
    async function handle(action,index){
      if(action==='copy'){
        const text='请用你的浏览器打开 '+endpoint+'/ ，点击获取配对码并告诉我。配对后请保留这个浏览器，在我要求时帮我查回味食单、挑选餐厅或提交更改，所有更改都要等我在手机确认。';
        try{await navigator.clipboard.writeText(text);message('已复制')}catch{message(text)}
      }
      if(action==='pair'){
        const code=root.querySelector('input').value.toUpperCase().replace(/[\s-]/g,'');
        if(!/^[A-F0-9]{12}$/.test(code))throw Error('请检查 12 位配对码');
        if(device())throw Error('已配对，请重新打开');
        const token=crypto.randomUUID();
        localStorage.setItem(storage,token);
        message('正在配对…');
        await send('pair',{code,rows:catalog(model)},token);
        home();message('已配对并同步，告诉 Dot 可以打开食单了。');
        render();
      }
      if(action==='refresh')await refresh();
      if(action==='disconnect'){
        if(!confirm('删除云端食单和待确认内容？本机食单不受影响。'))return;
        clearTimeout(timer);await send('disconnect');localStorage.removeItem(storage);
        home();render();message('连接已断开');
      }
      if(action==='accept'||action==='reject'){
        const p=requests[index],accepted=action==='accept';
        message('正在核对请求…');
        const {pending}=await send('inbox');
        if(!live())return;
        if(!pending.some(q=>q.uid===p.uid))throw Error('请求已失效，请刷新');
        if(!accepted&&model.dotReceipts?.includes(p.uid))throw Error('已在本机保存，请刷新并重发回执');
        if(accepted&&!model.dotReceipts?.includes(p.uid)){
          const entries=await decodeDotPhotos(p.photos);
          if(!live())return;
          const {next}=prepareChange(model,p,Utils.todayISO(),entries.map(([id])=>id));
          if(!await commit(next,p.uid,entries))throw Error('写入失败，请重试');
          message('本机已保存，正在同步回执…');
        }
        if(accepted)clearTimeout(timer);
        const synced=await send('resolve',{uid:p.uid,accepted,photoCount:p.photos?.length,rows:accepted?catalog(model):undefined});
        await refresh(synced);
      }
    }
    async function work(fn){
      root.inert=true;
      try{await fn()}catch(e){
        if(live()&&!device()){home();render()}
        const saved=requests.some(p=>model.dotReceipts?.includes(p.uid));
        message((saved?'本机已写入，请刷新并重发回执。':'未完成，请刷新或重试。')+e.message);
      }finally{root.inert=false}
    }
    root.onclick=e=>{
      const btn=e.target.closest('[data-dot]');
      if(btn&&!root.inert){const [action,i]=btn.dataset.dot.split(':');work(()=>handle(action,+i));}
    };
    home();
    if(device())work(refresh);
  }
  return {open,changed};
}
