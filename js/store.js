/* Texts and uploaded fonts live in IndexedDB; settings live in localStorage.
   If the browser refuses storage (some private modes), everything still works
   until the tab closes. */
(function () {
  'use strict';
  const memory = { docs: new Map(), fonts: new Map() };
  let db = null;

  const opened = new Promise(resolve => {
    try {
      const req = indexedDB.open('clearpage', 1);
      req.onupgradeneeded = () => {
        req.result.createObjectStore('docs', { keyPath: 'id' });
        req.result.createObjectStore('fonts', { keyPath: 'id' });
      };
      req.onsuccess = () => { db = req.result; resolve(); };
      req.onerror = req.onblocked = () => resolve();
    } catch { resolve(); }
  });

  async function run(store, mode, action) {
    await opened;
    return new Promise((resolve, reject) => {
      const tx = db.transaction(store, mode);
      const req = action(tx.objectStore(store));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = tx.onabort = () => reject(tx.error || new Error('Storage failed'));
    });
  }

  window.Store = {
    ready: opened,
    persistent: () => !!db,
    async all(store) { await opened; return db ? run(store, 'readonly', s => s.getAll()) : [...memory[store].values()]; },
    async put(store, value) { await opened; return db ? run(store, 'readwrite', s => s.put(value)) : void memory[store].set(value.id, value); },
    async remove(store, id) { await opened; return db ? run(store, 'readwrite', s => s.delete(id)) : void memory[store].delete(id); },
    settings(value) {
      try {
        if (value) localStorage.setItem('clearpage-settings', JSON.stringify(value));
        else return JSON.parse(localStorage.getItem('clearpage-settings') || '{}');
      } catch { return {}; }
    },
  };
})();
