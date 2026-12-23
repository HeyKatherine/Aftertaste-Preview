import {norm,parseShare,categoryFor,inferCity} from '../../js/services/dianping.mjs';
import {fromShare,sameAddress,combine,candidate,exactMatch} from '../../js/services/branches.mjs';
import {configured,search} from '../../js/services/places.mjs';

const demo='示例茶室（广州公园店）,★★★★,\n¥21/人,越秀,茶饮果汁,\n公园路1号,\nhttps://m.dianping.com/shopinfo/example?cityid=4';
const $=s=>document.querySelector(s);
const val=id=>$('#'+id).value.trim();
const input=(id,title,extra='')=>`<label class="grow">${title}<input id="${id}" ${extra}></label>`;
export function collect(ctx,target,editing,raw=''){
  const {sheet,esc,button,shops,model,commit}=ctx;
  const mapReady=configured();
  const footer=button('存入想去','submit','solid');
  sheet(editing?'编辑门店':target?'添加分店 · '+esc(target.name):'收藏餐厅',`
    <textarea rows="2" id="share" placeholder="长按粘贴整段大众点评分享，或直接填店名"></textarea>
    <div class="row between">${button('粘贴分享','paste','accent')}${target?'':button('试试示例','example','sub')}</div>
    <div id="links"></div><div id="lookupState" aria-live="polite"></div><div id="problem" role="status"></div>
    ${input('name','餐厅名称',target?'readonly':'placeholder="只填店名也可以"')}
    <div id="splitHint"></div><div id="dupes"></div>
    <div class="row">${input('branch','分店名称','placeholder="可选"')}<div class="city">${input('city','城市','placeholder="如 广州"')}</div></div>
    ${input('street','详细地址','placeholder="可稍后补充"')}
    <div class="row">${input('district','商圈')}${input('price','人均 ¥','type="number" min="0" step=".01"')}${input('stars','点评评分')}</div>
    <div class="row">${input('subcategory','点评分类')}<label class="grow">我的分类<select id="category"><option value="">待分类</option>
      ${model.categories.map(c=>'<option>'+esc(c)+'</option>').join('')}</select></label></div>
    <label id="rememberLine" hidden><input type="checkbox" id="remember" checked> 下次遇到这个细分类时沿用我的选择</label>
    <h3>定位和其他分店</h3>
    ${mapReady?'<p class="sub">按城市查询高德。自动匹配结果可取消，其他分店勾选后才保存。</p>'+button('搜索同城门店','lookup','light full'):
      '<p class="sub">未配置高德。可直接保存文字地址，或粘贴其他门店的点评分享。自动搜索请到「我的 → 地图和剪贴板」设置。</p>'}
    <div id="candidates"></div><div id="bottomError" role="alert"></div>`,footer);
  const panel=$('#share');
  let generation=0,timer,options=[],chosen=new Set(),current=-1,more=false,page=0,busy=false;
  let link=editing?.url||'',selected=target?.id,locked=false;
  const live=()=>panel.isConnected && $('dialog').open;
  const message=text=>{$('#problem').textContent=text;$('#bottomError').textContent=text;};
  const fields=()=>Object.fromEntries(['name','branch','city','street','district','price','stars','subcategory'].map(k=>[k,val(k)]));
  const entry=()=>fromShare({...fields(),url:link});
  const targetRow=()=>shops.find(r=>r.id===selected);
  function invalidate(){
    generation++;clearTimeout(timer);options=[];chosen.clear();current=-1;more=false;page=0;busy=false;
    $('#candidates').replaceChildren();
    $('#lookupState').innerHTML=mapReady?'':button('高德未配置 · 可先存文字地址','jump','sub');
  }
  function update(){
    const address=entry();
    const match=shops.find(r=>r.addresses.some(a=>link&&(a.url===link||address.dianpingId&&a.dianpingId===address.dianpingId)));
    const candidates=shops.filter(r=>norm(r.name)===norm(val('name')));
    if(!target){
      if(match)selected=match.id;
      else if(!locked||!candidates.some(r=>r.id===selected)&&selected!==null)selected=candidates[0]?.id;
    }
    const existing=targetRow();
    const duplicate=existing?.addresses.find(a=>sameAddress(a,address));
    const warn=existing?.myRating==='踩雷'?' · 曾经踩雷':'';
    const conflict=match&&target&&match.id!==target.id;
    const incoming=target&&parseShare(val('share')).name;
    const different=incoming&&norm(incoming)!==norm(target.name);
    const info=conflict?'此链接已属于「'+match.name+'」，请核对。':
      duplicate&&!editing?'已有门店 · 将查看或补全缺失资料'+warn:
      existing?'追加到「'+existing.name+'」'+warn+'，保留原评价。':'';
    $('#dupes').innerHTML=(info?'<p class="accent">'+esc(info)+'</p>':'')+
      (!target&&!match&&candidates.length?'<label>同名餐厅<select id="owner">'+candidates.map(r=>`<option value="${r.id}" ${r.id===selected?'selected':''}>${esc(r.name)} · ${esc(r.addresses[0]?.name||'无分店')}</option>`).join('')+
        '<option value="" '+(selected===null?'selected':'')+'>另存一家同名餐厅</option></select></label>':'');
    const btn=$('[data-act="submit"]');
    btn.disabled=!!conflict||!!different;
    if(different)message('店名不一致，请从餐厅页单独收藏，或清空分享后手填地址。');
    btn.textContent=editing?'保存修改':duplicate&&!chosen.size?'查看并补全已有门店':existing?'追加到餐厅':'存入想去';
    if(chosen.size)btn.textContent+=' · 另选 '+chosen.size+' 家';
    $('#rememberLine').hidden=!val('subcategory')||!val('category')||categoryFor(val('subcategory'),model.rules)===val('category');
  }
  function setCategory(){
    const value=categoryFor(val('subcategory'),model.rules);
    const category=Object.hasOwn(model.renames,value)?model.renames[value]:value;
    $('#category').value=model.categories.includes(category)?category:'';
  }
  function setCity(){
    const info={...fields(),url:link};
    $('#city').value=inferCity(info,shops);
  }
  function parse(){
    invalidate();message('');locked=false;
    const data=parseShare(panel.value);

    for(const k of Object.keys(fields())) $('#'+k).value=data[k]||'';
    if(target){
      $('#name').value=target.name;

    }
    link=data.url;
    setCity();
    $('#splitHint').innerHTML=data.branch&&!target?
      '<small>分店名只用于区分地址，默认只存这一家。</small>'+button('保留完整店名','whole','accent'):'';

    $('#links').innerHTML=data.urls.length>1?'<label>选择门店链接<select id="link">'+data.urls.map(u=>'<option>'+esc(u)+'</option>').join('')+'</select></label>':
      link?'<small class="accent">已提取大众点评链接</small>':'';
    setCategory();update();
    if(mapReady&&data.url&&val('name')&&val('city')&&(!target||norm(data.name)===norm(target.name))){
      $('#lookupState').textContent='即将查询高德门店…';
      timer=setTimeout(()=>lookup(),450);
    }
  }
  function list(){
    const existing=targetRow()?.addresses||[];
    const el=$('#candidates');
    const rows=options.map((a,i)=>{
      const old=existing.some(b=>sameAddress(a,b)&&b.location&&b!==editing);
      const isMain=i===current;
      const locked=old||isMain;
      return `<div class="poi"><label class="row">
        <input type="checkbox" data-select="${i}" ${locked?'disabled':''} ${isMain||chosen.has(i)?'checked':''}>
        <span class="grow">${esc(a.name)}<small>${old?'已收藏':isMain?'本店定位':a.uncertain?'请核对名称或坐标':''}</small>
        <small>${esc([a.city,a.district,a.street].filter(Boolean).join(' · '))}</small></span></label>
        ${a.location&&!old?button(isMain?'取消定位':'设为本店','main:'+i,'accent'):''}</div>`;
    });
    el.innerHTML='<div class="row between"><small>'+rows.length+' 个候选</small>'+button('选全部匹配项','all','sub')+button('清空勾选','none','sub')+'</div>'+
      rows.join('')+(more?button('加载更多','more','light full'):'')+
      (!rows.length?'<p>没有找到同城门店，可调整店名、城市或先保存。</p>':'');
    const available=options.filter(a=>!existing.some(b=>sameAddress(a,b)&&b.location)&&a!==options[current]&&!sameAddress(a,entry())).length;
    $('#lookupState').innerHTML=button((current>=0?'已匹配本店':'核对定位')+(available?' · '+available+' 个候选分店 ↓':' · 未发现其他分店 ↓'),'jump','on full');
    update();
  }
  async function lookup(next=false){
    if(!live()||busy)return;
    clearTimeout(timer);
    const f=fields();
    f.city=Utils.shortCityName(f.city);
    if(!f.name||!f.city)return message('搜索前请填写店名和城市。');
    if(!next)invalidate();
    const run=generation;
    busy=true;message('');
    $('#lookupState').textContent='高德搜索中，可先保存文字地址…';
    $('#candidates').textContent='正在查找 '+f.city+' 的门店…';
    const full=f.branch?f.name+'('+f.branch+')':f.name+' '+f.street;
    try{
      const [brand,shop]=await Promise.allSettled([
        search(f.name,f.city,page+1),
        !next&&full.trim()!==f.name?search(full,f.city):Promise.resolve({rows:[]}),
      ]);
      if(!live()||run!==generation)return;
      const results=[...(shop.value?.rows||[]),...(brand.value?.rows||[])];
      if(brand.status==='rejected'&&!results.length) throw brand.reason;
      if(brand.status==='fulfilled')page++;
      more=!!brand.value?.more;
      for(const p of results){
        const a=candidate(p,f.name,f.city);
        if(a&&!options.some(b=>sameAddress(a,b)))options.push(a);
      }
      const hits=options.filter(a=>exactMatch(entry(),a));
      if(!next&&hits.length===1&&!targetRow()?.addresses.some(b=>b!==editing&&b.location&&sameAddress(b,hits[0])))current=options.indexOf(hits[0]);
      list();
      if(brand.status==='rejected')message('同城搜索失败，可重试。');
    }catch(error){
      if(!live()||run!==generation)return;
      if(options.length)list();else $('#candidates').replaceChildren();
      $('#lookupState').textContent='';message(error.message);
    }finally{if(run===generation)busy=false;}
  }
  function submit(){
    const f=fields();
    if(!f.name)return message('请填写餐厅名称。');
    if(!$('#price').validity.valid)return message('请检查人均价格。');
    const old=targetRow();
    const r=old?structuredClone(old):{
      id:Math.max(100,...shops.map(r=>r.id),...(model.removed||[]).map(r=>r.id))+1,name:f.name,status:'wishlist',myRating:'',
      cuisine:val('category'),subcategory:f.subcategory,pricePerPerson:Number(f.price)||null,
      notes:'',addresses:[],addedAt:Utils.todayISO(),tags:[],scene:[],links:[],photos:[],dishes:[],visitCount:0,lastVisitAt:null,
    };
    const a=entry(),poi=options[current];
    a.city=Utils.shortCityName(a.city);
    if(editing&&!a.name&&!a.street&&!a.url&&!poi)return message('请保留地址或分店名称。');
    if(poi){
      a.name ||= poi.name;a.street ||= poi.street;a.district ||= poi.district;
      a.amapId=poi.amapId;a.location=poi.location;
    }
    let index;
    if(editing){
      if(a.dianpingId&&editing.dianpingId&&a.dianpingId!==editing.dianpingId)return message('识别为另一分店，请用「添加地址」追加。');
      index=r.addresses.findIndex(x=>x.id===editing.id);
      if(r.addresses.some((x,i)=>i!==index&&sameAddress(x,a)))return message('该门店已存在，请返回原地址编辑。');
      const moved=['street','city','name'].some(k=>a[k]!==editing[k]);
      r.addresses[index]={...editing,...(moved?{location:null,amapId:null}:{}),...a};
      if(val('category'))r.cuisine=val('category');
    }else if(a.name||a.street||link||poi){
      index=combine(r.addresses,a);
    }
    for(const i of chosen)combine(r.addresses,options[i]);
    if(old&&index==null&&!chosen.size&&!target){invalidate();return commit(old);}
    if(old&&index==null&&!chosen.size)return message('请选择分店、填写地址或粘贴分店链接。');
    r.cuisine ||= val('category');r.subcategory ||= f.subcategory;r.pricePerPerson ||= a.pricePerPerson;
    if(!$('#rememberLine').hidden&&$('#remember').checked)model.rules={...model.rules,[f.subcategory]:val('category')};
    invalidate();
    commit(r,index);
  }
  panel.oninput=parse;
  $('dialog').oninput=e=>{
    if(!live()||e.target===panel||e.target.matches('[data-select]'))return;
    message('');
    if(e.target.id==='link'){link=e.target.value;setCity();}
    if(e.target.id==='owner'){selected=e.target.value?Number(e.target.value):null;locked=true;}
    if(e.target.id==='subcategory')setCategory();
    if(['name','branch','street','city','owner','link'].includes(e.target.id))invalidate();
    update();
  };
  $('#candidates').onchange=e=>{
    const i=Number(e.target.dataset.select);
    if(e.target.checked)chosen.add(i);else chosen.delete(i);
    update();
  };
  const commands={
    whole(){
      invalidate();
      const data=parseShare(panel.value);
      $('#name').value=data.name+'（'+data.branch+'）';
      $('#branch').value='';
      $('#splitHint').innerHTML=button('重新拆分店名','split','accent');
      locked=false;update();
    },
    split(){
      invalidate();
      const data=parseShare(panel.value);
      $('#name').value=data.name;
      $('#branch').value=data.branch;
      $('#splitHint').innerHTML=button('保留完整店名','whole','accent');
      locked=false;update();
    },
    jump(){$('#candidates').parentElement.querySelector('h3').scrollIntoView({block:'center'});},
    example(){panel.value=demo;parse();},
    async paste(){
      if(!navigator.clipboard?.readText){
        panel.focus();message('请长按上方输入框，选择「粘贴」。');return;
      }
      try{
        const text=await navigator.clipboard.readText();
        if(!live())return;
        panel.value=text;parse();
      }catch{if(live()){message('请长按输入框粘贴，或使用 ⌘V。');panel.focus();}}
    },
    submit,lookup:()=>lookup(),more:()=>lookup(true),
    main(i){current=current===i?-1:i;chosen.delete(i);list();},
    all(){
      options.forEach((a,i)=>{
        if(!a.uncertain&&i!==current&&!sameAddress(a,entry())&&!targetRow()?.addresses.some(b=>sameAddress(a,b)))chosen.add(i);
      });
      list();
    },
    none(){chosen.clear();list();},
  };
  if(target){
    $('#name').value=target.name;
    $('#city').value=editing ? editing.city||inferCity({...editing,branch:editing.name||'',street:editing.street||'',district:editing.district||'',url:editing.url},shops) : target.addresses.find(a=>a.city)?.city||'';
    $('#category').value=target.cuisine;
    if(editing){
      $('#branch').value=editing.name||'';$('#district').value=editing.district||'';
      $('#street').value=editing.street||'';$('#price').value=editing.pricePerPerson||'';
      $('#stars').value=editing.dianpingRating||'';$('#subcategory').value=editing.subcategory||'';
    }
    update();
    if(mapReady&&val('city'))timer=setTimeout(()=>lookup(),300);
  }
  if(raw){panel.value=raw;parse();}
  return commands;
}
