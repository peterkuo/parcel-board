'use strict';

// Local-only IndexedDB store with safe localStorage fallback, 30-day auto-purge,
// and PBKDF2 + AES-GCM-256 encrypted JSON shift handoff packages.
(function (global) {
  const DB_NAME = 'parcel-board:v1';
  const DB_VERSION = 1;
  const STORE_NAME = 'parcels';
  const SETTINGS_KEY = 'parcel-board:settings:v1';
  const FALLBACK_KEY = 'parcel-board:fallback-parcels:v1';
  const THUMB_TTL_MS = 30 * 24 * 60 * 60 * 1000;

  const DEFAULT_SETTINGS = {
    schemaVersion: 1,
    communityName: '',
    warnDays: 3,
    urgentDays: 7,
    maxFloors: 12,
    doorsPerFloor: 4,
    sound: true,
    showShelf: true,
    overdueOnly: false
  };

  let memoryFallback = [];
  let dbPromise = null;

  function safeGet(key) {
    try { return global.localStorage ? global.localStorage.getItem(key) : null; }
    catch { return null; }
  }
  function safeSet(key, val) {
    try { if (global.localStorage) global.localStorage.setItem(key, val); return true; }
    catch { return false; }
  }
  function safeRemove(key) {
    try { if (global.localStorage) global.localStorage.removeItem(key); }
    catch { /* ignore quota / private mode errors */ }
  }

  function loadSettings() {
    const raw = safeGet(SETTINGS_KEY);
    if (!raw) return Object.assign({}, DEFAULT_SETTINGS);
    try {
      const parsed = JSON.parse(raw);
      return Object.assign({}, DEFAULT_SETTINGS, parsed, {
        schemaVersion: 1,
        warnDays: Math.max(1, Math.min(30, Number(parsed.warnDays) || 3)),
        urgentDays: Math.max(2, Math.min(60, Number(parsed.urgentDays) || 7)),
        maxFloors: Math.max(2, Math.min(40, Number(parsed.maxFloors) || 12)),
        doorsPerFloor: Math.max(1, Math.min(12, Number(parsed.doorsPerFloor) || 4)),
        sound: parsed.sound !== false,
        showShelf: parsed.showShelf !== false,
        overdueOnly: Boolean(parsed.overdueOnly),
        communityName: typeof parsed.communityName === 'string' ? parsed.communityName.slice(0, 40) : ''
      });
    } catch {
      return Object.assign({}, DEFAULT_SETTINGS);
    }
  }

  function saveSettings(next) {
    const clean = Object.assign({}, DEFAULT_SETTINGS, next, { schemaVersion: 1 });
    if (clean.urgentDays <= clean.warnDays) clean.urgentDays = clean.warnDays + 1;
    safeSet(SETTINGS_KEY, JSON.stringify(clean));
    return clean;
  }

  function readFallback() {
    const raw = safeGet(FALLBACK_KEY);
    if (!raw) return memoryFallback.slice();
    try {
      const arr = JSON.parse(raw);
      return Array.isArray(arr) ? arr : [];
    } catch {
      return memoryFallback.slice();
    }
  }

  function writeFallback(rows) {
    memoryFallback = rows.slice();
    if (!safeSet(FALLBACK_KEY, JSON.stringify(rows))) {
      // Strip thumbnails to stay under tight localStorage quota.
      const lean = rows.map(r => Object.assign({}, r, { thumbDataUrl: '', photoPurged: Boolean(r.thumbDataUrl || r.photoPurged) }));
      safeSet(FALLBACK_KEY, JSON.stringify(lean));
    }
  }

  function openDb() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve) => {
      if (typeof indexedDB === 'undefined') return resolve(null);
      let req;
      try { req = indexedDB.open(DB_NAME, DB_VERSION); }
      catch { return resolve(null); }
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    });
    return dbPromise;
  }

  async function getAll() {
    const db = await openDb();
    if (!db) return readFallback();
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).getAll();
        req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
        req.onerror = () => resolve(readFallback());
      } catch {
        resolve(readFallback());
      }
    });
  }

  async function putParcel(record) {
    const db = await openDb();
    if (!db) {
      const rows = readFallback().filter(r => r.id !== record.id);
      rows.push(record);
      writeFallback(rows);
      return record;
    }
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(record);
        tx.oncomplete = () => resolve(record);
        tx.onerror = () => {
          const rows = readFallback().filter(r => r.id !== record.id);
          rows.push(record);
          writeFallback(rows);
          resolve(record);
        };
      } catch {
        resolve(record);
      }
    });
  }

  async function deleteParcel(id) {
    const db = await openDb();
    if (!db) {
      writeFallback(readFallback().filter(r => r.id !== id));
      return;
    }
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).delete(id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  async function replaceAll(records) {
    const db = await openDb();
    if (!db) {
      writeFallback(records);
      return;
    }
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        store.clear();
        for (const r of records) store.put(r);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  async function clearPicked() {
    const all = await getAll();
    const keep = all.filter(r => r.status !== 'picked');
    await replaceAll(keep);
    return all.length - keep.length;
  }

  // 30-day automatic image shredder: protects storage quota and minimizes data retention.
  async function purgeExpired(nowMs = Date.now()) {
    const all = await getAll();
    let purgedPhotos = 0;
    let removedRows = 0;
    const next = [];
    for (const r of all) {
      const age = nowMs - (Number(r.createdAt) || nowMs);
      const pickedAge = r.pickedUpAt ? nowMs - Number(r.pickedUpAt) : age;
      if (r.status === 'picked' && pickedAge >= THUMB_TTL_MS) {
        removedRows++;
        continue;
      }
      if ((r.status === 'picked' || age >= THUMB_TTL_MS) && r.thumbDataUrl) {
        purgedPhotos++;
        next.push(Object.assign({}, r, { thumbDataUrl: '', photoPurged: true }));
      } else {
        next.push(r);
      }
    }
    if (purgedPhotos > 0 || removedRows > 0) {
      await replaceAll(next);
    }
    return { purgedPhotos, removedRows, records: next };
  }

  function estimateBytes(records) {
    let total = 0;
    let photoCount = 0;
    for (const r of records) {
      total += JSON.stringify(r).length;
      if (r.thumbDataUrl) photoCount++;
    }
    return { bytes: total, photoCount, totalCount: records.length };
  }

  function b64Encode(bytes) {
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }
  function b64Decode(str) {
    const bin = atob(str);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  async function deriveKey(password, saltBytes) {
    const enc = new TextEncoder();
    const baseKey = await global.crypto.subtle.importKey(
      'raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']
    );
    return global.crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt: saltBytes, iterations: 100000, hash: 'SHA-256' },
      baseKey,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
  }

  async function encryptHandoff(payload, password) {
    if (!global.crypto || !global.crypto.subtle) throw Error('NO_CRYPTO');
    if (typeof password !== 'string' || password.length < 4) throw Error('PASS_SHORT');
    const salt = global.crypto.getRandomValues(new Uint8Array(16));
    const iv = global.crypto.getRandomValues(new Uint8Array(12));
    const key = await deriveKey(password, salt);
    const data = new TextEncoder().encode(JSON.stringify(payload));
    const cipher = new Uint8Array(await global.crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, data));
    return {
      format: 'parcel-board-encrypted-v1',
      kdf: 'PBKDF2-SHA256-100000',
      cipher: 'AES-GCM-256',
      exportedAt: new Date().toISOString(),
      salt: b64Encode(salt),
      iv: b64Encode(iv),
      ciphertext: b64Encode(cipher)
    };
  }

  async function decryptHandoff(envelope, password) {
    if (!global.crypto || !global.crypto.subtle) throw Error('NO_CRYPTO');
    if (!envelope || envelope.format !== 'parcel-board-encrypted-v1' ||
        typeof envelope.salt !== 'string' || typeof envelope.iv !== 'string' ||
        typeof envelope.ciphertext !== 'string') {
      throw Error('BAD_FORMAT');
    }
    const salt = b64Decode(envelope.salt);
    const iv = b64Decode(envelope.iv);
    const cipher = b64Decode(envelope.ciphertext);
    const key = await deriveKey(password, salt);
    const plain = await global.crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, cipher);
    let parsed;
    try {
      parsed = JSON.parse(new TextDecoder().decode(plain));
    } catch {
      throw Error('BAD_PAYLOAD');
    }
    if (!parsed || !Array.isArray(parsed.records)) throw Error('BAD_PAYLOAD');
    return parsed;
  }

  function sanitizeParcel(raw) {
    const now = Date.now();
    const id = typeof raw?.id === 'string' && raw.id ? raw.id.slice(0, 64) : ('p_' + now + '_' + Math.random().toString(36).slice(2, 8));
    const status = raw?.status === 'picked' ? 'picked' : 'pending';
    const shelf = ['A', 'B', 'C', 'COLD', 'FREEZE'].includes(raw?.shelf) ? raw.shelf : 'A';
    const category = ['normal', 'signed', 'fresh', 'cod'].includes(raw?.category) ? raw.category : 'normal';
    const thumb = status === 'picked' ? '' :
      (typeof raw?.thumbDataUrl === 'string' && raw.thumbDataUrl.startsWith('data:image/') ? raw.thumbDataUrl : '');
    return {
      id,
      barcode: String(raw?.barcode || '').trim().slice(0, 48),
      unit: String(raw?.unit || '').trim().toUpperCase().slice(0, 20),
      shelf,
      category,
      note: String(raw?.note || '').trim().slice(0, 80),
      thumbDataUrl: thumb,
      photoPurged: Boolean(raw?.photoPurged || (status === 'picked' && raw?.thumbDataUrl)),
      redacted: Boolean(raw?.redacted),
      createdAt: Number(raw?.createdAt) || now,
      pickedUpAt: status === 'picked' ? (Number(raw?.pickedUpAt) || now) : null,
      status
    };
  }

  global.ParcelStore = {
    DEFAULT_SETTINGS,
    THUMB_TTL_MS,
    safeGet,
    safeSet,
    safeRemove,
    loadSettings,
    saveSettings,
    getAll,
    putParcel,
    deleteParcel,
    replaceAll,
    clearPicked,
    purgeExpired,
    estimateBytes,
    encryptHandoff,
    decryptHandoff,
    sanitizeParcel
  };
})(typeof window !== 'undefined' ? window : globalThis);
