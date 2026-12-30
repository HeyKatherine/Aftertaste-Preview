import {snapshot,summary,pack,unpack,fingerprint} from '../../js/data/backup.mjs';
import {repairPhotos,restoreCopy,loadTrial} from '../../js/data/trial.mjs?v=8';
const size=n=>n<1048576?Math.ceil(n/1024)+' KB':(n/1048576).toFixed(1)+' MB';
const date=t=>new Date(t).toLocaleString('zh-CN',{hour12:false});
const recordKey=key=>'aftertaste.rc9b.backup.'+(key||'original');
function last(key){
  try{return JSON.parse(localStorage.getItem(recordKey(key)))||{}}catch{return {}}
}
export function backupHint(key){
  const t=last(key).full;
  return !t?'尚未确认完整备份':'上次确认完整备份 · '+date(t);
}
function totals(m){
  const s=summary(m);
  return '<div class="bkStats">'+[[s.shops,'餐厅'],[s.addresses,'地址'],[s.photos,'照片'],[s.visits,'到访'],[s.wishes,'心愿'],[s.removed,'已移出']].map(([n,t])=>'<span><b>'+n+'</b>'+t+'</span>').join('')+'</div>';
}
async function marks(m){
  const rows={};
  for(const r of [...m.shops,...m.removed])rows[r.id]=await fingerprint(r);
  return rows;
}
const btn=(id,t,cls='light')=>'<button type="button" id="'+id+'" class="'+cls+'">'+t+'</button>';
export function backupPanel({model,key,title,read,hasRecent,exportSettings,restoreSettings,checkCurrent,switchLibrary,sheet,dialog,esc,render}){
  const $=sel=>dialog.querySelector(sel);
  let download;
  const release=()=>{if(download){URL.revokeObjectURL(download);download=null}};
  const closed=()=>{if(!dialog.open){release();if($('.bk'))dialog.replaceChildren();dialog.removeEventListener('close',closed)}};
  dialog.addEventListener('close',closed);
  function page(name,html,footer=''){
    release();
    sheet(name,'<div class="bk">'+html+'</div>',footer);
    const root=$('.bk');
    if($('#bkBack'))$('#bkBack').onclick=home;
    return ()=>dialog.open&&root.isConnected;
  }
  function error(e){
    const msg=e.name==='QuotaExceededError'?'本机空间不足，请先腾出空间。':e.name==='ConstraintError'?'此备份已恢复，请返回核对已有副本。':e.message;
    page('未完成','<p>'+esc(msg||'读取或写入失败')+'</p><small>当前收藏库未被替换。</small>',btn('bkBack','返回备份与恢复'));
  }
  const current=()=>({removed:[],wishes:[],...model});
  function home(){
    const m=current(), previous=last(key);
    const live=page('备份与恢复','<section><small>当前收藏库</small><h2>'+esc(title)+'</h2>'+totals(m)+
      '<p>'+esc(backupHint(key))+'</p><small id="bkChanges"></small>'+
      (previous.text?'<small>轻量备份 · '+date(previous.text)+'</small>':'')+
      '<small id="bkSpace"></small></section><h3>备份当前收藏库</h3>'+
      (hasRecent?'<label><input id="bkPlaces" type="checkbox"> 包含最近使用的地点及坐标（最多 3 个）</label>':'')+
      btn('bkFull','完整备份 · 含照片','solid full')+btn('bkText','轻量备份 · 不含照片','light full')+
      '<p class="sub">两种备份均包含分店、检查范围与提醒、最近六次检查记录、忽略名单、笔记、到访、回收站、分类记忆、城市纠正、外观、默认范围、优先城市及剪贴板开关。不含地图密钥、剪贴板内容和系统权限。文件未加密，请妥善保存。</p>'+
      '<h3>从 2.0 文件恢复</h3>'+btn('bkPick','选择备份文件','light full')+
      '<input type="file" id="bkFile" hidden><small>先核对，再新建副本，不会覆盖当前库。旧版 JSON 请使用「旧版备份迁移」。</small>');
    $('#bkFull').onclick=()=>prepare(false);
    $('#bkText').onclick=()=>prepare(true);
    $('#bkPick').onclick=()=>$('#bkFile').click();
    $('#bkFile').onchange=e=>{const file=e.target.files[0];if(file)preview(file)};
    if(previous.rows)Promise.resolve().then(()=>marks(snapshot(model))).then(rows=>{
      if(!live())return;
      const n=Object.keys(rows).filter(id=>rows[id]!==previous.rows[id]).length;
      $('#bkChanges').textContent='完整备份后新增或修改 '+n+' 家餐厅'+(n&&Date.now()-previous.full>=7*86400000?' · 建议再备份一次':'');
    }).catch(()=>{});
    (async()=>{
      let bytes=0;
      for(const id of new Set([...m.shops,...m.removed].flatMap(r=>r.photos))){
        if(!live())return;
        bytes+=(await read(id))?.size||0;
      }
      const estimate=await navigator.storage?.estimate?.().catch(()=>null);
      if(live())$('#bkSpace').textContent='本库照片 '+size(bytes)+(estimate?.quota?' · 浏览器预计可用 '+size(Math.max(0,estimate.quota-estimate.usage)):'');
    })().catch(()=>{});
  }
  function working(title){
    const live=page(title,'<p id="bkProgress" role="status">正在核对餐厅和门店…</p><progress></progress><small>请保持页面打开。关闭可取消。</small>',btn('bkBack','取消'));
    return {live,progress:(i,n)=>{
      if(!live())throw Error('已取消');
      $('#bkProgress').textContent='核对照片 '+i+' / '+n;
      $('progress').max=n;$('progress').value=i;
    }};
  }
  async function prepare(light){
    const includeRecent=!!$('#bkPlaces')?.checked;
    const {live,progress}=working('准备备份');
    try{
      await checkCurrent();
      const m=snapshot(model,light), rows=light?null:await marks(m);
      const settings=exportSettings(includeRecent);
      const blob=await pack(m,light,read,progress,settings);
      await checkCurrent();
      if(!live())return;
      const name='Aftertaste-2-'+(light?'text':'full')+'-'+new Date().toISOString().replace(/[:.]/g,'-')+(light?'.json':'.atbak');
      const file=new File([blob],name,{type:blob.type});
      const share=navigator.canShare?.({files:[file]});
      page('保存备份','<section><h2>'+(light?'轻量备份 · 无照片':'完整备份 · 含照片')+'</h2>'+totals(m)+
        settingsSummary(settings)+'<p>'+name+'</p><small>'+size(file.size)+'</small></section><a class="bkDownload" download="'+name+'">下载备份文件</a>'+
        (share?btn('bkShare','分享或存储到「文件」','light full'):'')+
        '<p id="bkNote" class="sub">请在手机「文件」中确认已保存，再点下方确认。仅生成文件不会记为完成。</p>',
        btn('bkBack','返回')+btn('bkConfirm','已保存文件','solid'));
      const a=$('.bkDownload');download=URL.createObjectURL(file);a.href=download;
      const done=$('#bkConfirm');done.disabled=true;
      a.onclick=()=>{done.disabled=false};
      if(share)$('#bkShare').onclick=async()=>{
        try{await navigator.share({files:[file]});done.disabled=false}
        catch(e){if(e.name!=='AbortError'&&done.isConnected)$('#bkNote').textContent='分享不可用，请改用下载备份文件。'}
      };
      done.onclick=()=>{
        try{
          const rec=last(key);
          if(light)rec.text=Date.now();else {rec.full=Date.now();rec.rows=rows}
          localStorage.setItem(recordKey(key),JSON.stringify(rec));render();home();
        }catch{$('#bkNote').textContent='无法记录本次时间，已下载文件不受影响。'}
      };
    }catch(e){if(live())error(e)}
  }
  function settingsSummary(s){
    return s?'<small>城市纠正 '+Object.keys(s.cities).length+' 条 · 最近地点 '+(s.recent?.length||0)+' 个 · 含个人偏好</small>':
      '<small>旧版 2.0 备份未附带偏好和城市纠正，本机设置将保留。</small>';
  }
  async function preview(file){
    const {live,progress}=working('检查备份文件');
    try{
      const data=await unpack(file,progress);
      const existingKey='restore-'+data.hash;
      const repairKey=key?.startsWith(existingKey+'-')?key:existingKey;
      const existing=await loadTrial(existingKey);
      const estimate=await navigator.storage?.estimate?.().catch(()=>null);
      if(!live())return;
      const duplicate=!!existing, edited=existing?.revision>1;
      page('恢复预览','<section><small>'+(data.full?'完整备份':'轻量备份 · 无照片')+' · '+date(data.date)+'</small>'+
        '<h2>文件内容</h2>'+totals(data.model)+'<small>'+size(file.size)+' · '+data.model.categories.length+' 个分类 · 文件校验通过</small></section>'+
        settingsSummary(data.settings)+
        (data.settings&&(!duplicate||edited)?'<small>新建副本时补入缺少的城市纠正和偏好，冲突时保留本机设置。最近地点仅写入新副本。</small>'+
          (data.settings.clipboard?'<label><input id="bkClipboard" type="checkbox"> 在新副本中重新开启剪贴板识别</label>':''):'')+
        (!data.full?'<p class="accent">轻量备份不含照片，原库照片仍保留。</p>':'')+
        '<h3>当前库 · '+esc(title)+'</h3>'+totals(current())+
        '<p>'+(duplicate?'该文件已经恢复过。'+(edited?'原恢复副本后来有修改，可另存一份文件中的原始状态。':'可直接打开已有副本，无需重复导入。'):'将创建新副本，原库保留。完成后可从「我的 → 切换食单」返回。')+'</p>'+
        (estimate?.quota-estimate?.usage<file.size?'<p class="accent">预计空间不足，建议先腾出空间。</p>':'')+
        (duplicate&&data.photos.size?btn('bkRepair','仅修复照片','light full')+
          '<small>从这份备份重新写入'+(repairKey===key?'当前':'对应的已恢复')+'副本中仍在使用的原照片。保留编辑、新增照片和封面顺序。</small>':'')+
        (edited?btn('bkAnother','仍要从文件新建副本','light full'):''),
        btn('bkBack','取消')+btn('bkRestore',duplicate?'打开已有副本':'确认恢复为新副本','solid'));
      $('#bkRestore').onclick=()=>duplicate?switchLibrary(existingKey):restore(data);
      if($('#bkRepair'))$('#bkRepair').onclick=async()=>{
        const live=page('正在修复照片','<p>请保持页面打开…</p>');
        try{
          await repairPhotos(data,repairKey);
          if(live())switchLibrary(repairKey);
        }catch(e){if(live())error(e)}
      };
      if(edited)$('#bkAnother').onclick=()=>restore(data,true);
    }catch(e){if(live())error(e)}
  }
  async function restore(data,another=false){
    const allowClipboard=!!$('#bkClipboard')?.checked;
    const live=page('正在恢复','<p>正在写入并核对新副本，请勿关闭页面。</p><progress></progress>');
    dialog.inert=true;
    try{
      const newKey=await restoreCopy(data,another,allowClipboard);
      if(data.settings){
        try{restoreSettings(data.settings,newKey)}
        catch{alert('食单已恢复，部分偏好或城市记录未写入。请检查本机存储空间和权限。')}
      }
      if(live())switchLibrary(newKey);
    }catch(e){if(live())error(e)}
    finally{dialog.inert=false}
  }
  try{home()}catch(e){error(e)}
}
