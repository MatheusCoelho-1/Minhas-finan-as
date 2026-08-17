(() => {
  "use strict";

  let client = null;
  let currentUser = null;
  let syncInProgress = false;
  let syncTimer = null;
  let initialized = false;

  const status = {
    configured: false,
    authenticated: false,
    online: navigator.onLine,
    syncing: false,
    lastSync: null,
    error: null
  };

  function configIsValid() {
    const cfg = window.SUPABASE_CONFIG || {};
    return Boolean(
      cfg.url && cfg.publishableKey &&
      !cfg.url.includes("COLE_AQUI") &&
      !cfg.publishableKey.includes("COLE_AQUI") &&
      !cfg.url.includes("SEU_PROJECT_URL") &&
      !cfg.publishableKey.includes("SUA_PUBLISHABLE_KEY")
    );
  }

  function emit(name = "finance-cloud-status") {
    window.dispatchEvent(new CustomEvent(name, { detail: { ...status, user: currentUser } }));
  }

  function setStatus(patch) {
    Object.assign(status, patch);
    emit();
  }

  function newer(a, b) {
    const ta = new Date(a.updatedAt || a.createdAt || 0).getTime();
    const tb = new Date(b.updatedAt || b.createdAt || 0).getTime();
    return ta >= tb ? a : b;
  }

  function txToCloud(item, userId) {
    return {
      id: item.id,
      user_id: userId,
      description: item.description,
      amount: item.amount,
      type: item.type,
      category: item.category,
      date: item.date,
      created_at: item.createdAt || new Date().toISOString(),
      updated_at: item.updatedAt || new Date().toISOString(),
      is_deleted: Boolean(item.deleted)
    };
  }

  function txToLocal(item) {
    return {
      id: item.id,
      description: item.description,
      amount: Number(item.amount),
      type: item.type,
      category: item.category,
      date: item.date,
      createdAt: item.created_at,
      updatedAt: item.updated_at,
      deleted: Boolean(item.is_deleted)
    };
  }

  function snapToCloud(item, userId) {
    return {
      id: item.id,
      user_id: userId,
      date: item.date,
      gross_total: item.grossTotal,
      category_values: item.categoryValues || {},
      created_at: item.createdAt || new Date().toISOString(),
      updated_at: item.updatedAt || new Date().toISOString(),
      is_deleted: Boolean(item.deleted)
    };
  }

  function snapToLocal(item) {
    return {
      id: item.id,
      date: item.date,
      grossTotal: Number(item.gross_total),
      categoryValues: item.category_values || {},
      createdAt: item.created_at,
      updatedAt: item.updated_at,
      deleted: Boolean(item.is_deleted)
    };
  }

  async function getSession() {
    if (!client) return null;
    const { data, error } = await client.auth.getSession();
    if (error) throw error;
    currentUser = data.session?.user || null;
    setStatus({ authenticated: Boolean(currentUser), error: null });
    return data.session || null;
  }

  async function init() {
    if (initialized) return;
    initialized = true;

    if (!configIsValid()) {
      setStatus({ configured: false, authenticated: false, error: "Supabase ainda não configurado." });
      return;
    }

    if (!window.supabase?.createClient) {
      setStatus({ configured: false, error: "Biblioteca do Supabase não carregou." });
      return;
    }

    const cfg = window.SUPABASE_CONFIG;
    client = window.supabase.createClient(cfg.url, cfg.publishableKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    });

    setStatus({ configured: true, error: null });

    client.auth.onAuthStateChange((_event, session) => {
      currentUser = session?.user || null;
      setStatus({ authenticated: Boolean(currentUser), error: null });
      if (currentUser && navigator.onLine) setTimeout(() => syncNow({ silent: true }), 0);
    });

    await getSession();
    if (currentUser && navigator.onLine) await syncNow({ silent: true });

    window.addEventListener("online", () => {
      setStatus({ online: true });
      if (currentUser) syncNow({ silent: true });
    });
    window.addEventListener("offline", () => setStatus({ online: false, syncing: false }));
    window.addEventListener("focus", () => { if (currentUser && navigator.onLine) syncNow({ silent: true }); });
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden && currentUser && navigator.onLine) syncNow({ silent: true });
    });
    syncTimer = setInterval(() => {
      if (currentUser && navigator.onLine) syncNow({ silent: true });
    }, 30000);
  }

  async function signUp(email, password) {
    if (!client) throw new Error("Supabase não configurado.");
    const redirectTo = window.location.origin + window.location.pathname;
    const { data, error } = await client.auth.signUp({ email, password, options: { emailRedirectTo: redirectTo } });
    if (error) throw error;
    currentUser = data.user || null;
    emit();
    return data;
  }

  async function signIn(email, password) {
    if (!client) throw new Error("Supabase não configurado.");
    const { data, error } = await client.auth.signInWithPassword({ email, password });
    if (error) throw error;
    currentUser = data.user || null;
    setStatus({ authenticated: true, error: null });
    await syncNow({ silent: true });
    return data;
  }

  async function signOut() {
    if (!client) return;
    await client.auth.signOut();
    currentUser = null;
    setStatus({ authenticated: false, lastSync: null, error: null });
  }

  async function fetchTable(table, converter) {
    const { data, error } = await client.from(table).select("*");
    if (error) throw error;
    return (data || []).map(converter);
  }

  async function upsertRows(table, rows) {
    if (!rows.length) return;
    for (let i = 0; i < rows.length; i += 200) {
      const { error } = await client.from(table).upsert(rows.slice(i, i + 200), { onConflict: "id" });
      if (error) throw error;
    }
  }

  function merge(local, remote) {
    const a = new Map(local.map(item => [item.id, item]));
    const b = new Map(remote.map(item => [item.id, item]));
    const ids = new Set([...a.keys(), ...b.keys()]);
    const result = [];
    for (const id of ids) {
      const l = a.get(id), r = b.get(id);
      result.push(l && r ? newer(l, r) : (l || r));
    }
    return result;
  }

  async function syncNow({ silent = false } = {}) {
    if (!client || !currentUser || !navigator.onLine || syncInProgress) return;
    syncInProgress = true;
    setStatus({ syncing: true, error: null });

    try {
      const [localTx, remoteTx, localSnap, remoteSnap] = await Promise.all([
        FinanceStorage.getAllRaw(),
        fetchTable("transactions", txToLocal),
        FinanceStorage.getAllSnapshotsRaw(),
        fetchTable("investment_snapshots", snapToLocal)
      ]);

      const mergedTx = merge(localTx, remoteTx);
      const mergedSnap = merge(localSnap, remoteSnap);

      await Promise.all([
        FinanceStorage.replaceAll(mergedTx),
        FinanceStorage.replaceAllSnapshots(mergedSnap)
      ]);

      await Promise.all([
        upsertRows("transactions", mergedTx.map(item => txToCloud(item, currentUser.id))),
        upsertRows("investment_snapshots", mergedSnap.map(item => snapToCloud(item, currentUser.id)))
      ]);

      const now = new Date().toISOString();
      setStatus({ syncing: false, lastSync: now, error: null, online: true });
      window.dispatchEvent(new CustomEvent("finance-cloud-change", { detail: { lastSync: now, silent } }));
    } catch (error) {
      console.error("Erro de sincronização:", error);
      setStatus({ syncing: false, error: error.message || "Erro ao sincronizar." });
    } finally {
      syncInProgress = false;
    }
  }

  async function replaceRemoteFromLocal() {
    if (!client || !currentUser || !navigator.onLine) return;
    const [localTx, remoteTx, localSnap, remoteSnap] = await Promise.all([
      FinanceStorage.getAllRaw(), fetchTable("transactions", txToLocal),
      FinanceStorage.getAllSnapshotsRaw(), fetchTable("investment_snapshots", snapToLocal)
    ]);
    const now = new Date().toISOString();

    const localTxIds = new Set(localTx.map(i => i.id));
    const localSnapIds = new Set(localSnap.map(i => i.id));
    const txTombstones = remoteTx.filter(i => !localTxIds.has(i.id)).map(i => ({ ...i, deleted: true, updatedAt: now }));
    const snapTombstones = remoteSnap.filter(i => !localSnapIds.has(i.id)).map(i => ({ ...i, deleted: true, updatedAt: now }));
    const tx = [...localTx, ...txTombstones];
    const snap = [...localSnap, ...snapTombstones];

    await Promise.all([
      FinanceStorage.replaceAll(tx), FinanceStorage.replaceAllSnapshots(snap),
      upsertRows("transactions", tx.map(i => txToCloud(i, currentUser.id))),
      upsertRows("investment_snapshots", snap.map(i => snapToCloud(i, currentUser.id)))
    ]);
    await syncNow({ silent: true });
  }

  function getState() { return { ...status, user: currentUser }; }
  function isAuthenticated() { return Boolean(currentUser); }

  window.FinanceCloud = { init, signUp, signIn, signOut, syncNow, replaceRemoteFromLocal, getState, isAuthenticated };
})();
