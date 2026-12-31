import {icon,dishArt} from './art.mjs?v=journal1';
import {distanceLabel,reviewLimit,crossedBranch,cityFor,locationQuery,openingPlaces,mapResults,pickerResults,singleStoreMatch,searchStores} from '../../js/services/locate.mjs';
import {cityName,validLocation} from '../../js/services/find.mjs';
import {dpURL,norm,splitName,parseShare,categoryFor,inferCity,cityId} from '../../js/services/dianping.mjs?v=7f';
import {fromShare,sameAddress,knownBranch,combine,candidate} from '../../js/services/branches.mjs';
import {configured,search} from '../../js/services/places.mjs';


const $=s=>document.querySelector(s);
const val=id=>$('#'+id).value.trim();
const input=(id,title,extra='')=>`<label class="grow">${title}<input id="${id}" ${extra}></label>`;
export function collect(ctx,target,editing,raw=''){
  const {sheet,esc,button,shops,model,commit}=ctx;
  const mapReady=configured();
  const title=editing?'编辑门店':target?'添加分店 · '+esc(target.name):'收藏餐厅';
  const sub=(id,label,body,actions)=>`<dialog class="collectSheet" id="${id}" aria-label="${label}">
    <div class="sheet-head row between"><h2>${label}</h2>${button(icon('close'),'closePart','','aria-label="关闭"')}</div>
    <div class="partBody">${body}</div><footer>${actions}</footer></dialog>`;
  const editSheet=sub('collectEdit','餐厅资料',`
    <div id="editName"></div><div id="splitHint"></div>
    <div class="row">${input('branch','分店名称','placeholder="可选"')}<div class="city">${input('city','城市','placeholder="如 广州"')}</div></div>
    <small class="sub" id="cityLearning" hidden>修改城市并保存餐厅后，本机会记住这个点评城市编号。</small>
    ${input('street','详细地址','placeholder="可稍后补充"')}
    <div class="row">${input('district','商圈')}${input('price','人均 ¥','type="number" min="0" step=".01"')}${input('stars','点评评分')}</div>
    ${input('subcategory','点评分类')}
    <label>点评链接（可选）<input id="storeURL" type="url" placeholder="可粘贴整段分享"></label>
    <small class="sub" id="editProblem"></small>`,button('完成','applyEdit','solid'));
  const position=sub('collectMap','确认门店位置',`
    <div id="placeCaption"></div>
    <div class="row"><input id="searchCity" aria-label="搜索城市" placeholder="城市"><input class="grow" type="search" enterkeyhint="search" id="locationQuery" aria-label="位置搜索词" placeholder="店名、简称或地标">
      ${button('搜索','searchLocation','light pill')}</div>
    <div id="inlineMap" class="map cross"></div>
    <div id="pointState" role="status"></div>
    <div id="locationResults" aria-live="polite"></div><div id="matchRows"></div>
    <details id="lookupDetails" hidden><summary>查看自动匹配详情</summary><div></div></details>`,
    button('暂不设置','skipPin','sub')+button('确认位置','confirmPin','solid'));
  const branches=sub('collectBranches','添加其他分店',`
    <p class="sub">勾选可一起收藏。点「这是本店」只采用地图位置，保留原店名和地址。</p>
    <div id="candidates"></div><div id="branchProblem" role="alert"></div>`,
    button('完成','confirmBranches','solid'));
  sheet(title,`
    <div class="shareBox" ${ctx.manual||editing?'hidden':''}><textarea rows="2" id="share" placeholder="长按粘贴大众点评分享，或直接填店名"></textarea>
      <div class="row between">${button('粘贴分享','paste','accent')}${button('手动填写','writeManually','sub')}</div>
    </div>
    <div id="sourceLine" class="row between" hidden><span>${icon('check',15)} 已从大众点评导入</span>${button('重新粘贴','repaste','accent')}</div>
    <div id="links"></div><div id="problem" role="status"></div>
    <div id="plainName">${input('name','餐厅名称',target?'readonly':'placeholder="只填店名也可以"')}</div>
    <div id="collectTicket">
      <div id="shopSummary" class="row" hidden></div>
      ${button(icon('pin',21)+'<span class="grow" id="lookupState"></span>'+icon('next',16),'openPosition','full locationLine')}
    </div>
    <div id="dupes"></div>
    <label class="row between" id="collectCategory">我的分类<select id="category"><option value="">选择分类</option>
      ${model.categories.map(c=>'<option>'+esc(c)+'</option>').join('')}</select></label>
    <label id="rememberLine" hidden><input type="checkbox" id="remember" checked> 下次遇到这个细分类时沿用我的选择</label>
    <div id="personal" ${target?'hidden':''}>
      ${input('newDishes','推荐菜','placeholder="想吃什么？用顿号分隔"')}
      <label>收藏理由<textarea id="newNote" rows="2" placeholder="为什么想去这家？"></textarea></label>
    </div>
    ${button(icon('plus',16)+' 更多资料','editCollect','accent','id="moreFacts"')}
    ${button('其他分店','jump','full between','hidden id="otherBranches"')}
    ${editSheet}${position}${branches}`,button('加入想去','submit','solid'));
  const host=$('dialog');
  host.classList.add('editing','collecting');
  const panel=$('#share'),nameField=$('#name').closest('label');
  let imported=false,manual=ctx.manual,lookupNote='',pinLabel='',skipped=false;
  const preview=()=>{
    const f=fields(),poi=options[current],ticket=imported||!!editing;
    $('#sourceLine').hidden=!imported;
    $('#shopSummary').hidden=!ticket;
    $('#collectTicket').classList.toggle('hasTicket',ticket);
    $('#moreFacts').hidden=ticket;
    const parent=ticket?$('#editName'):$('#plainName');
    if(nameField.parentElement!==parent)parent.append(nameField);
    if(ticket){
      const meta=[f.subcategory,f.price?'¥'+f.price+'/人':'',f.stars].filter(Boolean).join(' · ');
      $('#shopSummary').innerHTML=dishArt(val('category')||'粤菜')+'<div class="grow"><h2>'+esc(f.name||'填写餐厅名称')+'</h2><small>'+esc(f.branch)+'</small><small>'+esc(meta)+'</small></div>'+button('编辑','editCollect','accent');
    }
    const hasPoint=point||poi?.location||validLocation(editing?.location);
    const review=reviewPlaces();
    const sameName=review.some(b=>sameStoreName(f.name,entry(),b));
    const far=review.length===1&&review[0].metres>reviewLimit;
    const status=door?'已按门牌定位 · 楼栋位置':hasPoint?'已定位'+(pinLabel?' · '+pinLabel:''):
      skipped?'暂未设置位置':far?distanceLabel(review[0])+' · 请核对':sameName?'找到同名门店 · 请核对地址':review.length?'可能是本店 · 核对地图位置':lookupNote||(imported&&!mapReady?'未配置高德，自动定位未开启':imported&&!f.city?'未识别城市 · 点击填写':'')||(f.street?(mapReady?'确认位置':'添加地图位置'):'添加位置');
    const line=[f.city,f.district].filter(Boolean).join(' · ');
    $('#lookupState').innerHTML=(f.street?'<b>'+esc(f.street)+'</b>':'')+(line&&ticket?'<small>'+esc(line)+'</small>':'')+
      '<span class="'+(hasPoint?'matched':f.street?'attention':'')+'">'+(hasPoint?icon('check',15)+' ':'')+esc(status)+'</span>';
    const count=options.filter((a,i)=>eligible(a,i)).length;
    const other=$('#otherBranches');
    other.hidden=!mapReady||!!editing||(!count&&!more&&!chosen.size);
    other.innerHTML='其他分店 <span>'+(chosen.size?'已选 '+chosen.size+' 家':count?'发现 '+count+' 家':'查看更多')+' '+icon('next',15)+'</span>';
  };
  const notice=text=>{lookupNote=text;preview();};
  let hint,door,addressMatch,point=null,lookupTask,queried=false;
  const lookup=next=>busy?lookupTask:(lookupTask=runLookup(next));
  function resetPoint(){
    door=null;addressMatch=null;point=null;pinLabel='';skipped=false;
  }

  let pendingStore=-1;
  let generation=0,timer,options=[],chosen=new Set(),current=-1,more=false,page=0,busy=false;
  let link=editing?.url||'',selected=target?.id,locked=false;
  $('#storeURL').value=link;
  const live=()=>panel.isConnected && $('dialog').open;
  const message=text=>{$('#problem').textContent=text;$('#branchProblem').textContent=text;};
  let editSnapshot,confirmedCity;
  const fields=()=>editSnapshot?.values||Object.fromEntries(['name','branch','city','street','district','price','stars','subcategory'].map(k=>[k,val(k)]));
  const entry=()=>fromShare({...fields(),url:link});
  const targetRow=()=>shops.find(r=>r.id===selected);
  function invalidate(){
    hint=null;queried=false;lookupTask=null;generation++;clearTimeout(timer);options=[];chosen.clear();current=-1;more=false;page=0;busy=false;
    resetPoint();$('#candidates').replaceChildren();
    lookupNote='';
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
    $('#personal').hidden=!!existing;$('#category').disabled=!!existing;
    if(existing)$('#category').value=existing.cuisine||'';
    const duplicate=existing?.addresses.find(a=>sameAddress(a,address));
    const warn=existing?.myRating==='踩雷'?' · 曾经踩雷':'';
    const conflict=match&&target&&match.id!==target.id;
    const incoming=target&&parseShare(val('share')).name;
    const different=incoming&&norm(incoming)!==norm(target.name);
    const info=conflict?'此链接已属于「'+match.name+'」，请核对。':
      duplicate&&!editing?'食单里已经有这家了'+warn:
      editing?'编辑「'+existing.name+'」的门店，保留品牌评价。':existing?'追加到「'+existing.name+'」'+warn+'，保留原评价。':'';
    $('#dupes').innerHTML=(info?'<p class="accent">'+esc(info)+'</p>':'')+
      (!target&&!match&&candidates.length?'<label>同名餐厅<select id="owner">'+candidates.map(r=>`<option value="${r.id}" ${r.id===selected?'selected':''}>${esc(r.name)} · ${esc(r.addresses[0]?.name||'无分店')}</option>`).join('')+
        '<option value="" '+(selected===null?'selected':'')+'>另存一家同名餐厅</option></select></label>':'');
    const btn=$('[data-act="submit"]');
    btn.disabled=!!conflict||!!different;
    if(different)message('店名不一致，请从餐厅页单独收藏，或清空分享后手填地址。');
    btn.textContent=editing?'保存修改':duplicate&&!chosen.size?'查看并补充资料':existing?'添加为分店':'加入想去';
    if(chosen.size)btn.textContent+=' · 另选 '+chosen.size+' 家';
    $('#collectCategory').hidden=!!existing;
    const action=pendingStore<0?'确认':point||current>=0?'替换本店位置':'确认本店位置';
    $('[data-act="confirmBranches"]').textContent=action+(chosen.size?' · 另选 '+chosen.size+' 家':'');
    preview();
    $('#rememberLine').hidden=!!existing||!val('subcategory')||!val('category')||categoryFor(val('subcategory'),model.rules)===val('category');
  }
  function setCategory(){
    const value=categoryFor(val('subcategory'),model.rules);
    const category=Object.hasOwn(model.renames||{},value)?model.renames[value]:value;
    $('#category').value=model.categories.includes(category)?category:'';
  }
  function setCity(){
    const info={...fields(),url:link};
    $('#city').value=inferCity(info,shops);
  }
  const query=$('#locationQuery'),results=$('#locationResults'),mapSheet=$('#collectMap');
  let showHints=false,customQuery=false,queryRun=0,places=[],draftPin,mapControl,branchSnapshot;
  function clearResults(){
    queryRun++;places=[];results.replaceChildren();
    $('[data-act=searchLocation]').disabled=false;
    showHints=false;$('#matchRows').replaceChildren();
  }
  function placeDistance(p){
    return distanceLabel(p)?' · '+distanceLabel(p):'';
  }
  function showSelection(){
    $('#pointState').textContent=draftPin?.review?'高德 · '+draftPin.name+' · '+draftPin.street+placeDistance(draftPin)+'。请核对后确认。':draftPin?.name||'搜索地点，或拖动地图将十字对准门店';
    const confirm=$('[data-act="confirmPin"]');
    confirm.disabled=!draftPin;
    confirm.textContent=draftPin?.original?'返回':'确认位置';
  }
  function suggestions(){
    if(!showHints)return;
    $('#matchRows').innerHTML=(hint?.options||[]).slice(0,6).map((a,i)=>
      button('<span>'+esc(a.name)+'<small>'+esc(a.street)+'</small></span>','suggest:'+i,'choice light full')).join('');
  }
  function showLookupDetails(){
    const box=$('#lookupDetails');
    box.hidden=!!(point||current>=0||draftPin||!hint?.details?.length);
    box.querySelector('div').innerHTML=(hint?.details||[]).map(line=>'<p class="sub">'+esc(line)+'</p>').join('');
  }
  function openPosition(){
    clearResults();
    const address=entry(),city=cityFor(address);
    if(!customQuery||!query.value.trim())query.value=locationQuery(val('name'),{...address,location:point||editing?.location});
    $('#searchCity').value=city||(!link&&manual?ctx.defaultCity:'')||'';
    $('#placeCaption').textContent=(mapReady?'':'地点搜索使用 Photon。')+[val('name'),val('branch'),val('street')].filter(Boolean).join(' · ');
    const poi=options[current],at=point||poi?.location||editing?.location;
    draftPin=validLocation(at)?{...at,name:pinLabel||poi?.name||'已标记位置',original:true}:null;
    $('[data-act="skipPin"]').textContent=validLocation(editing?.location)?'保留原位置':'暂不设置';
    showSelection();
    $('#lookupDetails').open=false;
    showLookupDetails();
    mapSheet.showModal();
    mapControl=ctx.mountPoint($('#inlineMap'),draftPin,p=>{
      if(draftPin?.automatic)results.replaceChildren();
      draftPin={lat:p.lat,lng:p.lng,name:'地图选点'};showSelection();
    },{...address,city:val('searchCity')});
    const review=reviewPlaces();
    if(!customQuery&&!draftPin&&review.length){
      const located=review.filter(a=>validLocation(a.location));
      if(located.length)return showReview(located);
      query.value=review[0].name;
    }
    if(!customQuery&&!draftPin&&imported&&mapReady&&val('searchCity')&&(busy||!queried)&&!skipped){
      const run=queryRun;
      results.textContent='正在核对门店距离…';
      Promise.resolve(lookup()).then(()=>{
        if(run!==queryRun||!mapSheet.open||!live())return;
        results.replaceChildren();
        if(draftPin)return;
        if(point||current>=0)return closePart();
        const ranked=reviewPlaces().filter(b=>validLocation(b.location));
        if(ranked.length)return showReview(ranked);
        searchLocation(true);
      });
      return;
    }
    if(query.value.trim()&&val('searchCity'))searchLocation(true);
    else if(query.value.trim())results.textContent='请先填写城市，再搜索门店';
  }
  function editCollect(){
    editSnapshot={values:fields(),url:val('storeURL'),split:$('#splitHint').innerHTML};
    $('#cityLearning').hidden=!cityId(link);
    $('#collectEdit').showModal();
  }
  function applyEdit(){
    const url=parseShare(val('storeURL')).url||'';
    if(!val('name')&&imported){
      $('#editProblem').textContent='请填写餐厅名称。';$('#name').focus();return;
    }
    if(!$('#price').validity.valid||val('storeURL')&&!dpURL(url)){
      $('#editProblem').textContent='请检查人均价格和点评链接。';return;
    }
    const old=editSnapshot.values;
    editSnapshot=null;
    const changed=link!==url;
    link=url;$('#storeURL').value=url;
    if(changed)confirmedCity=null;
    $('#city').value=cityName(val('city'));
    if(cityName(old.city)!==val('city'))confirmedCity=val('city');
    else if(changed&&cityId(url))setCity();
    if(old.subcategory!==val('subcategory'))setCategory();
    if(changed||old.city!==val('city')||old.street!==val('street')&&(!point||door||addressMatch))invalidate();
    else if(old.name!==val('name')||old.branch!==val('branch'))rename();
    closePart();
    if(imported&&!queried&&!busy&&!point&&current<0&&!skipped)scheduleLookup();
  }
  function closePart(){
    const part=host.querySelector('dialog[open]');
    if(!part)return;
    if(editSnapshot){
      for(const [key,value] of Object.entries(editSnapshot.values))$('#'+key).value=value;
      $('#storeURL').value=editSnapshot.url;
      $('#splitHint').innerHTML=editSnapshot.split;
      editSnapshot=null;
    }
    $('#editProblem').textContent='';
    if(part===mapSheet){clearResults();mapControl?.destroy();mapControl=null;}
    if(part.id==='collectBranches'){
      pendingStore=-1;
      if(branchSnapshot)chosen=branchSnapshot;
      branchSnapshot=null;
      list();
    }
    part.close();update();
  }
  for(const part of host.querySelectorAll('dialog')){
    part.oncancel=e=>{e.preventDefault();closePart();};
    part.onclick=e=>{
      if(e.target===part&&e.clientY<part.getBoundingClientRect().top)closePart();
    };
  }
  async function searchLocation(onOpen=false){
    const q=query.value.trim(),city=cityName(val('searchCity'));
    clearResults();
    if(!q){query.focus();results.textContent='输入店名、简称或地标试试';return;}
    if(!city){$('#searchCity').focus();results.textContent='请先填写城市';return;}
    query.blur();
    const btn=$('[data-act=searchLocation]');
    btn.disabled=true;
    const run=queryRun;
    const active=()=>live()&&mapSheet.open&&run===queryRun;
    results.textContent='正在搜索 '+city+' 的地点…';
    try{
      const source=onOpen&&!customQuery&&!draftPin&&hint?.picker?.city===city&&
        hint.picker.brand===val('name')?hint.picker:null;
      const rows=source?.street===q&&(source.address||source.targeted.length)
        ?mapResults(source.address||{rows:[]}):
        onOpen&&!customQuery&&!draftPin&&mapReady&&q===val('name')
        ?mapResults(await openingPlaces(q,entry(),city)):await ctx.onlinePlaces(q,city);
      if(!active())return;
      places=pickerResults(rows,city,source).map(p=>source&&p.amapId?{...p,review:true}:p);
      const match=!draftPin&&singleStoreMatch(val('name'),{...entry(),city},rows);
      if(match){
        if(onOpen&&!customQuery&&imported&&mapReady&&!savedPin()&&!skipped&&
          !targetRow()?.addresses.some(a=>a.amapId&&a.amapId===match.amapId))return applyMatchedPin(match);
        selectPoint({...match,automatic:true});
        results.textContent='店名和地址匹配，已自动选中';
        return;
      }
      if(onOpen&&!customQuery&&!draftPin&&mapReady&&q===val('name')){
        const exact=rows.filter(p=>norm(p.name)===norm(q)&&cityName(p.city)===city);
        if(exact.length===1&&exact[0].complete)return selectPoint({...exact[0],review:true});
      }
      if(!draftPin&&places[0])mapControl.center(places[0],15);
      const cards=places.map((p,i)=>button('<span>'+esc(p.name)+'<small>'+esc(p.street||city)+'</small></span>','chooseLocation:'+i,'choice light full'));
      results.innerHTML=cards.slice(0,8).join('')+(cards.length>8?'<details><summary>查看更多地点（'+(cards.length-8)+'）</summary>'+cards.slice(8).join('')+'</details>':'')||
        '没搜到位置，可换一个关键词。';
    }catch{
      if(active())results.textContent='位置搜索暂不可用，已选位置保持不变。';
    }finally{
      if(active()){
        btn.disabled=false;
        showHints=onOpen&&!customQuery&&!places.length;
        suggestions();
      }
    }
  }
  query.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();searchLocation()}};
  function applyMatchedPin(match){
    draftPin={...match,automatic:true};
    confirmPin();
  }
  function selectPoint(place){
    if(!place)return;
    draftPin=place;
    mapControl.center(place);
    showSelection();
  }
  function confirmPin(skip=false){
    if(!skip&&!draftPin)return;
    if(!skip&&draftPin.original)return closePart();
    const city=cityName(val('searchCity'));
    if(!skip&&city&&city!==cityName(val('city'))){
      invalidate();
      $('#city').value=city;
      confirmedCity=city;
    }
    generation++;clearTimeout(timer);busy=false;queried=true;lookupTask=null;
    current=-1;resetPoint();hint=null;skipped=skip;lookupNote='';
    if(!skip){
      const p=draftPin;
      point={lat:p.lat,lng:p.lng};pinLabel=p.name;
      if(p.review||p.automatic)addressMatch=p;
      if(!val('city'))$('#city').value=val('searchCity');
      if(manual&&!target&&!val('name')&&p.street!==undefined){
        const [name,branch]=splitName(p.name||'');
        $('#name').value=name;
        if(!val('branch'))$('#branch').value=branch;
        if(!val('street'))$('#street').value=p.street||'';
      }
    }
    message('');
    if(options.length)list();
    closePart();
  }
  function rename(){
    if(!point&&current<0&&!chosen.size&&!skipped)invalidate();
    else if(options.length)list();
  }

  function parse(){
    confirmedCity=null;
    clearResults();customQuery=false;query.value='';
    invalidate();message('');locked=false;
    const data=parseShare(panel.value);

    for(const k of Object.keys(fields())) $('#'+k).value=data[k]||'';
    if(target)$('#name').value=target.name;
    imported=!!(data.url&&data.name);
    manual=!imported;
    $('.shareBox').hidden=imported;
    if(imported)panel.blur();
    link=data.url;$('#storeURL').value=link;
    setCity();
    $('#splitHint').innerHTML=data.branch&&!target?
      '<small>分店名只用于区分地址，默认只存这一家。</small>'+button('保留完整店名','whole','accent'):'';

    $('#links').innerHTML=data.urls.length>1?'<label>选择门店链接<select id="link">'+data.urls.map(u=>'<option>'+esc(u)+'</option>').join('')+'</select></label>':
      '';
    setCategory();update();
    if(imported)scheduleLookup();
  }
  function scheduleLookup(){
    if(mapReady&&!validLocation(editing?.location)&&link&&val('name')&&val('city')&&
      (!target||norm(parseShare(panel.value).name)===norm(target.name))){
      clearTimeout(timer);
      notice('正在确认位置…');
      timer=setTimeout(()=>lookup(),450);
    }
  }
  function sameStoreName(brand,address,a){
    if(!validLocation(a.location)||!brand)return false;
    const expected=norm(address.name);
    if(!expected||expected===norm(brand))return norm(a.name)===norm(brand);
    return !a.uncertain&&norm(a.name)===expected;
  }
  function reviewPlaces(){
    const address=entry(),brand=val('name');
    if(hint?.options.some(b=>b.strong))return [];
    const matches=(hint?.options||[]).filter(b=>b.metres<=100||sameStoreName(brand,address,b));
    for(const a of options){
      if(!crossedBranch(brand,address,a)&&!sameStoreName(brand,address,a))continue;
      if(!matches.some(b=>b.amapId&&a.amapId?b.amapId===a.amapId:b.location===a.location))matches.push(a);
    }
    return matches.filter(a=>!knownBranch(targetRow()?.addresses||[],a,brand));
  }
  function showReview(review){
    places=review.map(a=>({...a.location,name:a.name,street:a.street,amapId:a.amapId,review:true,metres:a.metres}));
    if(places.length===1&&!(places[0].metres>reviewLimit)){
      if(norm(places[0].name)===norm(val('name')))query.value=val('name');
      return selectPoint(places[0]);
    }
    results.innerHTML=(places.length===1?'同名门店离点评地址较远，请核对后选择。':'以下地点可能是本店，请核对地址。')+places.map((p,i)=>
      button('<span>'+esc(p.name)+'<small>'+esc(p.street)+placeDistance(p)+'</small></span>','chooseLocation:'+i,'choice light full')).join('');
  }
  function eligible(a,i){
    if(!point&&current<0&&sameStoreName(val('name'),entry(),a))return false;
    return i!==current&&a!==addressMatch&&!crossedBranch(val('name'),entry(),a)&&(!addressMatch?.amapId||a.amapId!==addressMatch.amapId)&&!knownBranch(targetRow()?.addresses||[],a,val('name'))&&!sameAddress(a,entry());
  }
  function savedPin(){
    const address=entry();
    return targetRow()?.addresses.some(a=>sameAddress(a,address)&&validLocation(a.location));
  }
  function list(){
    const lockedPin=savedPin();
    const rows=options.map((a,i)=>{
      if(!eligible(a,i))return '';
      const here=pendingStore===i;
      const action=validLocation(a.location)&&!lockedPin?
        button(here?'取消本店':'这是本店','useAsStore:'+i,here?'on pill':'light pill','aria-pressed="'+here+'"'):'';
      return `<div class="row poi">
        <label class="row">
          <input type="checkbox" data-select="${i}" ${here?'disabled':chosen.has(i)?'checked':''}>
          <span class="grow">${esc(a.name)}<small>${esc([a.city,a.district,a.street].filter(Boolean).join(' · '))}</small>
          ${here?'<small class="accent">用作本店位置</small>':a.uncertain?'<small>请核对名称或坐标</small>':''}</span>
        </label>${action}</div>`;
    });
    $('#candidates').innerHTML='<div class="row between">'+button('全选明确匹配','all','accent')+button('清空','none','sub')+'</div>'+
      rows.join('')+(more?button('加载更多','more','light full'):'')+
      (!rows.some(Boolean)?'<p>没有其他可添加的门店。</p>':'');
    update();
  }

  async function runLookup(next=false){
    if(!live()||busy)return;
    clearTimeout(timer);
    const f=fields();
    f.city=cityName(f.city);
    if(!f.name||!f.city)return message('搜索前请填写店名和城市。');
    if(!next)invalidate();
    const run=generation;
    busy=true;message('');
    notice('正在确认位置…');
    $('#candidates').textContent='正在查找 '+f.city+' 的门店…';
    const address={...entry(),city:f.city};
    try{
      const result=next?await search(f.name,f.city,page+1):
        await searchStores(f.name,address,targetRow()?.addresses);
      if(!live()||run!==generation)return;
      page++;more=!!result.more;
      const results=result.rows;
      for(const p of results){
        const a=candidate(p,f.name,f.city);
        if(!a)continue;
        const index=options.findIndex(b=>sameAddress(a,b));
        if(index<0)options.push(a);
        else if(!validLocation(options[index].location)&&validLocation(a.location))options[index]=a;
      }
      if(!next){
        const ranked=result.options;
        hint={options:ranked,details:result.details,picker:result.picker};
        const hit=ranked.find(b=>b.strong);
        if(hit&&!point&&!validLocation(editing?.location)){
          if(hit.door){door=hit;point=hit.location;}
          else if(hit.fromAddress){addressMatch=hit;point=hit.location;}
          else current=options.findIndex(a=>hit.amapId?a.amapId===hit.amapId:a.location===hit.location);
          if(!point&&current<0){addressMatch=hit;point=hit.location;}
          if(hit.byMall)pinLabel='同商场唯一门店 · 可调整';
          if(hit.byRoad)pinLabel='同名同路 · 可调整';
          if(hit.byDistance)pinLabel='距地址约 '+Math.round(hit.metres)+' 米';
        }
        lookupNote=ranked.length?'核对位置':result.picker?.targeted.length?'找到候选地点 · 核对位置':'未匹配到门店 · 确认位置';
      }
      list();
      if(mapSheet.open&&!next){suggestions();showLookupDetails();}
      if(result.warning&&!point&&current<0)message(result.warning.message);
    }catch(error){
      if(!live()||run!==generation)return;
      if(!next)hint={options:[],error:error.message,details:[error.message]};
      if(options.length)list();else $('#candidates').replaceChildren();
      notice('未匹配到位置 · 手动选择');message(error.message);
    }finally{if(run===generation){busy=false;queried=true;}}
  }
  function submit(){
    const f=fields();
    if(host.querySelector('dialog[open]'))return;
    if(val('storeURL')&&!dpURL(link))return message('请检查大众点评链接或留空。');
    if(!f.name)return message('请填写餐厅名称。');
    if(!$('#price').validity.valid)return message('请检查人均价格。');
    const city=cityFor(entry());
    if(mapReady&&!point&&!validLocation(editing?.location)&&!queried&&city&&(f.branch||f.street||busy||imported)){
      if(!f.city)$('#city').value=city;
      const task=busy?lookupTask:lookup();
      const btn=$('[data-act="submit"]');
      btn.disabled=true;btn.textContent='正在匹配位置…';
      $('dialog .content').inert=true;
      return task.then(()=>{
        if(!live())return;
        $('dialog .content').inert=false;
        update();
        if(!btn.disabled&&queried)submit();
      });
    }
    const old=targetRow();
    const r=old?structuredClone(old):{
      id:Math.max(100,...shops.map(r=>r.id),...(model.removed||[]).map(r=>r.id))+1,name:f.name,status:'wishlist',myRating:'',
      cuisine:val('category'),subcategory:f.subcategory,pricePerPerson:Number(f.price)||null,
      notes:val('newNote'),addresses:[],addedAt:Utils.todayISO(),tags:[],scene:[],links:[],photos:[],dishes:val('newDishes').split(/[,，、]/).map(x=>x.trim()).filter(Boolean),visitCount:0,lastVisitAt:null,
    };
    const a=entry(),poi=options[current];
    for(const key of ['pricePerPerson','subcategory','dianpingRating']){
      if(!editing&&a[key]&&!r[key])r[key]=a[key];
      delete a[key];
    }
    a.city=cityName(a.city);
    if(editing&&!a.name&&!a.street&&!a.url&&!poi&&!point)return message('请保留地址或分店名称。');
    if(poi){
      a.name ||= poi.name;a.street ||= poi.street;a.district ||= poi.district;
      if(!validLocation(editing?.location)){a.amapId=poi.amapId;a.location=poi.location;}
    }
    if(point){
      a.location=point;a.amapId=addressMatch?.amapId||null;
      if(!addressMatch)a.locationSource=door?'door':'manual';
    }
    let index;
    if(editing){
      if(a.dianpingId&&editing.dianpingId&&a.dianpingId!==editing.dianpingId)return message('识别为另一分店，请用「添加地址」追加。');
      index=r.addresses.findIndex(x=>x.id===editing.id);
      if(r.addresses.some((x,i)=>i!==index&&sameAddress(x,a)))return message('该门店已存在，请返回原地址编辑。');
      r.addresses[index]={...editing,...a};

    }else if(a.name||a.street||link||poi||point){
      index=combine(r.addresses,a);
    }
    for(const i of chosen)if(eligible(options[i],i))combine(r.addresses,options[i]);
    if(old&&index==null&&!chosen.size&&!target){invalidate();return commit(old);}
    if(old&&index==null&&!chosen.size)return message('请选择分店、填写地址或粘贴分店链接。');
    if(!$('#rememberLine').hidden&&$('#remember').checked)model.rules={...model.rules,[f.subcategory]:val('category')};
    const pendingHint=hint||(!mapReady||!city?{options:[]}:null);
    invalidate();
    commit(r,index,pendingHint,confirmedCity&&a.url===r.addresses[index]?.url?confirmedCity:null);
  }
  // A native paste, a newer read or typing must win over any pending clipboard prompt.
  let pasteRun=0;
  function readShare(){
    pasteRun++;
    parse();
    if(!imported&&panel.value.trim()){
      if(link)message('已识别点评链接，缺少店名。请粘贴包含店名的完整分享，或在下方填写店名。');
      else if(panel.value.includes('://'))message('未识别到有效的点评链接，请核对分享原文。');
    }
  }
  panel.oninput=readShare;
  panel.onpaste=()=>{
    const run=++pasteRun;
    // Let the browser insert the text first. Avoid running lookup twice on normal input.
    setTimeout(()=>{if(live()&&run===pasteRun&&panel.value.trim())readShare()},0);
  };
  $('dialog').oninput=e=>{
    if(!live()||editSnapshot||e.target===panel||e.target.matches('[data-select]'))return;
    pasteRun++;
    if(e.target===query)customQuery=!!query.value.trim();
    if(e.target===query||e.target.id==='searchCity'){
      if(e.target.id==='searchCity'||draftPin?.review||draftPin?.automatic){draftPin=null;showSelection();}
      if(e.target.id==='searchCity')$('#lookupDetails').hidden=true;
      clearResults();return;
    }
    message('');
    if(e.target.id==='link'){confirmedCity=null;link=e.target.value;$('#storeURL').value=link;setCity();}
    if(e.target.id==='owner'){selected=e.target.value?Number(e.target.value):null;locked=true;}
    if(e.target.id==='name')rename();
    if(['owner','link'].includes(e.target.id)){clearResults();invalidate();}
    update();
  };
  $('#candidates').onchange=e=>{
    const i=Number(e.target.dataset.select);
    if(e.target.checked)chosen.add(i);else chosen.delete(i);
    update();
  };
  const commands={
    searchLocation:()=>searchLocation(),openPosition,closePart,
    chooseLocation:i=>selectPoint(places[i]),
    suggest(i){
      const b=hint?.options[i];
      if(b)selectPoint({...b.location,name:b.name,street:b.street});
    },
    confirmPin:()=>confirmPin(),skipPin:()=>confirmPin(true),
    editCollect,applyEdit,
    repaste(){
      $('.shareBox').hidden=false;panel.focus();panel.select();
    },
    writeManually(){pasteRun++;manual=true;$('.shareBox').hidden=true;if(!imported)$('#name').focus();},
    useAsStore(i){
      const a=options[i];
      if(!a||!eligible(a,i)||!validLocation(a.location)||savedPin())return;
      pendingStore=pendingStore===i?-1:i;
      chosen.delete(i);
      list();
    },
    confirmBranches(){
      if(pendingStore>=0){
        const a=options[pendingStore];
        if(!a||!eligible(a,pendingStore)||!validLocation(a.location)||savedPin())return;
        current=-1;resetPoint();hint=null;
        point=a.location;addressMatch=a;pinLabel=a.name;
        chosen.delete(pendingStore);
      }
      branchSnapshot=null;closePart();
    },
    whole(){
      const data=parseShare(panel.value);
      $('#name').value=data.name+'（'+data.branch+'）';
      $('#branch').value='';
      $('#splitHint').innerHTML=button('重新拆分店名','split','accent');
    },
    split(){
      const data=parseShare(panel.value);
      $('#name').value=data.name;
      $('#branch').value=data.branch;
      $('#splitHint').innerHTML=button('保留完整店名','whole','accent');
    },
    jump(){branchSnapshot=new Set(chosen);list();$('#collectBranches').showModal();},
    async paste(){
      const run=++pasteRun;
      if(!navigator.clipboard?.readText){
        panel.focus();message('请长按上方输入框，选择「粘贴」。');return;
      }
      let text;
      try{text=await navigator.clipboard.readText()}catch{/* Offer native paste below. */}
      if(!live()||run!==pasteRun)return;
      if(!text?.trim()){message('请长按输入框粘贴，或使用 ⌘V。');panel.focus();return;}
      panel.value=text;readShare();
    },
    submit,more:()=>lookup(true),

    all(){
      options.forEach((a,i)=>{
        if(i!==pendingStore&&!a.uncertain&&eligible(a,i))chosen.add(i);
      });
      list();
    },
    none(){chosen.clear();list();},
  };
  if(target){
    $('#name').value=target.name;
    $('#city').value=cityName(editing ? editing.city||inferCity({...editing,branch:editing.name||'',street:editing.street||'',district:editing.district||'',url:editing.url},shops) : target.addresses.find(a=>a.city)?.city||'');
    $('#category').value=target.cuisine;
    for(const id of ['price','stars','subcategory','category'])$('#'+id).closest('label').hidden=true;
    if(editing){
      resetPoint();
      $('#branch').value=editing.name||'';$('#district').value=editing.district||'';
      $('#street').value=editing.street||'';
    }
    update();

  }
  if(raw){panel.value=raw;parse();}else update();
  return commands;
}

