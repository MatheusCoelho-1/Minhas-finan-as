(() => {
  "use strict";

  const DB_NAME = "MinhasFinancasDB";
  const DB_VERSION = 2;
  const TRANSACTIONS_STORE = "transactions";
  const SNAPSHOTS_STORE = "investmentSnapshots";
  const OLD_STORAGE_KEY = "minhas-financas-transacoes-v1";
  const MIGRATION_FLAG = "minhas-financas-v2-migrated";

  let dbPromise = null;

  function requestToPromise(request) {
    return new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  function openDB() {
    if (dbPromise) return dbPromise;

    dbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = () => {
        const db = request.result;

        if (!db.objectStoreNames.contains(TRANSACTIONS_STORE)) {
          const store = db.createObjectStore(TRANSACTIONS_STORE, { keyPath: "id" });
          store.createIndex("date", "date", { unique: false });
          store.createIndex("type", "type", { unique: false });
          store.createIndex("category", "category", { unique: false });
        }

        if (!db.objectStoreNames.contains(SNAPSHOTS_STORE)) {
          const store = db.createObjectStore(SNAPSHOTS_STORE, { keyPath: "id" });
          store.createIndex("date", "date", { unique: false });
        }
      };

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });

    return dbPromise;
  }

  async function getAllFrom(storeName) {
    const db = await openDB();
    const tx = db.transaction(storeName, "readonly");
    const result = await requestToPromise(tx.objectStore(storeName).getAll());

    return result.sort((a, b) => {
      const byDate = String(b.date || "").localeCompare(String(a.date || ""));
      if (byDate !== 0) return byDate;
      return String(b.updatedAt || b.createdAt || "").localeCompare(String(a.updatedAt || a.createdAt || ""));
    });
  }

  async function getFrom(storeName, id) {
    const db = await openDB();
    const tx = db.transaction(storeName, "readonly");
    return requestToPromise(tx.objectStore(storeName).get(id));
  }

  async function putInto(storeName, item) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, "readwrite");
      tx.objectStore(storeName).put(item);
      tx.oncomplete = () => resolve(item);
      tx.onerror = () => reject(tx.error);
    });
  }

  async function clearStore(storeName) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, "readwrite");
      tx.objectStore(storeName).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async function replaceStore(storeName, items) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, "readwrite");
      const store = tx.objectStore(storeName);
      store.clear();
      items.forEach(item => store.put(item));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async function tombstone(storeName, id) {
    const existing = await getFrom(storeName, id);
    if (!existing) return;
    return putInto(storeName, { ...existing, deleted: true, updatedAt: new Date().toISOString() });
  }

  async function markStoreDeleted(storeName) {
    const items = await getAllFrom(storeName);
    const now = new Date().toISOString();
    await replaceStore(storeName, items.map(item => ({ ...item, deleted: true, updatedAt: now })));
  }

  // Transactions
  async function getAllRaw() { return getAllFrom(TRANSACTIONS_STORE); }
  async function getAll() { return (await getAllRaw()).filter(item => !item.deleted); }
  async function get(id) { return getFrom(TRANSACTIONS_STORE, id); }
  async function put(item) { return putInto(TRANSACTIONS_STORE, item); }
  async function remove(id) { return tombstone(TRANSACTIONS_STORE, id); }
  async function clear() { return clearStore(TRANSACTIONS_STORE); }
  async function markAllDeleted() { return markStoreDeleted(TRANSACTIONS_STORE); }
  async function replaceAll(items) { return replaceStore(TRANSACTIONS_STORE, items); }

  // Investment snapshots
  async function getAllSnapshotsRaw() { return getAllFrom(SNAPSHOTS_STORE); }
  async function getAllSnapshots() { return (await getAllSnapshotsRaw()).filter(item => !item.deleted); }
  async function getSnapshot(id) { return getFrom(SNAPSHOTS_STORE, id); }
  async function putSnapshot(item) { return putInto(SNAPSHOTS_STORE, item); }
  async function removeSnapshot(id) { return tombstone(SNAPSHOTS_STORE, id); }
  async function clearSnapshots() { return clearStore(SNAPSHOTS_STORE); }
  async function markAllSnapshotsDeleted() { return markStoreDeleted(SNAPSHOTS_STORE); }
  async function replaceAllSnapshots(items) { return replaceStore(SNAPSHOTS_STORE, items); }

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
      await put({
        id: String(item.id || (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`)),
        description: String(item.description ?? item.descricao ?? "Movimentação").trim(),
        amount: Math.round(amount * 100) / 100,
        type,
        category: type === "income" ? "Salário" : "Outros",
        date: oldItemDate(item),
        createdAt: item.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        deleted: false
      });
      migrated += 1;
    }

    localStorage.setItem(MIGRATION_FLAG, "1");
    return migrated;
  }

  window.FinanceStorage = {
    openDB,
    getAll, getAllRaw, get, put, remove, clear, markAllDeleted, replaceAll,
    getAllSnapshots, getAllSnapshotsRaw, getSnapshot, putSnapshot, removeSnapshot,
    clearSnapshots, markAllSnapshotsDeleted, replaceAllSnapshots,
    migrateFromV1
  };
})();
