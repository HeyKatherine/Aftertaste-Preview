import { project } from './migration.mjs';

const tables = ['restaurants','wishes','photos','meta'];
const stores = [...tables, 'migration'];

function result(request) {
  return new Promise((resolve,reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function finished(tx) {
  return new Promise((resolve,reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error || new Error('事务已取消'));
  });
}

// Supply a v44 handle explicitly. Never open or upgrade the live DB at startup.
export async function readLegacy(db) {
  if (db.version !== 1 || db.objectStoreNames.contains('migration')) throw new Error('旧库版本错误');
  const tx = db.transaction(tables, 'readonly');
  const [restaurants, wishes, photos, meta] = await Promise.all([
    ...tables.map(t => result(tx.objectStore(t).getAll())), finished(tx),
  ]);
  return { version: 1, includePhotos: true, restaurants, wishes, photos, meta };
}

export async function openV2(name = 'aftertaste-v2-preview') {
  if (!name.startsWith('aftertaste-v2-')) throw new Error('必须使用独立 v2 库');
  const request = indexedDB.open(name, 1);
  request.onupgradeneeded = () => {
    for (const key of stores) {
      request.result.createObjectStore(key, { keyPath: ['meta','migration'].includes(key) ? 'key' : 'id' });
    }
  };
  const db = await result(request);
  db.onversionchange = () => db.close();
  return db;
}

export async function normalizePhoto(photo) {
  let blob = photo.blob;
  if (!(blob instanceof Blob)) {
    const match = /^data:(image\/(?:jpeg|png|gif|webp));base64,(.+)$/i.exec(photo.dataUrl || '');
    if (!match) throw new Error('照片格式错误 ' + photo.id);
    const raw = atob(match[2]);
    blob = new Blob([Uint8Array.from(raw, ch => ch.charCodeAt(0))], {type: match[1]});
  }
  if (!blob.size || (photo.size != null && photo.size !== blob.size)) throw new Error('照片大小不符 ' + photo.id);
  const image = await createImageBitmap(blob);
  image.close();
  return { id: photo.id, blob, size: blob.size, createdAt: photo.createdAt ?? null };
}

export async function snapshot(input) {
  const source = structuredClone(input);
  const photos = [];
  for (const p of source.photos || []) photos.push(await normalizePhoto(p));
  return { ...source, photos };
}

// Serialise writers through the migration store. On any failure even synchronous
// clone/key errors must abort, otherwise a partial prefix could commit.
async function write(db, fn) {
  const tx = db.transaction(stores, 'readwrite');
  const done = finished(tx);
  try {
    const value = await fn(name => tx.objectStore(name));
    await done;
    return value;
  } catch (error) {
    try { tx.abort(); } catch { /* already aborted */ }
    await done.catch(() => {});
    throw error;
  }
}

export async function migrate(db, source, selections = [], { allowTextOnly = false } = {}) {
  const input = structuredClone(source);
  selections = structuredClone(selections);
  const projected = project(input, selections);
  if (projected.report.missing.length) throw new Error('缺少关联照片，请改用完整备份');
  if (projected.report.textOnly && !allowTextOnly) throw new Error('文字备份需要明确确认');
  const original = await snapshot(input);
  const rows = {
    restaurants: projected.restaurants, wishes: projected.wishes, photos: original.photos,
    meta: original.meta || [],
  };
  return write(db, async store => {
    const existing = await result(store('migration').get('state'));
    if (existing) throw new Error('已有迁移快照，禁止重复写入');
    const sizes = await Promise.all(tables.map(t => result(store(t).count())));
    if (sizes.some(Boolean)) throw new Error('目标库非空，禁止覆盖');
    store('migration').add({key:'snapshot', original});
    for (const t of tables) for (const row of rows[t]) store(t).add(row);
    const counts = await Promise.all(tables.map(t => result(store(t).count())));
    if (counts.some((n,i) => n !== rows[tables[i]].length)) throw new Error('写入核对失败');
    const state = {key:'state', active:2, selections, counts:projected.counts, createdAt:new Date().toISOString()};
    store('migration').add(state);
    return state;
  });
}

export function status(db) {
  return result(db.transaction('migration').objectStore('migration').get('state'));
}

// Rollback changes the read target, never overwrites v44 or destroys v2 records.
export function activate(db, version) {
  return write(db, async store => {
    const state = await result(store('migration').get('state'));
    if (!state || ![1,2].includes(version) || !await result(store('migration').count('snapshot'))) {
      throw new Error('没有可切换的快照');
    }
    state.active = version;
    store('migration').put(state);
    return state;
  });
}

export async function readActive(db) {
  const tx = db.transaction(stores, 'readonly');
  const state = await result(tx.objectStore('migration').get('state'));
  if (!state) return null;
  if (state.active === 1) return (await result(tx.objectStore('migration').get('snapshot'))).original;
  const data = await Promise.all(tables.map(t => result(tx.objectStore(t).getAll())));
  return { version:2, ...Object.fromEntries(tables.map((t,i) => [t,data[i]])) };
}
