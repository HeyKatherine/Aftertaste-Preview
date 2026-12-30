import {cityIndex} from './dianping-cities.mjs';

const cities = '广州 深圳 上海 北京 佛山 东莞 珠海 中山 惠州 清远 肇庆 江门 汕头 杭州 南京 重庆 天津 成都 武汉 苏州 西安 长沙 厦门 福州 香港 澳门'.split(' ');
export const norm = s => (s||'').normalize('NFKC').toLowerCase().replace(/[\s·•()\-]/g,'');
export function dpURL(raw) {
  try {
    const u=new URL(raw);
    if (!/^https?:$/.test(u.protocol)||u.username||u.password||
      !/(^|\.)dianping\.com$/.test(u.hostname)) return '';
    return u.href;
  } catch { return ''; }
}
export function shopId(url) {
  if(!dpURL(url)) return '';
  const u=new URL(url);
  return u.pathname.match(/\/(?:shopinfo|shop)\/([\w-]+)/i)?.[1]||u.searchParams.get('shopId')||'';
}
// Preserve the original share URL as a fallback. Short links have no local shop ID.
export function dianpingAppURL(raw) {
  const url=dpURL(raw);
  if(!url)return '';
  const u=new URL(url);
  const id=shopId(url)||u.searchParams.get('shopuuid')||u.searchParams.get('shopUuid');
  if(!id||!/^[-A-Za-z0-9_]+$/.test(id))return '';
  const params=new URLSearchParams();
  params.set(/^\d+$/.test(id)?'id':'shopuuid',id);
  for(const key of ['cityid','shoptype','shopcategoryid','isoversea']){
    const value=u.searchParams.get(key);
    if(/^\d+$/.test(value))params.set(key,value);
  }
  return 'dianping://shopinfo?'+params;
}
export function cityId(url) {
  if(!dpURL(url))return '';
  for(const [key,value] of new URL(url).searchParams) {
    if(key.toLowerCase()==='cityid' && /^[1-9]\d*$/.test(value))return value;
  }
  return '';
}

