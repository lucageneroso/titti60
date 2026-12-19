/**
 * Archivio locale IndexedDB per la coda di invio e la cache miniature.
 */
(function () {
  'use strict';

  const DB_NAME = 'titti60_db';
  const DB_VERSION = 1;
  const STORE_QUEUE = 'upload_queue';
  const STORE_THUMBS = 'thumbnails';

  let dbPromise = null;

  function openDb() {
    if (dbPromise) return dbPromise;

    dbPromise = new Promise(function (resolve, reject) {
      if (!window.indexedDB) {
        reject(new Error('IndexedDB non supportato su questo browser.'));
        return;
      }

      const req = window.indexedDB.open(DB_NAME, DB_VERSION);

      req.onupgradeneeded = function (ev) {
        const db = ev.target.result;
        if (!db.objectStoreNames.contains(STORE_QUEUE)) {
          const queueStore = db.createObjectStore(STORE_QUEUE, { keyPath: 'id' });
          queueStore.createIndex('partecipanteId', 'partecipanteId', { unique: false });
          queueStore.createIndex('status', 'status', { unique: false });
        }
        if (!db.objectStoreNames.contains(STORE_THUMBS)) {
          db.createObjectStore(STORE_THUMBS, { keyPath: 'id' });
        }
      };

      req.onsuccess = function () {
        resolve(req.result);
      };

      req.onerror = function () {
        reject(req.error || new Error('Errore apertura IndexedDB.'));
      };
    });

    return dbPromise;
  }

  function runTx(storeName, mode, operation) {
    return openDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        const tx = db.transaction(storeName, mode);
        const store = tx.objectStore(storeName);
        let result;

        try {
          result = operation(store);
        } catch (err) {
          reject(err);
          return;
        }

        if (result && typeof result.onsuccess !== 'undefined') {
          result.onsuccess = function () {
            resolve(result.result);
          };
          result.onerror = function () {
            reject(result.error);
          };
        } else {
          tx.oncomplete = function () {
            resolve(result);
          };
          tx.onerror = function () {
            reject(tx.error);
          };
        }
      });
    });
  }

  window.TITTI60_DB = {
    putQueueItem: function (item) {
      return runTx(STORE_QUEUE, 'readwrite', function (store) {
        return store.put(item);
      });
    },

    getQueueItem: function (id) {
      return runTx(STORE_QUEUE, 'readonly', function (store) {
        return store.get(id);
      });
    },

    deleteQueueItem: function (id) {
      return runTx(STORE_QUEUE, 'readwrite', function (store) {
        return store.delete(id);
      });
    },

    getAllQueueItems: function () {
      return runTx(STORE_QUEUE, 'readonly', function (store) {
        return store.getAll();
      });
    },

    getQueueItemsByParticipant: function (partecipanteId) {
      return openDb().then(function (db) {
        return new Promise(function (resolve, reject) {
          const tx = db.transaction(STORE_QUEUE, 'readonly');
          const store = tx.objectStore(STORE_QUEUE);
          const idx = store.index('partecipanteId');
          const req = idx.getAll(partecipanteId);
          req.onsuccess = function () {
            resolve(req.result || []);
          };
          req.onerror = function () {
            reject(req.error);
          };
        });
      });
    },

    putThumbnail: function (record) {
      return runTx(STORE_THUMBS, 'readwrite', function (store) {
        return store.put(record);
      });
    },

    getThumbnail: function (id) {
      return runTx(STORE_THUMBS, 'readonly', function (store) {
        return store.get(id);
      });
    },

    getAllThumbnails: function () {
      return runTx(STORE_THUMBS, 'readonly', function (store) {
        return store.getAll();
      });
    },

    deleteThumbnail: function (id) {
      return runTx(STORE_THUMBS, 'readwrite', function (store) {
        return store.delete(id);
      });
    },
  };
})();
