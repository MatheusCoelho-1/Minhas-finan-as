(() => {
  "use strict";

  const DB_NAME = "MinhasFinancasDB";
  const DB_VERSION = 1;
  const STORE = "transactions";
  const OLD_STORAGE_KEY = "minhas-financas-transacoes-v1";
  const MIGRATION_FLAG = "minhas-financas-v2-migrated";

  let dbPromise = null;

  function openDB() {
    if (dbPromise) return dbPromise;

    dbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE)) {
          const store = db.createObjectStore(STORE, { keyPath: "id" });
          store.createIndex("date", "date", { unique: false });
          store.createIndex("type", "type", { unique: false });
          store.createIndex("category", "category", { unique: false });
        }
      };

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });

    return dbPromise;
  }

  async function withStore(mode, callback) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const store = tx.objectStore(STORE);
      let result;

      try {
        result = callback(store);
      } catch (error) {
        reject(error);
        return;
      }

      tx.oncomplete = () => resolve(result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error("Transação abortada."));
    });
  }

  function requestToPromise(request) {
    return new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  async function getAllRaw() {
    const db = await openDB();
    const tx = db.transaction(STORE, "readonly");
    const store = tx.objectStore(STORE);
    const result = await requestToPromise(store.getAll());
    return result.sort((a, b) => {
      const dateOrder = String(b.date).localeCompare(String(a.date));
      if (dateOrder !== 0) return dateOrder;
      return String(b.createdAt || "").localeCompare(String(a.createdAt || ""));
    });
  }

  async function getAll() {
    const result = await getAllRaw();
    return result.filter(item => !item.deleted);
  }

  async function get(id) {
    const db = await openDB();
    const tx = db.transaction(STORE, "readonly");
    return requestToPromise(tx.objectStore(STORE).get(id));
  }

  async function put(transaction) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).put(transaction);
      tx.oncomplete = () => resolve(transaction);
      tx.onerror = () => reject(tx.error);
    });
  }

  async function remove(id) {
    const existing = await get(id);
    if (!existing) return;

    const tombstone = {
      ...existing,
      deleted: true,
      updatedAt: new Date().toISOString()
    };

    await put(tombstone);
  }

  async function hardRemove(id) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async function clear() {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async function markAllDeleted() {
    const items = await getAllRaw();
    const now = new Date().toISOString();
    const updated = items.map(item => ({
      ...item,
      deleted: true,
      updatedAt: now
    }));
    await replaceAll(updated);
  }

  async function replaceAll(items) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      const store = tx.objectStore(STORE);
      store.clear();
      items.forEach(item => store.put(item));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  function normalizeOldType(type) {
    if (type === "income" || type === "entrada") return "income";
    return "expense";
  }

  function oldItemDate(item) {
    const raw = item.date || item.createdAt;
    if (!raw) return new Date().toISOString().slice(0, 10);
    const parsed = new Date(raw);
    if (Number.isNaN(parsed.getTime())) return new Date().toISOString().slice(0, 10);
    const year = parsed.getFullYear();
    const month = String(parsed.getMonth() + 1).padStart(2, "0");
    const day = String(parsed.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  async function migrateFromV1() {
    if (localStorage.getItem(MIGRATION_FLAG) === "1") return 0;

    let oldItems = [];
    try {
      oldItems = JSON.parse(localStorage.getItem(OLD_STORAGE_KEY) || "[]");
      if (!Array.isArray(oldItems)) oldItems = [];
    } catch {
      oldItems = [];
    }

    let migrated = 0;
    for (const item of oldItems) {
      const amount = Number(item.amount ?? item.valor);
      if (!Number.isFinite(amount) || amount <= 0) continue;

      const type = normalizeOldType(item.type ?? item.tipo);
      const transaction = {
        id: String(item.id || (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`)),
        description: String(item.description ?? item.descricao ?? "Movimentação").trim(),
        amount: Math.round(amount * 100) / 100,
        type,
        category: type === "income" ? "Salário" : "Outros",
        date: oldItemDate(item),
        createdAt: item.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        deleted: false
      };

      await put(transaction);
      migrated += 1;
    }

    localStorage.setItem(MIGRATION_FLAG, "1");
    return migrated;
  }

  window.FinanceStorage = {
    openDB,
    getAll,
    getAllRaw,
    get,
    put,
    remove,
    hardRemove,
    clear,
    markAllDeleted,
    replaceAll,
    migrateFromV1
  };
})();