// Dianping IDs are independent of AMap adcodes. Never substitute the library's
// most frequent city when a shared link doesn't identify a particular city.
// Keep explicit corrections local to this installation, separate from restaurant backups.
const cityPrefix='aftertaste.city.v1:'+new URL('.',import.meta.url).pathname;
function cleanCity(value){
  const name=(value||'').trim().replace(/特别行政区$|市$/,'');
  return /^[一-鿿]{2,20}$/.test(name)?name:'';
}
function savedCity(id){
  try{return cleanCity(localStorage.getItem(cityPrefix+id));}catch{return '';}
}
export function cityCorrections(){
  const entries={};
  for(let i=0;i<localStorage.length;i++){
    const key=localStorage.key(i);
    if(!key?.startsWith(cityPrefix))continue;
    const id=key.slice(cityPrefix.length);
    if(!/^[1-9]\d*$/.test(id))continue;
    const name=cleanCity(localStorage.getItem(key));
    if(name)entries[id]=name;
  }
  return entries;
}
export function mergeCityCorrections(entries){
  for(const [id,name] of Object.entries(entries)){
    if(!/^[1-9]\d*$/.test(id)||!cleanCity(name)||savedCity(id))continue;
    if(cityIndex[id]?.[0]!==name)localStorage.setItem(cityPrefix+id,cleanCity(name));
  }
}
export function rememberCity(url,city){
  const id=cityId(url),name=cleanCity(city);
  if(!id||!name)return false;
  try{
    if(cityIndex[id]?.[0]===name)localStorage.removeItem(cityPrefix+id);
    else localStorage.setItem(cityPrefix+id,name);
    return true;
  }catch{return false;}
}
export function cityViewport(url,city){
  const row=cityIndex[cityId(url)];
  if(!city)return;
  const centre=row?.[0]===city?row:Object.values(cityIndex).find(r=>r[0]===city&&r.length===3);
  if(centre?.length===3)return centre.slice(1);
}
const areas=[
  ['广州',/^(芳村|珠江新城|体育西路|白鹅潭|天河区|荔湾区|海珠区|越秀区|番禺区|广州塔)/],
  ['深圳',/^(福田区|罗湖区|宝安区|龙岗区|盐田区|深圳湾|华强北|南头古城|蛇口)/],
  ['佛山',/^(顺德区|禅城区|南海区|三水区|高明区|大良(?:商圈|街道)|桂城街道|千灯湖|北滘镇|容桂街道)/],
  ['珠海',/^(香洲区|斗门区|金湾区|拱北口岸)/],
  ['东莞',/^(莞城街道|虎门镇|松山湖)/],
  ['香港',/^(旺角|尖沙咀|铜锣湾|油麻地|九龙塘|九龙城|灣仔|尖沙咀東)/],
  ['澳门',/^(氹仔|凼仔|路氹|澳门半岛)/],
];
export function inferCity(info,shops=[]) {
  const id=cityId(info.url);
  const mapped=id&&(savedCity(id)||cityIndex[id]?.[0]);
  if(mapped)return mapped;
  const address=(info.street||'').trim().replace(/^.{2,8}?省/,'');
  const explicit=address.match(/^([一-鿿]{2,7}?)市(?!场|集)/)?.[1];
  if(explicit)return explicit==='顺德'?'佛山':explicit;
  for(const value of [address,info.district||'',info.branch||'']){
    const area=areas.find(([,re])=>re.test(value));
    if(area)return area[0];
    const city=cities.find(c=>value.startsWith(c)&&
      !/^(?:[东西南北]?(?:路|街|大道|巷|道)|中路)/.test(value.slice(c.length)));
    if(city)return city;
  }
  if(id){
    const seen=new Set(shops.flatMap(r=>r.addresses)
      .filter(a=>a.locationSource==='manual'&&a.city&&cityId(a.url)===id).map(a=>a.city.trim().replace(/市$/,'')));
    // Older imports sometimes stored Guangzhou as a default for an unknown ID.
    if(seen.size===1&&!seen.has('广州'))return [...seen][0];
  }
  return '';
}
export function splitName(title) {
  const m=title.match(/^(.+?)\s*[(（]([^()（）]+(?:店|馆|站|档口))[)）]$/);
  return m?[m[1].trim(),m[2].trim()]:[title,''];
}
const linkPattern=/https?:\/\/[a-z0-9._~:/?#@!$&'*+=%\-]+/gi;
const pricePattern=/^(?:人均[:：]?\s*)?[¥￥]?\s*(\d+(?:\.\d+)?)\s*(?:元?\s*[/／]\s*人|元)$/;
const streetPattern=/路|街|大道|巷|号|层|楼|广场|中心|商场|[0-9]F/i;
export function parseShare(raw) {
  const clean=raw.replace(/\\([:/])/g,'$1').replace(/\\[ \t]*(?=\r?$)/gm,'').replace(/&amp;/g,'&').trim();
  const urls=[...new Set((clean.match(linkPattern)||[]).map(v=>dpURL(v.replace(/[.!?]+$/,''))).filter(Boolean))];
  // Phone shares may put the rating and price together, including on the title line.
  const parts=clean.replace(linkPattern,'').replace(/[\u200b\ufeff\ufe0f]/g,'')
    .replace(/([★☆⭐✮½]+|[0-5](?:\.\d+)?分)\s*[·|丨/｜]?\s*(?=人均|[¥￥])/g,'$1,')
    .replace(/([^★☆⭐✮½\s,，])\s*([★☆⭐✮]{2,}[½]?)(?=\s*[,，\r\n]|$)/g,'$1,$2')
    .split(/[,，\r\n\t]+/).map(s=>s.trim()).filter(Boolean);
  const first=parts.shift()||'';
  const title=first.match(/【([^】]+)】/)?.[1]||(/^(分享|打开|点击|复制|来自|大众点评)/.test(first)?'':first);
  const [name,branch]=splitName(title);
  const info={name,branch,city:'',district:'',street:'',subcategory:'',price:'',stars:'',urls,url:urls[0]||''};
  const rest=[];
  for (const s of parts) {
    const metric=s.replace(/\s+/g,'').replace(/[０-９．]/g,c=>c.normalize('NFKC'));
    const price=metric.match(pricePattern)||metric.match(/^(?:人均[:：]?\s*[¥￥]?|[¥￥])\s*(\d+(?:\.\d+)?)$/);
    if (price) info.price=price[1];
    else if (/^(?:(?:点评)?评分[:：]?)?(?:[★☆⭐½✮]{1,6}|[0-5](?:\.\d+)?分?)$/.test(metric)) info.stars=metric.replace(/^(?:点评)?评分[:：]?/,'');
    else if (/^(?:地址|位置)[:：]/.test(s)) info.street=s.slice(3).trim();
    else if (/^商圈[:：]/.test(s)) info.district=s.slice(3).trim();
    else if (/^(?:分类|菜系)[:：]/.test(s)) info.subcategory=s.slice(3).trim();
    else if (!/^(?:暂无|无评分|打开大众点评|点击|复制|分享|推荐给|来自大众点评)/.test(s)) rest.push(s);
  }
  if (!info.street && rest.length && (rest.length>=3 || streetPattern.test(rest.at(-1)))) {
    info.street=rest.splice(Math.min(2,rest.length-1)).join('，');
  }
  if (rest.length===2) {
    info.district ||= rest[0];
    info.subcategory ||= rest[1];
  } else if(rest.length===1 && rest[0].length<=14) {
    if (categoryFor(rest[0])) info.subcategory ||= rest[0];
    else info.district ||= rest[0];
  }
  info.city=inferCity(info);
  return info;
}
const rules=[
  ['火锅',/火锅|打边炉|椰子鸡/],['咖啡茶饮',/咖啡|茶饮|奶茶|茶馆|果汁|饮品/],
  ['甜点',/面包|烘焙|甜点|甜品|蛋糕|糖水|冰淇淋/],['粤菜',/粤菜|早茶|粤式|广东菜|广州菜|潮汕|顺德|烧腊|烧味|点心/],
  ['日料',/寿司|日料|日本|日式|居酒屋|刺身/],['韩料',/韩国|韩式|韩料/],
  ['东南亚菜',/泰国|越南|东南亚|新加坡|马来西亚/],['川菜湘菜',/川菜|湘菜|四川|湖南菜/],
  ['酒吧',/酒吧|精酿|鸡尾酒/],['烧烤',/烧烤|烤串/],['西餐',/西餐|意大利|法国菜|披萨|牛排/],
  ['轻食快餐',/快餐|小吃|简餐|面馆|粉面|汉堡|轻食|沙拉/],
];
export function categoryFor(sub,overrides={}) {
  return Object.hasOwn(overrides,sub)?overrides[sub]:rules.find(([,re])=>re.test(sub))?.[0]||'';
}