// Search existing brands without creating a placeholder address or changing brand fields.
export function branchSearch({sheet,button,esc,manage,replaceShop},shop){
  const back=button('返回','manage:'+shop.id,'light');
  if(!configured()){
    sheet('搜索同品牌门店','<p>同品牌搜索需要配置高德地图。也可以返回后粘贴点评分享或手动添加门店。</p>',
      back+button('去设置','preferences','solid'));
    return {};
  }
  const city=cityName(shop.addresses.find(a=>a.city)?.city||'');
  sheet('搜索同品牌门店',`<p>添加到「${esc(shop.name)}」</p>
    <div class="row">${input('brandQuery','品牌关键词')}<div class="city">${input('branchCity','城市')}</div></div>
    ${button('搜索门店','findBranches','light full')}
    <p class="sub" id="branchStatus" role="status"></p><div id="branchHits"></div>`,
    back+button('添加门店','addBranches','solid','disabled'));
  $('dialog').classList.add('editing','collecting');
  const hits=$('#branchHits'),status=$('#branchStatus'),add=$('[data-act="addBranches"]');
  const query=$('#brandQuery'),cityField=$('#branchCity');
  query.value=shop.name;cityField.value=city;
  let rows=[],selected=new Set(),page=0,more=false,run=0,busy=false,skipped=0,total=0,filtered=0;
  function refresh(){
    add.disabled=busy||!selected.size;
    add.textContent=selected.size?'添加 '+selected.size+' 家':'添加门店';
  }
  function reset(){
    run++;page=0;more=false;busy=false;rows=[];selected.clear();skipped=0;total=0;filtered=0;
    hits.replaceChildren();status.textContent='';refresh();
  }
  function draw(){
    status.textContent=!total?'高德未返回地点，请确认城市，或只输入品牌简称。可在「地图和剪贴板」测试配置。':
      '高德返回 '+total+' 条 · 可添加 '+rows.length+' 家'+
      (skipped?' · 已收藏 '+skipped+' 家':'')+(filtered?' · 品牌或城市不符 '+filtered+' 条':'')+
      (more?' · 可加载更多':!rows.length&&filtered?'。试试删去分店名或品类词。':'');
    hits.innerHTML=(rows.length?'<div class="row between">'+button('选全部匹配项','selectMatches','accent')+
      button('清空勾选','clearMatches','sub')+'</div>':'')+
      rows.map((a,i)=>`<div class="poi"><label class="row"><input type="checkbox" data-branch="${i}" ${selected.has(i)?'checked':''}>
        <span class="grow">${esc(a.name)}${a.uncertain?'<small class="accent">请核对 · 需单独勾选</small>':''}
        <small>${esc([a.city,a.district,a.street].filter(Boolean).join(' · '))}</small></span></label></div>`).join('')+
      (more?button('加载更多','nextBranches','light full'):'');
    refresh();
  }
  async function find(next=false){
    if(busy)return;
    const brand=query.value.trim(),local=cityName(cityField.value.trim());
    if(!brand||!local){status.textContent='请填写品牌关键词和城市';return}
    if(!next)reset();
    const ticket=++run;
    busy=true;refresh();status.textContent='正在搜索'+local+'的门店…';
    try{
      const result=await search(brand,local,page+1);
      if(ticket!==run||!hits.isConnected)return;
      total+=result.rows.length;
      for(const p of result.rows){
        const a=candidate(p,brand,local);
        if(!a){filtered++;continue}
        if(knownBranch(rows,a,brand))continue;
        if(knownBranch(shop.addresses,a,shop.name)){skipped++;continue}
        if(norm(brand)!==norm(shop.name))a.uncertain=true;
        rows.push(a);
      }
      page++;more=result.more;draw();
    }catch(e){if(ticket===run)status.textContent=e.message}
    finally{if(ticket===run){busy=false;refresh()}}
  }
  for(const field of [query,cityField]){
    field.oninput=reset;
    field.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){field.blur();find()}};
  }
  hits.onchange=e=>{
    const i=Number(e.target.dataset.branch);
    if(e.target.checked)selected.add(i);else selected.delete(i);
    refresh();
  };
  if(city)find();else status.textContent='填写城市后搜索同品牌门店';
  return {
    findBranches:()=>find(),nextBranches:()=>find(true),
    selectMatches(){rows.forEach((a,i)=>{if(!a.uncertain)selected.add(i)});draw()},
    clearMatches(){selected.clear();draw()},
    async addBranches(){
      if(busy||!selected.size)return;
      const addresses=[...shop.addresses];
      for(const i of selected){
        const a=rows[i];
        if(!knownBranch(addresses,a,shop.name))addresses.push({...a,id:crypto.randomUUID?.()??Utils.uuid()});
      }
      const next={...shop,addresses};
      busy=true;refresh();
      if(await replaceShop(next)){if(hits.isConnected&&$('dialog').open)manage(next)}
      else{busy=false;refresh();status.textContent='保存失败，请重试'}
    }
  };
}
