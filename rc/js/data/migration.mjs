import {dpURL,shopId} from '../services/dianping.mjs';
// Pure v44 → v2 projection. No IndexedDB access and no writes to the source.
function requireValue(ok, message) {
  if (!ok) throw new Error(message);
}
const list = (rows, key) => rows.flatMap(r => r[key] || []);
const unique = values => [...new Set(values)];
const one = values => values.length === 1 ? values[0] : null;
const opinions = ['myRating', 'pricePerPerson', 'cuisine'];
const fields = ['status', 'region', ...opinions];
function values(rows, key) {
  return unique(rows.map(r => r[key]).filter(v => v != null && v !== ''));
}
function validateRows(rows, table, key = 'id') {
  requireValue(Array.isArray(rows), '缺少有效数据表 ' + table);
  const seen = new Set();
  for (const r of rows) {
    const id = r?.[key];
    requireValue(typeof id === 'string' && id.trim() && !seen.has(id), table + ' 编号缺失或重复');
    seen.add(id);
  }
  return seen;
}

function validate(source) {
  requireValue(source?.version === 1, '仅接受 v44 的 version 1 备份');
  validateRows(source.restaurants, 'restaurants');
  validateRows(source.wishes, 'wishes');
  validateRows(source.meta ?? [], 'meta', 'key');
  const photos = validateRows(source.photos ?? [], 'photos');
  for (const r of source.restaurants) {
    requireValue(typeof r.name === 'string' && r.name.trim() &&
      ['wishlist', 'approved'].includes(r.status), '餐厅名称或状态异常 ' + r.id);
    for (const k of ['brand','region','myRating','notes','cuisine','lastVisitAt','addedAt']) {
      requireValue(r[k] == null || typeof r[k] === 'string', '无效字段 ' + k);
    }
    for (const k of ['photos', 'links', 'tags', 'scene']) {
      requireValue(r[k] == null || Array.isArray(r[k]), '无效列表 ' + k);
    }
    requireValue(r.visitCount == null || (Number.isSafeInteger(r.visitCount) && r.visitCount >= 0), '到访次数异常');
    for (const link of r.links || []) requireValue(typeof link?.url === 'string', '链接异常 ' + r.id);
    for (const id of r.photos || []) requireValue(typeof id === 'string', '照片编号异常');
    const loc = r.location;
    requireValue(!loc || (Number.isFinite(loc.lat) && Math.abs(loc.lat) <= 90 &&
      Number.isFinite(loc.lng) && Math.abs(loc.lng) <= 180), '坐标异常 ' + r.id);
  }
  return photos;
}

export function preview(source) {
  const photos = validate(source);
  const groups = new Map();
  for (const r of source.restaurants) {
    const brand = r.brand?.trim();
    if (!brand) continue;
    if (!groups.has(brand)) groups.set(brand, []);
    groups.get(brand).push(r);
  }
  const candidates = [];
  for (const [brand, rows] of groups) {
    if (rows.length < 2) continue;
    const conflicts = fields.filter(key => values(rows, key).length > 1);
    candidates.push({ brand, members: rows.map(r => r.id), conflicts });
  }
  const missing = unique(list(source.restaurants,'photos')).filter(id => !photos.has(id));
  const ids = new Set(source.restaurants.map(r => r.id));
  const detached = source.wishes.filter(w => w.linkedRestaurantId && !ids.has(w.linkedRestaurantId));
  return { candidates, missing, detached: detached.map(w => w.id), textOnly: source.includePhotos === false };
}

