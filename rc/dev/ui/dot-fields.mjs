export const kinds={album:'添加餐厅照片',visitPhotos:'到访配图',profile:'编辑餐厅档案',add:'收藏餐厅',branch:'添加分店',visit:'记录到访',rate:'调整评价',dish:'补充推荐菜',note:'追加笔记',price:'更新人均'};
export const requireValue=(ok,msg)=>{if(!ok)throw Error(msg)};
export function requestFields(input){
  requireValue(input&&Object.hasOwn(kinds,input.kind),'操作无效');
  const x={kind:input.kind};
  for(const field of ['name','value','city','street','date','category','branch']){
    const value=input[field]??'';
    requireValue(typeof value==='string'&&value.length<=(field==='value'?3000:180),'内容无效或过长');
    x[field]=value.trim();
  }
  requireValue(x.name,'需要餐厅名');
  if(x.kind!=='add'){
    requireValue(Number.isSafeInteger(input.id),'请选择食单里的餐厅');
    x.id=input.id;
  }
  if(x.kind==='profile')return {kind:x.kind,name:x.name,id:x.id,changes:profileChanges(input.changes)};
  if(x.kind==='rate')requireValue(['心头好','不错','一般','踩雷'].includes(x.value),'请选择评价');
  if(x.kind==='price')requireValue(/^\d{1,5}(\.\d{1,2})?$/.test(x.value)&&Number(x.value)>0,'请填写有效人均');
  if(['album','visitPhotos'].includes(x.kind)){
    const photos=input.photos;
    requireValue(Array.isArray(photos)&&photos.length>=1&&photos.length<=3,'请选择 1 至 3 张照片');
    for(const data of photos){
      requireValue(typeof data==='string'&&data.length<=184000&&/^\/9j\/[a-zA-Z0-9+/]*={0,2}$/.test(data)&&data.length%4===0,'照片格式或大小不符合要求');
      requireValue(atob(data.slice(-8)).endsWith('\xff\xd9'),'照片不完整');
    }
    x.photos=photos;
  }
  if(x.kind==='visit'||x.kind==='visitPhotos')requireValue(/^\d{4}-\d\d-\d\d$/.test(x.date),'请填写到访日期');
  if(['note','dish'].includes(x.kind))requireValue(x.value,'请填写内容');
  return x;
}

// Only public, restaurant-level fields are editable. Keep the old value for conflicts.
export const profileLabels={name:'店名',category:'我的分类',subcategory:'点评分类',price:'人均',rating:'我的评价',dishes:'推荐菜',scenes:'适合场景'};
export function profileValues(row){
  return {name:row.name,category:row.category,subcategory:row.subcategory,price:String(row.price??''),
    rating:row.status==='去过'&&row.rating!=='去过'?row.rating:'',
    dishes:row.dishes.join('、'),scenes:row.scenes.join('、')};
}
function profileChanges(input){
  requireValue(input&&typeof input==='object'&&!Array.isArray(input),'请填写改动');
  requireValue(Object.keys(input).every(k=>Object.hasOwn(profileLabels,k)),'不支持修改该项');
  const changes={};
  for(const key of Object.keys(profileLabels)){
    if(!Object.hasOwn(input,key))continue;
    const {before,after}=input[key]||{};
    requireValue([before,after].every(v=>typeof v==='string'&&v.length<=3000),'内容无效或过长');
    let value=after.trim();
    if(key==='name')requireValue(value,'请填写新店名');
    if(key==='price'&&value){
      requireValue(/^\d{1,5}(\.\d{1,2})?$/.test(value)&&Number(value)>0,'请填写有效人均');
      value=String(Number(value));
    }
    if(key==='rating')requireValue(['','心头好','不错','一般','踩雷'].includes(value),'请选择评价');
    if(['dishes','scenes'].includes(key)){
      value=[...new Set(value.split(/[、，,\n]/).map(v=>v.trim()).filter(Boolean))].join('、');
    }else requireValue(value.length<=180&&!/[\r\n]/.test(value),'单项内容过长或含换行');
    if(value!==before)changes[key]={before,after:value};
  }
  requireValue(Object.keys(changes).length,'没有要修改的内容');
  return changes;
}
