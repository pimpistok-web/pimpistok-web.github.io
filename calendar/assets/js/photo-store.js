/* 2027 Seasonal Calendar — custom monthly photo store (IndexedDB, Blob)
   Keeps up to 12+ high-resolution family / pet / travel photos out of the 5MB
   localStorage quota. Photos never leave the browser and are available offline.

   API (window.SeasonPhotos):
     supported()                 -> boolean (IndexedDB available)
     init()                      -> Promise<string[]> loads saved photos, makes object URLs
     get(key)                    -> { key, blob, url, name, width, height, size, type, updatedAt } | null
     url(key)                    -> object URL string | null
     has(key)                    -> boolean
     put(key, file)              -> Promise<record> (downscales huge images to <= 2560px wide JPEG)
     putMany(keys, file)         -> Promise<record[]> (processes the file once, stores for every key)
     remove(key)                 -> Promise<void>
     clear()                     -> Promise<void> removes every custom photo
     keys()                      -> string[] sorted keys ("2027-01" ... "2027-12")
     count()                     -> number
*/
(function (global) {
  "use strict";

  var DB_NAME = "seasonCalendarPhotos";
  var DB_VERSION = 1;
  var STORE = "photos";
  var MAX_WIDTH = 2560;
  var MAX_FILE_BYTES = 4 * 1024 * 1024; // re-encode anything bigger than 4MB
  var JPEG_QUALITY = 0.9;

  var supported = false;
  try { supported = !!global.indexedDB && !!global.URL && !!URL.createObjectURL; } catch (e) { supported = false; }

  var dbPromise = null;
  var items = {}; // key -> record with live object URL
  var lastPersistOk = true;

  function openDb() {
    if (!supported) return Promise.reject(new Error("IndexedDB unavailable"));
    if (dbPromise) return dbPromise;
    dbPromise = new Promise(function (resolve, reject) {
      var req;
      try { req = global.indexedDB.open(DB_NAME, DB_VERSION); } catch (e) { reject(e); return; }
      req.onupgradeneeded = function () {
        var db = req.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: "key" });
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error || new Error("IndexedDB open failed")); };
      req.onblocked = function () { reject(new Error("IndexedDB blocked")); };
    });
    dbPromise.catch(function () { dbPromise = null; });
    return dbPromise;
  }

  function idbRun(mode, work) {
    return openDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var t = db.transaction(STORE, mode);
        var req;
        try { req = work(t.objectStore(STORE)); } catch (e) { reject(e); return; }
        t.oncomplete = function () { resolve(req ? req.result : undefined); };
        t.onerror = function () { reject(t.error || new Error("IndexedDB transaction failed")); };
        t.onabort = function () { reject(t.error || new Error("IndexedDB transaction aborted")); };
      });
    });
  }

  function revoke(rec) {
    if (rec && rec.url) {
      try { URL.revokeObjectURL(rec.url); } catch (e) { /* ignore */ }
    }
  }

  function makeRecord(stored) {
    return {
      key: stored.key,
      blob: stored.blob,
      url: URL.createObjectURL(stored.blob),
      name: stored.name || "",
      width: stored.width || 0,
      height: stored.height || 0,
      size: stored.size || (stored.blob && stored.blob.size) || 0,
      type: stored.type || (stored.blob && stored.blob.type) || "image/jpeg",
      updatedAt: stored.updatedAt || 0
    };
  }

  /* ---------------- image decode / downscale ---------------- */

  function loadImageFile(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var im = new Image();
      im.onload = function () { resolve({ img: im, url: url }); };
      im.onerror = function () { URL.revokeObjectURL(url); reject(new Error("image decode failed")); };
      im.src = url;
    });
  }

  function processFile(file) {
    if (!file) return Promise.reject(new Error("no file"));
    var type = String(file.type || "");
    if (type && !/^image\//.test(type)) return Promise.reject(new Error("not an image"));
    return loadImageFile(file).then(function (loaded) {
      var img = loaded.img;
      var w = img.naturalWidth || img.width || 0;
      var h = img.naturalHeight || img.height || 0;
      if (!w || !h) { URL.revokeObjectURL(loaded.url); throw new Error("empty image"); }

      var keepOriginal = w <= MAX_WIDTH && file.size <= MAX_FILE_BYTES && /^image\/(jpeg|png|webp)$/i.test(type);
      if (keepOriginal) {
        URL.revokeObjectURL(loaded.url);
        return { blob: file, width: w, height: h, name: file.name || "", type: type || "image/jpeg" };
      }

      var scale = Math.min(1, MAX_WIDTH / w);
      var dw = Math.max(1, Math.round(w * scale));
      var dh = Math.max(1, Math.round(h * scale));
      var cv = document.createElement("canvas");
      cv.width = dw; cv.height = dh;
      var ctx = cv.getContext("2d");
      if (ctx) {
        ctx.fillStyle = "#0b1422"; // flatten transparent PNGs before JPEG encoding
        ctx.fillRect(0, 0, dw, dh);
        ctx.imageSmoothingEnabled = true;
        if ("imageSmoothingQuality" in ctx) ctx.imageSmoothingQuality = "high";
        ctx.drawImage(img, 0, 0, dw, dh);
      }
      URL.revokeObjectURL(loaded.url);
      return new Promise(function (resolve, reject) {
        if (!cv.toBlob) { reject(new Error("canvas encode unsupported")); return; }
        cv.toBlob(function (blob) {
          if (!blob) { reject(new Error("image encode failed")); return; }
          resolve({ blob: blob, width: dw, height: dh, name: file.name || "", type: "image/jpeg" });
        }, "image/jpeg", JPEG_QUALITY);
      });
    });
  }

  /* ---------------- load ---------------- */

  function init() {
    if (!supported) return Promise.resolve([]);
    return idbRun("readonly", function (store) { return store.getAll(); }).then(function (list) {
      Object.keys(items).forEach(function (k) { revoke(items[k]); });
      items = {};
      (list || []).forEach(function (stored) {
        if (!stored || !stored.key || !stored.blob) return;
        try { items[stored.key] = makeRecord(stored); } catch (e) { /* skip broken record */ }
      });
      return keys();
    }).catch(function () { return keys(); });
  }

  /* ---------------- write ---------------- */

  function putMany(keysList, file) {
    var keys = (Array.isArray(keysList) ? keysList : [keysList]).filter(function (k) { return typeof k === "string" && k; });
    if (!keys.length) return Promise.reject(new Error("no keys"));
    return processFile(file).then(function (res) {
      var updatedAt = Date.now();
      var base = {
        blob: res.blob,
        name: res.name,
        width: res.width,
        height: res.height,
        size: res.blob.size,
        type: res.type || res.blob.type || "image/jpeg",
        updatedAt: updatedAt
      };
      lastPersistOk = true;
      return idbRun("readwrite", function (store) {
        keys.forEach(function (k) {
          var rec = {};
          for (var p in base) rec[p] = base[p];
          rec.key = k;
          store.put(rec);
        });
      }).catch(function () {
        // Storage quota or private-mode failure: still apply for this session.
        lastPersistOk = false;
      }).then(function () {
        return keys.map(function (k) {
          revoke(items[k]);
          var rec = makeRecord(Object.assign({ key: k }, base));
          rec.persisted = lastPersistOk;
          items[k] = rec;
          return rec;
        });
      });
    });
  }

  function put(key, file) {
    return putMany([key], file).then(function (list) { return list[0]; });
  }

  function remove(key) {
    var done = idbRun("readwrite", function (store) { store.delete(key); }).catch(function () { /* memory only */ });
    return done.then(function () {
      revoke(items[key]);
      delete items[key];
    });
  }

  function clear() {
    var done = idbRun("readwrite", function (store) { store.clear(); }).catch(function () { /* memory only */ });
    return done.then(function () {
      Object.keys(items).forEach(function (k) { revoke(items[k]); });
      items = {};
    });
  }

  /* ---------------- read ---------------- */

  function keys() { return Object.keys(items).sort(); }
  function get(key) { return items[key] || null; }
  function url(key) { return items[key] ? items[key].url : null; }
  function has(key) { return !!items[key]; }
  function count() { return Object.keys(items).length; }
  function supportedFn() { return supported; }
  function lastPersisted() { return lastPersistOk; }

  global.SeasonPhotos = {
    DB_NAME: DB_NAME,
    STORE: STORE,
    MAX_WIDTH: MAX_WIDTH,
    supported: supportedFn,
    init: init,
    get: get,
    url: url,
    has: has,
    keys: keys,
    count: count,
    put: put,
    putMany: putMany,
    remove: remove,
    clear: clear,
    lastPersisted: lastPersisted
  };
})(typeof window !== "undefined" ? window : this);
