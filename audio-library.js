'use strict';

// Custom audio lives in IndexedDB so files do not consume localStorage's small quota.
const AudioLibrary = (() => {
  const databaseName = 'sherlock-audio-library-v1';
  const storeName = 'tracks';
  let databasePromise;

  function open() {
    if (!databasePromise) {
      databasePromise = new Promise((resolve, reject) => {
        if (!window.indexedDB) { reject(new Error('IndexedDB unavailable')); return; }
        const request = indexedDB.open(databaseName, 1);
        request.onupgradeneeded = () => {
          if (!request.result.objectStoreNames.contains(storeName)) request.result.createObjectStore(storeName, { keyPath: 'questionId' });
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error || new Error('Audio database could not be opened'));
        request.onblocked = () => reject(new Error('Audio database is blocked'));
      }).catch(error => { databasePromise = null; throw error; });
    }
    return databasePromise;
  }

  async function all() {
    const database = await open();
    return new Promise((resolve, reject) => {
      const transaction = database.transaction(storeName, 'readonly');
      const request = transaction.objectStore(storeName).getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('Audio files could not be read'));
    });
  }

  async function write(records, removeIds) {
    const database = await open();
    return new Promise((resolve, reject) => {
      const transaction = database.transaction(storeName, 'readwrite');
      const store = transaction.objectStore(storeName);
      (removeIds || []).forEach(questionId => store.delete(questionId));
      (records || []).forEach(record => store.put(record));
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error || new Error('Audio files could not be saved'));
      transaction.onabort = () => reject(transaction.error || new Error('Audio save was cancelled'));
    });
  }

  return { all, write };
})();
