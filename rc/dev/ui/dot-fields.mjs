export const kinds={add:'收藏餐厅',branch:'添加分店',visit:'记录到访',rate:'调整评价',dish:'补充推荐菜',note:'追加笔记',price:'更新人均'};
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
  if(x.kind==='rate')requireValue(['心头好','不错','一般','踩雷'].includes(x.value),'请选择评价');
  if(x.kind==='price')requireValue(/^\d{1,5}(\.\d{1,2})?$/.test(x.value)&&Number(x.value)>0,'请填写有效人均');
  if(x.kind==='visit')requireValue(/^\d{4}-\d\d-\d\d$/.test(x.date),'请填写到访日期');
  if(['note','dish'].includes(x.kind))requireValue(x.value,'请填写内容');
  return x;
}
