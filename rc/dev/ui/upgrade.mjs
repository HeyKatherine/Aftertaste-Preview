import {ratingName} from './collection.mjs?v=7i';
import {shareDefaults} from './supplement.mjs?v=7h';
import {analyse,checkPhotos,review} from '../../js/data/review.mjs?v=7b';

export function upgrade({dialog,sheet,esc,install,copies=0}){
  sheet('旧版备份迁移预览','<div class="upgrade"></div>');
  dialog.classList.add('editing');
  const root=dialog.querySelector('.upgrade');
  const $=s=>root.querySelector(s);
  const all=s=>[...root.querySelectorAll(s)];
  const action=(key,name,style='solid')=>'<button type="button" class="'+style+' full" data-step="'+key+'">'+name+'</button>';
  const box=(title,body)=>'<section><b>'+title+'</b>'+body+'</section>';
  const line=text=>'<p>'+esc(text)+'</p>';
  const hint='<p class="sub">仅在本机读取，确认前不会写入。关闭预览后清除本次选择。</p>';
  const show=html=>{root.innerHTML=html;dialog.scrollTop=0;};
  const photos=new Map();
  let source,info,result,bad,selected,dishes,choices=new Map();
  const active=()=>dialog.open&&root.isConnected;
  dialog.addEventListener('close',()=>{root.remove();photos.clear();source=info=result=null;},{once:true});
  function start(){
    source=info=result=null;
    photos.clear();choices.clear();
    show('<h3>1 / 3　读取旧版备份</h3>'+hint+
      (copies?box('已有 '+copies+' 份独立副本',line('再次确认导入会另建副本，占用额外的本机空间。之前的修改不会合并或覆盖。')):'')+
      box('在旧版「设置」导出完整备份',line('选择含照片的 JSON 文件。文字备份也可预览，但无法核对照片。')+
      '<input aria-label="选择旧版备份" type="file" accept=".json,application/json">')+
      '<p role="status"></p>');
    $('input').onchange=read;
  }
  async function read(e){
    const file=e.target.files[0];
    if(!file)return;
    e.target.disabled=true;
    const status=$('[role=status]');
    status.textContent='正在读取备份…';
    try{
      const data=JSON.parse(await file.text());
      if(!active())return;
      info=analyse(data);
      source=data;
      // Leave the file untouched. Release credentials and image payloads in our parsed copy.
      delete source.meta;
      bad=await checkPhotos(source,(i,n)=>{
        status.textContent='核对照片 '+(i+1)+' / '+n;
        return active();
      },(i,photo)=>{
        if(install&&photo&&active())photos.set(photo.id,photo.blob);
        data.photos[i]={id:data.photos[i].id};
      });
      if(!active())return;
      selected=info.candidates.map(()=>new Set());
      dishes=new Set();
      groups();
    }catch(err){
      if(!active())return;
      start();
      $('[role=status]').textContent=err instanceof SyntaxError?'文件不是有效的 JSON，请重新导出。':'无法读取备份 · '+err.message;
    }
  }
  function warnings(){
    const {missing,detached,textOnly}=info.report;
    const problems=[textOnly?'文字备份，照片未核验':'',missing.length?'缺少 '+missing.length+' 张照片':'',
      bad.length?bad.length+' 张照片无法解码或大小不符':'',detached.length?detached.length+' 条心愿失去原关联，将单独归档':''].filter(Boolean);
    if(!problems.length)return '';
    const affected=new Set([...missing,...bad]);
    const names=source.restaurants.filter(r=>r.photos?.some(id=>affected.has(id))).map(r=>r.name);
    return box('需要留意',line(problems.join(' · '))+(names.length?'<details><summary>受影响的餐厅</summary>'+line(names.join('、'))+'</details>':''));
  }
  const check=(attr,label,on)=>'<label><input type="checkbox" '+attr+(on?' checked':'')+'> '+esc(label)+'</label>';
  function groups(){
    show('<h3>2 / 3　确认合并范围</h3>'+
      line(source.restaurants.length+' 条餐厅记录 · '+source.photos.length+' 张照片 · '+source.wishes.length+' 条心愿')+
      warnings()+box('可合并品牌 · '+info.candidates.length,line('每组勾选两家以上才合并。未勾选的门店保持独立。')+
      info.candidates.map(({rows,brand,inferred},i)=>'<details><summary>'+esc(brand)+' · '+rows.length+' 家 · '+(inferred?'店名推测':'品牌相同')+'</summary>'+
        action('all-'+i,'全选 / 取消','light')+rows.map((r,j)=>check('data-group="'+i+'" value="'+j+'"',
          [r.name,r.region,ratingName(r.myRating),r.cuisine,r.pricePerPerson!=null?'¥'+r.pricePerPerson:''].filter(Boolean).join(' · '),selected[i].has(r.id))).join('')+'</details>').join(''))+
      box('心愿转菜品 · '+info.linked.length,line('全部心愿均会归档。勾选后还会将心愿原文加入对应餐厅的菜品关键词。')+
        (info.linked.length?'<details><summary>选择要保留为菜品的心愿</summary>'+info.linked.map((w,i)=>check('data-wish="'+i+'"',w.content+' → '+info.byId.get(w.linkedRestaurantId).name,dishes.has(w.id))).join('')+'</details>':''))+
      action('confirm','下一步 · 核对评价、人均和分类')+action('reset','重新选文件','sub'));
  }
  root.onchange=e=>{
    const el=e.target;
    const {group,wish}=el.dataset;
    if(group!=null||wish!=null){
      const set=group!=null?selected[group]:dishes;
      const id=group!=null?info.candidates[group].rows[el.value].id:info.linked[wish].id;
      if(el.checked)set.add(id);else set.delete(id);
    }
  };
  function select(title,key,options,value){
    return '<label>'+title+'<select data-field="'+key+'">'+[...new Set(['',...options,value])].map(v=>
      '<option value="'+esc(v)+'"'+(v===value?' selected':'')+'>'+esc((key==='myRating'?ratingName(v):v)||'暂不指定')+'</option>').join('')+'</select></label>';
  }
  const signature=r=>JSON.stringify(r.addresses.map(a=>a.id));
  function confirm(){
    result=review(source,selected.filter(s=>s.size>=2).map(s=>[...s]),dishes);
    const issues=[];
    result.restaurants.forEach((r,i)=>{
      const prices=[...new Set(r.addresses.map(a=>a.pricePerPerson).filter(Number.isFinite))];
      r=result.restaurants[i]=shareDefaults(r);
      if(prices.length>1)r.pricePerPerson=null;
      Object.assign(r,choices.get(signature(r)));
      const records=r.legacy.records;
      const ratings=records.map(t=>t.myRating).filter(Boolean);
      const categories=records.map(t=>t.cuisine).filter(Boolean);
      const rating=new Set(ratings).size>1;
      const category=new Set(categories.map(c=>c==='茶饮'?'咖啡茶饮':c)).size>1||categories.some(c=>c!=='茶饮'&&!Constants.CUISINES.includes(c));
      if(!rating&&!category&&prices.length<2)return;
      issues.push('<section data-index="'+i+'"><b>'+esc(r.name)+'</b>'+
        records.map(t=>line([t.name,ratingName(t.myRating),t.cuisine,Number.isFinite(t.pricePerPerson)?'¥'+t.pricePerPerson:''].filter(Boolean).join(' · '))).join('')+
        (prices.length>1?select('品牌人均（元）','pricePerPerson',prices.map(String),String(r.pricePerPerson??'')):'')+
        (rating?select('品牌评价','myRating',[...Constants.RATINGS,...ratings],r.myRating):'')+
        (category?select('餐厅分类','cuisine',[...Constants.CUISINES,...categories],r.cuisine):'')+'</section>');
    });
    const tea=source.restaurants.filter(r=>r.cuisine==='茶饮').length;
    show('<h3>3 / 3　核对评价、人均和分类 · '+issues.length+'</h3>'+
      (tea?line(tea+' 条旧「茶饮」分类对应新版「咖啡茶饮」。'):'')+
      line(issues.length?'合并后各门店共享品牌评价、人均和分类。有差异的项目可以暂不指定，原始资料保留在迁移记录中。':'没有需要调整的评价、人均或分类。')+
      issues.join('')+action('report','查看迁移预览')+action('groups','返回调整合并','light'));
  }
  function rememberChoices(){
    for(const el of all('[data-index]')){
      const r=result.restaurants[el.dataset.index];
      const patch={};
      for(const field of el.querySelectorAll('select'))patch[field.dataset.field]=
        field.dataset.field==='pricePerPerson'?(field.value===''?null:Number(field.value)):field.value;
      choices.set(signature(r),patch);
      Object.assign(r,patch);
    }
  }
  function report(){
    rememberChoices();
    const c=result.counts;
    const {missing,textOnly}=info.report;
    show('<h3>迁移预览 · 未写入</h3>'+
      box(c.before+' 条旧记录 → '+c.restaurants+' 家餐厅',
        line('已核对 '+c.addresses+' 个地址 · '+c.links+' 条外链 · '+result.visits+' 次到访')+
        line(c.unlocated+' 个地址待定位 · '+c.wishes+' 条心愿归档 · '+dishes.size+' 条转菜品')+
        line(textOnly?'文字备份，未核验图片':(c.photos-bad.length)+' 张照片通过解码 · '+(bad.length+missing.length)+' 张缺失或异常'))+
      warnings()+(install&&!textOnly&&!missing.length&&!bad.length&&c.restaurants?
        box('导入这份备份',line('确认后另存独立副本，可在「我的回味 → 切换食单」返回之前的收藏。请保留旧版完整备份。')+
          action('install','创建独立副本并进入新版')+'<p role="status"></p>'):
        line(install?'导入需要至少一家餐厅和照片齐全的完整备份。':'浏览器存储不可用，本次仅预览。'))+
      action('confirm','调整评价、人均和分类','light')+action('groups','调整合并和心愿','light')+
      '<h3>核对餐厅明细</h3><input type="search" placeholder="搜索餐厅、分店或菜品" aria-label="搜索迁移结果"><div id="reviewRows"></div>'+
      '<details><summary>心愿归档 · '+c.wishes+'</summary>'+result.wishes.map(w=>line((w.content||'未命名')+' · '+(info.byId.get(w.linkedAddressId)?.name||'未关联'))).join('')+'</details>'+
      action('reset','重新选文件','sub'));
    $('input').oninput=renderRows;
    renderRows();
  }
  function renderRows(){
    const q=$('input').value.trim().toLowerCase();
    $('#reviewRows').innerHTML=result.restaurants.filter(r=>[r.name,...r.dishes,...r.addresses.map(a=>a.name)].some(v=>v.toLowerCase().includes(q))).map(r=>
      '<details><summary>'+esc(r.name)+' · '+r.addresses.length+' 个地址</summary>'+
      line([r.status==='visited'?'去过':'想去',ratingName(r.myRating),r.cuisine,r.pricePerPerson!=null?'¥'+r.pricePerPerson+'/人':'',r.visitCount+' 次',r.lastVisitAt,r.photos.length+' 个照片引用'].filter(Boolean).join(' · '))+
      (r.dishes.length?line('菜品 · '+r.dishes.join('、')):'')+
      (r.notes?line(r.notes):'')+r.addresses.map(a=>line([a.name,a.city,a.street,a.location?'已定位':'待定位',a.url?'大众点评':'',a.links.length+' 条外链'].filter(Boolean).join(' · '))).join('')+'</details>').join('')||line('暂无匹配餐厅');
  }
  root.onclick=async e=>{
    const key=e.target.closest('[data-step]')?.dataset.step;
    if(!key)return;
    if(key==='groups')rememberChoices();
    if(key==='install'){
      if(!install||!window.confirm('在当前浏览器创建独立收藏库？请保留原备份。现有收藏不会被覆盖。'))return;
      const status=$('[role=status]');
      const controls=[...dialog.querySelectorAll('button')];
      controls.forEach(b=>b.disabled=true);
      status.textContent='正在保存餐厅和照片，请保持页面打开…';
      const lock=e=>{e.preventDefault();e.stopPropagation();};
      dialog.addEventListener('cancel',lock);
      dialog.addEventListener('click',lock,true);
      try{await install(result,photos);}
      catch(err){
        status.textContent=err.name==='ConstraintError'?'另一页面刚刚创建了副本，请刷新后再试。':
          err.name==='QuotaExceededError'?'设备空间不足，请清理空间后重试。':'创建失败 · '+err.message;
      }finally{
        dialog.removeEventListener('cancel',lock);
        dialog.removeEventListener('click',lock,true);
        controls.forEach(b=>b.disabled=false);
      }
      return;
    }
    if(key.startsWith('all-')){
      const items=all('[data-group="'+key.slice(4)+'"]');
      const on=items.some(el=>!el.checked);
      for(const el of items){el.checked=on;el.dispatchEvent(new Event('change',{bubbles:true}));}
      return;
    }
    try{({reset:start,groups,confirm,report})[key]();}
    catch(err){
      show('<h3>无法完成核对</h3>'+line(err.message)+hint+action('reset','重新选文件'));
    }
  };
  start();
}