// No implicit grouping by name. Each explicitly confirmed array is one restaurant.
// Any unselected member, including a namesake, becomes a standalone restaurant.
export function project(source, selections = []) {
  const report = preview(source);
  const byId = new Map(source.restaurants.map(r => [r.id, r]));
  const selected = new Set();
  const groups = selections.map(ids => {
    requireValue(Array.isArray(ids) && ids.length >= 2, '合并至少需要两条记录');
    const rows = ids.map(id => {
      requireValue(byId.has(id) && !selected.has(id), '重复选择或未知记录 ' + id);
      selected.add(id);
      return byId.get(id);
    });
    const brand = rows[0].brand?.trim();
    requireValue(brand && rows.every(r => r.brand?.trim() === brand), '不能合并不同品牌');
    return rows.sort((a,b) => a.id < b.id ? -1 : 1);
  });
  for (const r of source.restaurants) if (!selected.has(r.id)) groups.push([r]);

  const mapping = new Map();
  const restaurants = groups.map(rows => {
    const head = rows[0], merged = rows.length > 1;
    const id = head.id;
    const addresses = rows.map(r => {
      const url=(r.links || []).map(link=>dpURL(link.url)).find(Boolean) || '';
      mapping.set(r.id, { restaurantId: id, addressId: r.id });
      return {
        id: r.id, name: r.name, city: r.region || '', district: '', street: r.address || '',
        location: r.location ?? null, amapId: null, url, dianpingId: shopId(url) || null, dianpingRating: null,
        pricePerPerson: r.pricePerPerson ?? null, links: r.links || [],
      };
    });
    const conflicts = opinions.filter(k => values(rows,k).length > 1);
    const notes = rows.map(r => {
      const rating = conflicts.includes('myRating') ? r.myRating : '';
      const line = [rating, r.notes].filter(Boolean).join(' · ');
      return line && merged ? '【' + r.name + '】' + line : line;
    }).filter(Boolean).join('\n');
    return separateBranchNotes({
      id, name: merged ? head.brand.trim() : head.name, addresses,
      status: rows.some(r => r.status === 'approved') ? 'visited' : 'wishlist',
      myRating: one(values(rows,'myRating')) || '',
      cuisine: one(unique(values(rows,'cuisine').map(c => c === '茶饮' ? '咖啡茶饮' : c))) || '',
      subcategory: '', pricePerPerson: one(values(rows,'pricePerPerson')),
      scene: unique(list(rows,'scene')), tags: unique(list(rows,'tags')), dishes: [],
      photos: unique(list(rows,'photos')), links: [], notes,
      addedAt: values(rows,'addedAt').sort()[0] || null,
      lastVisitAt: values(rows,'lastVisitAt').sort().pop() || null,
      visitDates: values(rows,'lastVisitAt').sort(),
      visitCount: rows.reduce((n,r) => n + (r.visitCount || 0), 0),
      legacy: { conflicts, records: rows },
    });
  });
  const wishes = source.wishes.map(w => {
    const ref = mapping.get(w.linkedRestaurantId);
    return { ...w, archived: true, legacyRestaurantId: w.linkedRestaurantId ?? null,
      linkedRestaurantId: ref?.restaurantId ?? null, linkedAddressId: ref?.addressId ?? null };
  });
  const addresses = list(restaurants, 'addresses');
  const counts = {
    before: source.restaurants.length, restaurants: restaurants.length,
    addresses: addresses.length, unlocated: addresses.filter(a=>!a.location).length,
    links: list(addresses,'links').length, wishes: wishes.length, photos: source.photos?.length || 0,
  };
  requireValue(mapping.size === counts.before && counts.addresses === counts.before &&
    counts.links === list(source.restaurants,'links').length, '核对失败，停止迁移');
  return { version: 2, restaurants, wishes, counts, report };
}

