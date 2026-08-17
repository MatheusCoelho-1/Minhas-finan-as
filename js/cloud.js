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
      cfg.url &&
      cfg.publishableKey &&
      !cfg.url.includes("COLE_AQUI") &&
      !cfg.publishableKey.includes("COLE_AQUI")
    );
  }

  function emit(name = "finance-cloud-status") {
    window.dispatchEvent(new CustomEvent(name, {
      detail: { ...status, user: currentUser }
    }));
  }

  function setStatus(patch) {
    Object.assign(status, patch);
    emit();
  }

  function toCloud(item, userId) {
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

  function toLocal(item) {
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

  function newer(a, b) {
    const ta = new Date(a.updatedAt || a.createdAt || 0).getTime();
    const tb = new Date(b.updatedAt || b.createdAt || 0).getTime();
    return ta >= tb ? a : b;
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
      setStatus({
        configured: false,
        authenticated: false,
        error: "Supabase ainda não configurado."
      });
      return;
    }

    if (!window.supabase?.createClient) {
      setStatus({
        configured: false,
        error: "Biblioteca do Supabase não carregou."
      });
      return;
    }

    const cfg = window.SUPABASE_CONFIG;
    client = window.supabase.createClient(cfg.url, cfg.publishableKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true
      }
    });

    setStatus({ configured: true, error: null });

    client.auth.onAuthStateChange((_event, session) => {
      currentUser = session?.user || null;
      setStatus({ authenticated: Boolean(currentUser), error: null });

      if (currentUser && navigator.onLine) {
        setTimeout(() => syncNow({ silent: true }), 0);
      }
    });

    await getSession();

    if (currentUser && navigator.onLine) {
      await syncNow({ silent: true });
    }

    window.addEventListener("online", () => {
      setStatus({ online: true });
      if (currentUser) syncNow({ silent: true });
    });

    window.addEventListener("offline", () => {
      setStatus({ online: false, syncing: false });
    });

    window.addEventListener("focus", () => {
      if (currentUser && navigator.onLine) syncNow({ silent: true });
    });

    document.addEventListener("visibilitychange", () => {
      if (!document.hidden && currentUser && navigator.onLine) {
        syncNow({ silent: true });
      }
    });

    syncTimer = setInterval(() => {
      if (currentUser && navigator.onLine) syncNow({ silent: true });
    }, 30000);
  }

  async function signUp(email, password) {
    if (!client) throw new Error("Supabase não configurado.");

    const redirectTo = window.location.origin + window.location.pathname;
    const { data, error } = await client.auth.signUp({
      email,
      password,
      options: { emailRedirectTo: redirectTo }
    });

    if (error) throw error;
    currentUser = data.user || null;
    emit();
    return data;
  }

  async function signIn(email, password) {
    if (!client) throw new Error("Supabase não configurado.");

    const { data, error } = await client.auth.signInWithPassword({
      email,
      password
    });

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

  async function fetchRemote() {
    const { data, error } = await client
      .from("transactions")
      .select("*");

    if (error) throw error;
    return (data || []).map(toLocal);
  }

  async function upsertRemote(items) {
    if (!items.length) return;

    const rows = items.map(item => toCloud(item, currentUser.id));

    for (let i = 0; i < rows.length; i += 200) {
      const chunk = rows.slice(i, i + 200);
      const { error } = await client
        .from("transactions")
        .upsert(chunk, { onConflict: "id" });

      if (error) throw error;
    }
  }

  async function syncNow({ silent = false } = {}) {
    if (!client || !currentUser || !navigator.onLine || syncInProgress) return;

    syncInProgress = true;
    setStatus({ syncing: true, error: null });

    try {
      const local = await FinanceStorage.getAllRaw();
      const remote = await fetchRemote();

      const localMap = new Map(local.map(item => [item.id, item]));
      const remoteMap = new Map(remote.map(item => [item.id, item]));
      const ids = new Set([...localMap.keys(), ...remoteMap.keys()]);

      const merged = [];
      for (const id of ids) {
        const l = localMap.get(id);
        const r = remoteMap.get(id);

        if (l && r) merged.push(newer(l, r));
        else merged.push(l || r);
      }

      await FinanceStorage.replaceAll(merged);
      await upsertRemote(merged);

      const now = new Date().toISOString();
      setStatus({
        syncing: false,
        lastSync: now,
        error: null,
        online: true
      });

      window.dispatchEvent(new CustomEvent("finance-cloud-change", {
        detail: { lastSync: now, silent }
      }));
    } catch (error) {
      console.error("Erro de sincronização:", error);
      setStatus({
        syncing: false,
        error: error.message || "Erro ao sincronizar."
      });
    } finally {
      syncInProgress = false;
    }
  }

  async function replaceRemoteFromLocal() {
    if (!client || !currentUser || !navigator.onLine) return;

    const local = await FinanceStorage.getAllRaw();
    const remote = await fetchRemote();
    const localIds = new Set(local.map(item => item.id));
    const now = new Date().toISOString();

    const tombstones = remote
      .filter(item => !localIds.has(item.id))
      .map(item => ({
        ...item,
        deleted: true,
        updatedAt: now
      }));

    const combined = [...local, ...tombstones];
    await FinanceStorage.replaceAll(combined);
    await upsertRemote(combined);
    await syncNow({ silent: true });
  }

  function getState() {
    return {
      ...status,
      user: currentUser
    };
  }

  function isAuthenticated() {
    return Boolean(currentUser);
  }

  window.FinanceCloud = {
    init,
    signUp,
    signIn,
    signOut,
    syncNow,
    replaceRemoteFromLocal,
    getState,
    isAuthenticated
  };
})();
