import {configured} from '../../js/services/places.mjs';
import {validLocation} from '../../js/services/find.mjs';
import {distanceLabel,cityFor,lookupLocation,setMissingPoint} from '../../js/services/locate.mjs';

export function batchLocations({shops,sheet,dialog,esc,button,save}){
  const missing=shops.flatMap(r=>r.addresses.map((a,k)=>({r,a,k}))).filter(x=>!validLocation(x.a.location));
  const tasks=missing.filter(x=>cityFor(x.a));
  const ready=configured();
  sheet('批量匹配地图位置',`<h3>${tasks.length} 家门店可查询</h3>
    <p>只查询缺少坐标的门店。已有位置保持不变，查完可逐项核对，再一起保存。</p>
    ${missing.length>tasks.length?'<p>另有 '+(missing.length-tasks.length)+' 家门店缺少城市，请先编辑门店。</p>':''}
    ${!ready?'<p>请先设置高德地图，也可返回单独标记。</p>':''}
    <small>查询时会将店名、城市和地址关键词发给高德，使用你的查询额度。</small>
    <p role="status" id="batchStatus"></p><div id="batchRows"></div>`,
    !ready?button('设置高德地图','preferences','solid'):tasks.length?'<button id="runBatch" class="solid">开始匹配</button>':button('返回','pending','light'));
  if(!ready||!tasks.length)return;
  const status=dialog.querySelector('#batchStatus'),host=dialog.querySelector('#batchRows'),btn=dialog.querySelector('#runBatch');
  const live=()=>status.isConnected&&dialog.open;
  const results=[];
  let stopped=false;
  btn.onclick=async()=>{
    btn.textContent='停止并核对';
    btn.onclick=()=>{stopped=true;btn.disabled=true;status.textContent='正在结束本次查询…';};
    let error='';
    for(const task of tasks){
      if(!live()||stopped)break;
      status.textContent='正在匹配 '+(results.length+1)+' / '+tasks.length+' · '+task.r.name;
      try{
        const options=await lookupLocation(task.r.name,task.a,task.r.addresses);
        results.push({...task,options});
      }catch(e){error=e.message;break;}
      if(results.length<tasks.length)await new Promise(resolve=>setTimeout(resolve,350));
    }
    if(!live())return;
    // Never preselect the same POI for two branches of a restaurant.
    const chosen=new Map();
    for(const x of results){
      const hit=x.options.find(b=>b.strong);
      if(hit){
        const key=x.r.id+':'+(hit.amapId||JSON.stringify(hit.location));
        if(chosen.has(key)){hit.strong=false;chosen.get(key).strong=false;}
        chosen.set(key,hit);
      }
    }
    host.innerHTML=results.map(({r,a,options},i)=>{
      const title=esc([r.name,a.name].filter(Boolean).join(' · '));
      const street=esc([a.city,a.street].filter(Boolean).join(' · '));
      return `<section class="journalNote"><b>${title}</b><small>${street}</small>
        ${options.length?`<label>${options.some(b=>b.strong)?'匹配一致':'请核对，默认跳过'}
          <select class="full" data-result="${i}"><option value="-1">跳过</option>
          ${options.map((b,j)=>`<option value="${j}" ${b.strong?'selected':''}>${esc([b.name,b.street,distanceLabel(b)].filter(Boolean).join(' · '))}</option>`).join('')}</select></label><small class="selectedPlace"></small>`:
          '<p>未找到同城门店，已跳过</p>'}</section>`;
    }).join('');
    const selects=[...host.querySelectorAll('select')];
    const refresh=()=>{
      const picks=[],used=new Set();
      let duplicate=false;
      for(const el of selects){
        const item=results[el.dataset.result],b=item.options[el.value];
        el.closest('section').querySelector('.selectedPlace').textContent=b?[b.name,b.street,distanceLabel(b)].filter(Boolean).join(' · '):'';
        if(!b)continue;
        const key=item.r.id+':'+(b.amapId||JSON.stringify(b.location));
        if(used.has(key))duplicate=true;
        used.add(key);picks.push({...item,b});
      }
      status.textContent=(error?'查询中断 · '+error+'。':'')+'已查 '+results.length+' / '+tasks.length+' 家。'+(duplicate?'同一品牌的多个门店选了同一地点，请重新选择。':'未选择的门店保持原样。');
      btn.disabled=duplicate||!picks.length;
      btn.textContent='保存 '+picks.length+' 个位置';
      return picks;
    };
    host.onchange=refresh;
    refresh();
    if(!selects.length){
      btn.disabled=false;btn.textContent='返回未标记列表';btn.dataset.act='pending';btn.onclick=null;return;
    }
    btn.onclick=async()=>{
      const picks=refresh();
      if(btn.disabled)return;
      const updates=new Map();
      for(const {r,k,b} of picks){
        if(!shops.includes(r))return;
        if(!updates.has(r))updates.set(r,structuredClone(r));
        if(!setMissingPoint(updates.get(r).addresses[k],b))return;
      }
      btn.disabled=true;
      if(await save(updates)&&live())sheet('地图位置已更新','<p>已保存 '+picks.length+' 个位置，其他资料保持不变。</p>',button('完成','close','solid'));
      else if(live())refresh();
    };
  };
}