// v44 sometimes kept the street in the free-text note. Only split lines
// traceable to the original merged records. Keep the source for recovery.
export function separateBranchNotes(shop) {
  const cleaned=extractAddresses(shop);
  if(!cleaned.notes||cleaned.addresses.length<2)return cleaned;
  const rows=cleaned.legacy?.records;
  const lines=cleaned.notes.split('\n');
  const groups=new Map();
  // Match only whole generated lines, never remove free-form branch comments.
  const source=rows?.length>1?rows:cleaned.addresses;
  for(const row of source){
    const prefix='【'+row.name+'】';
    const matches=lines.flatMap((line,i)=>line.startsWith(prefix)?[i]:[]);
    if(matches.length!==1)continue;
    const index=matches[0];
    const text=lines[index].slice(prefix.length).trim();
    const rating=cleaned.legacy?.conflicts?.includes('myRating')&&row.myRating||'';
    const lead=rating?rating+' · ':'';
    const note=text.slice(lead.length).trim();
    if(!note||!text.startsWith(lead))continue;
    if(rows?.length>1){
      const original=row.notes?.trim();
      if(!original||!(original===note||cleaned.legacy.branchNotesFixed&&
        original.split('\n').slice(1).join('\n').trim()===note))continue;
    }
    if(cleaned.addresses.some(a=>a.street?.trim()===note))continue;
    if(!groups.has(note))groups.set(note,[]);
    groups.get(note).push({index,prefix,rating,name:row.name});
  }
  let changed=false;
  for(const [note,entries] of groups){
    if(entries.length<2||new Set(entries.map(e=>e.index)).size!==entries.length)continue;
    const common=entries.length===source.length;
    if(!common&&!rows?.length)continue;
    const shared=common?note:'【'+entries.map(e=>e.name).join('、')+'】'+note;
    for(const {index,prefix,rating} of entries)lines[index]=rating?prefix+rating:null;
    const first=entries[0].index;
    lines[first]=[shared,lines[first]].filter(Boolean).join('\n');
    changed=true;
  }
  return changed?{...cleaned,notes:lines.filter(line=>line!==null).join('\n')}:cleaned;
}

function extractAddresses(shop) {
  const rows=shop.legacy?.records;
  if(!Array.isArray(rows)||rows.length<2||!shop.notes||shop.legacy.branchNotesFixed)return shop;
  const lines=shop.notes.split('\n');
  const replacements=new Map();
  for(const row of rows){
    const address=shop.addresses.find(a=>a.id===row.id);
    if(!address||!row.notes)continue;
    const prefix='【'+row.name+'】';
    const rating=shop.legacy.conflicts?.includes('myRating')&&row.myRating||'';
    const first=row.notes.split('\n')[0], street=first.trim();
    const existing=address.street?.trim();
    if(!street||existing&&existing!==street)continue;
    if(!existing){
      // Require a street number and a location-like ending. Leave ambiguous prose alone.
      if(!/^[^，。！？；！、,;!?\n]{1,36}(?:路|街|道|巷|里|弄|村|段|坊|横街|马路)[东西南北一二三四五六七八九十中段\s-]*\d+(?:[-之号]\d+)*号/.test(street)||
        !/(?:号|楼|层|铺|室|座|栋|门|口|侧|旁|附近|店|自编\d+[)）]|[A-Za-z]\d+)$/u.test(street)||
        /喜欢|推荐|回访|排队|好吃|难吃|服务|味道|不错|打卡|不去|想去|一般|踩雷/.test(street))continue;
    }
    const generated=prefix+(rating?rating+' · ':'')+first;
    const i=lines.indexOf(generated);
    if(i<0||lines.lastIndexOf(generated)!==i)continue;
    const rest=row.notes.split('\n').slice(1);
    if(rest.some((s,j)=>lines[i+1+j]!==s))continue;
    lines[i]=rating?prefix+rating:rest.length?prefix+lines[i+1]:null;
    if(!rating&&rest.length)lines[i+1]=null;
    replacements.set(address.id,street);
  }
  if(!replacements.size)return shop;
  return {...shop,legacy:{...shop.legacy,branchNotesFixed:true},
    notes:lines.filter(line=>line!==null).join('\n').trim(),
    addresses:shop.addresses.map(a=>replacements.has(a.id)&&!a.street?.trim()?{...a,street:replacements.get(a.id)}:a)};
}
