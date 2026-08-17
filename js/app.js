(() => {
  "use strict";

  const categories = {
    expense: [
      ["🍔", "Alimentação"],
      ["🚗", "Transporte"],
      ["🏠", "Moradia"],
      ["💡", "Contas"],
      ["🎮", "Lazer"],
      ["🛒", "Compras"],
      ["💳", "Cartão"],
      ["🎓", "Educação"],
      ["❤️", "Saúde"],
      ["📦", "Outros"]
    ],
    income: [
      ["💰", "Salário"],
      ["💵", "Renda extra"],
      ["🎁", "Recebimentos"],
      ["📦", "Outros"]
    ],
    investment: [
      ["🏦", "CDB"],
      ["🏦", "LCI"],
      ["🏦", "LCA"],
      ["📈", "Tesouro Direto IPCA+"],
      ["🛡️", "Tesouro Direto Selic"]
    ]
  };

  const currency = new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL"
  });

  const monthFormatter = new Intl.DateTimeFormat("pt-BR", {
    month: "long",
    year: "numeric"
  });

  const shortMonthFormatter = new Intl.DateTimeFormat("pt-BR", {
    month: "short"
  });

  const dateFormatter = new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric"
  });

  let transactions = [];
  let selectedMonth = startOfMonth(new Date());
  let deferredInstallPrompt = null;
  let toastTimer = null;

  const $ = id => document.getElementById(id);

  const els = {
    selectedMonthLabel: $("selectedMonthLabel"),
    prevMonth: $("prevMonth"),
    nextMonth: $("nextMonth"),
    monthPickerButton: $("monthPickerButton"),
    monthPicker: $("monthPicker"),

    monthIncome: $("monthIncome"),
    monthExpense: $("monthExpense"),
    monthInvestment: $("monthInvestment"),
    monthBalance: $("monthBalance"),
    allTimeBalance: $("allTimeBalance"),

    sixMonthChart: $("sixMonthChart"),
    historyChart: $("historyChart"),
    categoryBreakdown: $("categoryBreakdown"),
    recentTransactions: $("recentTransactions"),

    form: $("transactionForm"),
    formTitle: $("formTitle"),
    editingId: $("editingId"),
    description: $("description"),
    amount: $("amount"),
    type: $("type"),
    category: $("category"),
    date: $("date"),
    submitButton: $("submitButton"),
    cancelEdit: $("cancelEdit"),

    transactionMonthFilter: $("transactionMonthFilter"),
    transactionTypeFilter: $("transactionTypeFilter"),
    transactionCount: $("transactionCount"),
    allTransactions: $("allTransactions"),

    historyRange: $("historyRange"),
    historyTable: $("historyTable"),

    exportBackup: $("exportBackup"),
    importBackup: $("importBackup"),
    databaseStatus: $("databaseStatus"),
    persistenceStatus: $("persistenceStatus"),
    storageUsage: $("storageUsage"),
    requestPersistence: $("requestPersistence"),
    installApp: $("installApp"),
    installHelp: $("installHelp"),
    clearAllData: $("clearAllData"),

    cloudBadge: $("cloudBadge"),
    cloudNotConfigured: $("cloudNotConfigured"),
    cloudLoggedOut: $("cloudLoggedOut"),
    cloudLoggedIn: $("cloudLoggedIn"),
    cloudAuthForm: $("cloudAuthForm"),
    cloudEmail: $("cloudEmail"),
    cloudPassword: $("cloudPassword"),
    cloudSignIn: $("cloudSignIn"),
    cloudSignUp: $("cloudSignUp"),
    cloudUserEmail: $("cloudUserEmail"),
    cloudLastSync: $("cloudLastSync"),
    cloudSyncNow: $("cloudSyncNow"),
    cloudSignOut: $("cloudSignOut"),

    toast: $("toast")
  };

  function startOfMonth(date) {
    return new Date(date.getFullYear(), date.getMonth(), 1);
  }

  function monthKey(date) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
  }

  function parseMonthKey(key) {
    const [year, month] = key.split("-").map(Number);
    return new Date(year, month - 1, 1);
  }

  function addMonths(date, amount) {
    return new Date(date.getFullYear(), date.getMonth() + amount, 1);
  }

  function localToday() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }

  function displayDate(isoDate) {
    const [y, m, d] = isoDate.split("-").map(Number);
    return dateFormatter.format(new Date(y, m - 1, d));
  }

  function moneyClass(element, value) {
    element.classList.remove("positive", "negative");
    if (value > 0) element.classList.add("positive");
    if (value < 0) element.classList.add("negative");
  }

  function parseMoney(value) {
    let normalized = String(value).trim().replace(/R\$/gi, "").replace(/\s/g, "");
    if (!normalized) return NaN;

    if (normalized.includes(",")) {
      normalized = normalized.replace(/\./g, "").replace(",", ".");
    } else if ((normalized.match(/\./g) || []).length > 1) {
      normalized = normalized.replace(/\./g, "");
    }

    return Number(normalized);
  }

  function makeId() {
    return crypto.randomUUID
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  }

  function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, ch => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    })[ch]);
  }

  function showToast(message) {
    els.toast.textContent = message;
    els.toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => els.toast.classList.remove("show"), 2400);
  }

  function setCategoryOptions(preferred) {
    const type = els.type.value;
    const current = preferred || els.category.value;

    els.category.innerHTML = categories[type]
      .map(([icon, label]) => `<option value="${escapeHTML(label)}">${icon} ${escapeHTML(label)}</option>`)
      .join("");

    const exists = [...els.category.options].some(option => option.value === current);
    if (exists) els.category.value = current;
  }

  function monthTransactions(date = selectedMonth) {
    const key = monthKey(date);
    return transactions.filter(t => t.date.slice(0, 7) === key);
  }

  function totals(items) {
    const income = items.filter(t => t.type === "income").reduce((sum, t) => sum + t.amount, 0);
    const expense = items.filter(t => t.type === "expense").reduce((sum, t) => sum + t.amount, 0);
    const investment = items.filter(t => t.type === "investment").reduce((sum, t) => sum + t.amount, 0);
    return { income, expense, investment, balance: income - expense - investment };
  }

  function renderDashboard() {
    els.selectedMonthLabel.textContent = monthFormatter.format(selectedMonth);
    els.monthPicker.value = monthKey(selectedMonth);

    const monthItems = monthTransactions();
    const monthTotals = totals(monthItems);
    const allTotals = totals(transactions);

    els.monthIncome.textContent = currency.format(monthTotals.income);
    els.monthExpense.textContent = currency.format(monthTotals.expense);
    els.monthInvestment.textContent = currency.format(monthTotals.investment);
    els.monthBalance.textContent = currency.format(monthTotals.balance);
    els.allTimeBalance.textContent = currency.format(allTotals.balance);

    moneyClass(els.monthBalance, monthTotals.balance);
    moneyClass(els.allTimeBalance, allTotals.balance);

    const six = getMonthSeries(6, selectedMonth);
    FinanceCharts.drawGroupedBars(els.sixMonthChart, six, { height: 210 });

    renderCategoryBreakdown(monthItems);
    renderTransactionList(els.recentTransactions, monthItems.slice(0, 5), { actions: false });
    if (window.FinanceInvestments) FinanceInvestments.refresh(selectedMonth);
  }

  function renderCategoryBreakdown(items) {
    const expenses = items.filter(t => t.type === "expense");
    const totalExpense = expenses.reduce((sum, t) => sum + t.amount, 0);

    if (!expenses.length) {
      els.categoryBreakdown.innerHTML = emptyState(
        "Sem gastos neste mês",
        "Quando você cadastrar uma saída, a divisão por categoria aparecerá aqui."
      );
      return;
    }

    const groups = new Map();
    expenses.forEach(t => groups.set(t.category, (groups.get(t.category) || 0) + t.amount));

    els.categoryBreakdown.innerHTML = [...groups.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([name, value]) => {
        const pct = totalExpense ? (value / totalExpense) * 100 : 0;
        return `
          <div class="category-row">
            <span class="category-name">${escapeHTML(name)}</span>
            <div class="category-bar" aria-label="${pct.toFixed(0)}%">
              <span style="width:${Math.max(2, pct)}%"></span>
            </div>
            <span class="category-value">${currency.format(value)}</span>
          </div>`;
      })
      .join("");
  }

  function emptyState(title, text) {
    return `<div class="empty-state"><strong>${escapeHTML(title)}</strong><p>${escapeHTML(text)}</p></div>`;
  }

  function transactionHTML(t, actions) {
    const presentation = {
      income: { sign: "+", valueClass: "positive", icon: "↑" },
      expense: { sign: "−", valueClass: "negative", icon: "↓" },
      investment: { sign: "↗", valueClass: "investment-color", icon: "◆" }
    }[t.type] || { sign: "", valueClass: "", icon: "•" };

    return `
      <article class="transaction" data-id="${escapeHTML(t.id)}">
        <div class="transaction-icon ${t.type}">${presentation.icon}</div>
        <div class="transaction-main">
          <p class="transaction-description">${escapeHTML(t.description)}</p>
          <p class="transaction-meta">${escapeHTML(t.category)} · ${displayDate(t.date)}</p>
        </div>
        <div class="transaction-side">
          <span class="transaction-value ${presentation.valueClass}">${presentation.sign} ${currency.format(t.amount)}</span>
          ${actions ? `
            <div class="transaction-actions">
              <button class="mini-action edit" data-action="edit" data-id="${escapeHTML(t.id)}" type="button">Editar</button>
              <button class="mini-action delete" data-action="delete" data-id="${escapeHTML(t.id)}" type="button">Excluir</button>
            </div>` : ""}
        </div>
      </article>`;
  }

  function renderTransactionList(container, items, { actions = true } = {}) {
    if (!items.length) {
      container.innerHTML = emptyState(
        "Nenhuma movimentação",
        "Use a aba Lançamentos para adicionar uma entrada, saída ou investimento."
      );
      return;
    }

    container.innerHTML = items.map(t => transactionHTML(t, actions)).join("");
  }

  function renderTransactionFilters() {
    const keys = new Set(transactions.map(t => t.date.slice(0, 7)));
    keys.add(monthKey(selectedMonth));

    const sorted = [...keys].sort().reverse();
    const current = els.transactionMonthFilter.value || monthKey(selectedMonth);

    els.transactionMonthFilter.innerHTML =
      `<option value="all">Todos os meses</option>` +
      sorted.map(key => `<option value="${key}">${monthFormatter.format(parseMonthKey(key))}</option>`).join("");

    if ([...els.transactionMonthFilter.options].some(o => o.value === current)) {
      els.transactionMonthFilter.value = current;
    } else {
      els.transactionMonthFilter.value = monthKey(selectedMonth);
    }
  }

  function renderAllTransactions() {
    const monthFilter = els.transactionMonthFilter.value;
    const typeFilter = els.transactionTypeFilter.value;

    let filtered = [...transactions];
    if (monthFilter && monthFilter !== "all") {
      filtered = filtered.filter(t => t.date.slice(0, 7) === monthFilter);
    }
    if (typeFilter && typeFilter !== "all") {
      filtered = filtered.filter(t => t.type === typeFilter);
    }

    els.transactionCount.textContent = `${filtered.length} ${filtered.length === 1 ? "item" : "itens"}`;
    renderTransactionList(els.allTransactions, filtered, { actions: true });
  }

  function getMonthSeries(count, endMonth = selectedMonth) {
    const result = [];
    for (let offset = count - 1; offset >= 0; offset--) {
      const date = addMonths(endMonth, -offset);
      const t = totals(monthTransactions(date));
      const labelRaw = shortMonthFormatter.format(date).replace(".", "");
      result.push({
        date,
        key: monthKey(date),
        label: labelRaw.charAt(0).toUpperCase() + labelRaw.slice(1),
        income: t.income,
        expense: t.expense,
        investment: t.investment,
        balance: t.balance
      });
    }
    return result;
  }

  function renderHistory() {
    const count = Number(els.historyRange.value) || 6;
    const series = getMonthSeries(count, selectedMonth);

    FinanceCharts.drawGroupedBars(els.historyChart, series, { height: 240 });

    els.historyTable.innerHTML = [...series].reverse().map(item => `
      <article class="history-item">
        <div>
          <div class="history-month">${monthFormatter.format(item.date)}</div>
          <div class="history-values">
            <span class="positive">Entradas ${currency.format(item.income)}</span>
            <span class="negative">Saídas ${currency.format(item.expense)}</span>
            <span class="investment-color">Investido ${currency.format(item.investment)}</span>
          </div>
        </div>
        <div class="history-balance ${item.balance > 0 ? "positive" : item.balance < 0 ? "negative" : ""}">
          ${item.balance >= 0 ? "+" : "−"} ${currency.format(Math.abs(item.balance))}
        </div>
      </article>
    `).join("");
  }

  async function refreshStorageInfo() {
    if (!navigator.storage) {
      els.persistenceStatus.textContent = "Não suportado";
      els.storageUsage.textContent = "—";
      return;
    }

    if (navigator.storage.persisted) {
      const persisted = await navigator.storage.persisted();
      els.persistenceStatus.textContent = persisted ? "Persistente" : "Padrão";
    }

    if (navigator.storage.estimate) {
      const estimate = await navigator.storage.estimate();
      const usage = Number(estimate.usage || 0);
      const quota = Number(estimate.quota || 0);
      const formatMB = bytes => `${(bytes / 1024 / 1024).toFixed(bytes < 10 * 1024 * 1024 ? 1 : 0)} MB`;
      els.storageUsage.textContent = quota
        ? `${formatMB(usage)} / ${formatMB(quota)}`
        : formatMB(usage);
    }
  }

  function formatSyncTime(iso) {
    if (!iso) return "Ainda não sincronizado";
    const d = new Date(iso);
    return d.toLocaleString("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit"
    });
  }

  function renderCloudState(state = FinanceCloud.getState()) {
    const configured = state.configured;
    const authenticated = state.authenticated;

    els.cloudNotConfigured.classList.toggle("hidden", configured);
    els.cloudLoggedOut.classList.toggle("hidden", !configured || authenticated);
    els.cloudLoggedIn.classList.toggle("hidden", !configured || !authenticated);

    els.cloudBadge.classList.remove("online", "syncing", "error");

    if (!configured) {
      els.cloudBadge.textContent = "Não configurado";
    } else if (state.error) {
      els.cloudBadge.textContent = "Erro";
      els.cloudBadge.classList.add("error");
    } else if (!navigator.onLine) {
      els.cloudBadge.textContent = "Offline";
    } else if (state.syncing) {
      els.cloudBadge.textContent = "Sincronizando";
      els.cloudBadge.classList.add("syncing");
    } else if (authenticated) {
      els.cloudBadge.textContent = "Sincronizado";
      els.cloudBadge.classList.add("online");
    } else {
      els.cloudBadge.textContent = "Sem login";
    }

    if (authenticated) {
      els.cloudUserEmail.textContent = state.user?.email || "Conta conectada";
      els.cloudLastSync.textContent = formatSyncTime(state.lastSync);
    }
  }

  async function syncAfterChange() {
    if (FinanceCloud.isAuthenticated() && navigator.onLine) {
      await FinanceCloud.syncNow({ silent: true });
    }
  }

  async function refreshAll() {
    transactions = await FinanceStorage.getAll();
    renderDashboard();
    renderTransactionFilters();
    renderAllTransactions();
    renderHistory();
    if (window.FinanceInvestments) await FinanceInvestments.refresh(selectedMonth);
    refreshStorageInfo().catch(() => {});
  }

  function setView(viewName) {
    document.querySelectorAll(".view").forEach(view => {
      view.classList.toggle("active", view.dataset.view === viewName);
    });

    document.querySelectorAll(".nav-item").forEach(button => {
      button.classList.toggle("active", button.dataset.nav === viewName);
    });

    if (viewName === "dashboard") renderDashboard();
    if (viewName === "transactions") {
      renderTransactionFilters();
      renderAllTransactions();
    }
    if (viewName === "history") renderHistory();
    if (viewName === "investments" && window.FinanceInvestments) FinanceInvestments.refresh(selectedMonth);

    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function resetForm() {
    els.form.reset();
    els.editingId.value = "";
    els.formTitle.textContent = "Nova movimentação";
    els.submitButton.textContent = "Adicionar movimentação";
    els.cancelEdit.classList.add("hidden");
    els.type.value = "expense";
    setCategoryOptions();
    els.date.value = localToday();
  }

  async function beginEdit(id) {
    const t = await FinanceStorage.get(id);
    if (!t) return;

    els.editingId.value = t.id;
    els.description.value = t.description;
    els.amount.value = t.amount.toFixed(2).replace(".", ",");
    els.type.value = t.type;
    setCategoryOptions(t.category);
    els.date.value = t.date;

    els.formTitle.textContent = "Editar movimentação";
    els.submitButton.textContent = "Salvar alterações";
    els.cancelEdit.classList.remove("hidden");
    setView("transactions");
    els.description.focus();
  }

  async function deleteTransaction(id) {
    const t = await FinanceStorage.get(id);
    if (!t) return;

    if (!confirm(`Excluir “${t.description}” no valor de ${currency.format(t.amount)}?`)) return;

    await FinanceStorage.remove(id);
    if (els.editingId.value === id) resetForm();
    await refreshAll();
    await syncAfterChange();
    showToast("Movimentação excluída.");
  }

  async function handleSubmit(event) {
    event.preventDefault();

    const description = els.description.value.trim();
    const amount = parseMoney(els.amount.value);
    const type = els.type.value;
    const category = els.category.value;
    const date = els.date.value;
    const editingId = els.editingId.value;

    if (!description) return showToast("Digite uma descrição.");
    if (!Number.isFinite(amount) || amount <= 0) return showToast("Digite um valor válido.");
    if (!date) return showToast("Selecione a data.");

    const existing = editingId ? await FinanceStorage.get(editingId) : null;
    const now = new Date().toISOString();

    const transaction = {
      id: editingId || makeId(),
      description,
      amount: Math.round(amount * 100) / 100,
      type,
      category,
      date,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
      deleted: false
    };

    await FinanceStorage.put(transaction);
    selectedMonth = parseMonthKey(date.slice(0, 7));
    resetForm();
    await refreshAll();
    await syncAfterChange();
    showToast(editingId ? "Movimentação atualizada." : "Movimentação adicionada.");
  }

  async function importBackup(file) {
    try {
      const data = await FinanceBackup.readBackupFile(file);
      const message = `O backup possui ${data.transactions.length} movimentações e ${data.investmentSnapshots.length} atualizações de carteira. Importar substituirá todos os dados atuais deste navegador. Continuar?`;

      if (!confirm(message)) return;

      await Promise.all([
        FinanceStorage.replaceAll(data.transactions),
        FinanceStorage.replaceAllSnapshots(data.investmentSnapshots)
      ]);
      if (FinanceCloud.isAuthenticated() && navigator.onLine) {
        await FinanceCloud.replaceRemoteFromLocal();
      }
      await refreshAll();
      showToast("Backup importado com sucesso.");
    } catch (error) {
      console.error(error);
      alert(`Não foi possível importar o backup.\n\n${error.message}`);
    } finally {
      els.importBackup.value = "";
    }
  }

  async function requestPersistence() {
    if (!navigator.storage?.persist) {
      showToast("Este navegador não oferece essa opção.");
      return;
    }

    const granted = await navigator.storage.persist();
    await refreshStorageInfo();
    showToast(granted ? "Armazenamento persistente concedido." : "O navegador manteve o modo padrão.");
  }

  async function clearAll() {
    const confirmation = prompt('Para apagar tudo, digite exatamente: APAGAR');
    if (confirmation !== "APAGAR") {
      showToast("Limpeza cancelada.");
      return;
    }

    if (FinanceCloud.isAuthenticated()) {
      await Promise.all([FinanceStorage.markAllDeleted(), FinanceStorage.markAllSnapshotsDeleted()]);
      await syncAfterChange();
    } else {
      await Promise.all([FinanceStorage.clear(), FinanceStorage.clearSnapshots()]);
    }
    resetForm();
    await refreshAll();
    showToast("Todos os dados financeiros foram apagados.");
  }

  function registerEvents() {
    document.querySelectorAll(".nav-item").forEach(button => {
      button.addEventListener("click", () => setView(button.dataset.nav));
    });

    document.querySelectorAll("[data-nav-target]").forEach(button => {
      button.addEventListener("click", () => setView(button.dataset.navTarget));
    });

    els.prevMonth.addEventListener("click", () => {
      selectedMonth = addMonths(selectedMonth, -1);
      renderDashboard();
      renderHistory();
    });

    els.nextMonth.addEventListener("click", () => {
      selectedMonth = addMonths(selectedMonth, 1);
      renderDashboard();
      renderHistory();
    });

    els.monthPickerButton.addEventListener("click", () => {
      if (typeof els.monthPicker.showPicker === "function") {
        els.monthPicker.showPicker();
      } else {
        els.monthPicker.click();
      }
    });

    els.monthPicker.addEventListener("change", () => {
      if (!els.monthPicker.value) return;
      selectedMonth = parseMonthKey(els.monthPicker.value);
      renderDashboard();
      renderHistory();
    });

    els.type.addEventListener("change", () => setCategoryOptions());
    els.form.addEventListener("submit", handleSubmit);
    els.cancelEdit.addEventListener("click", resetForm);

    els.transactionMonthFilter.addEventListener("change", renderAllTransactions);
    els.transactionTypeFilter.addEventListener("change", renderAllTransactions);
    els.historyRange.addEventListener("change", renderHistory);

    els.allTransactions.addEventListener("click", event => {
      const button = event.target.closest("[data-action]");
      if (!button) return;
      if (button.dataset.action === "edit") beginEdit(button.dataset.id);
      if (button.dataset.action === "delete") deleteTransaction(button.dataset.id);
    });

    els.exportBackup.addEventListener("click", async () => {
      const snapshots = await FinanceStorage.getAllSnapshots();
      FinanceBackup.exportBackup(transactions, snapshots);
    });

    els.importBackup.addEventListener("change", () => {
      const [file] = els.importBackup.files;
      if (file) importBackup(file);
    });

    els.requestPersistence.addEventListener("click", requestPersistence);
    els.clearAllData.addEventListener("click", clearAll);

    els.cloudAuthForm.addEventListener("submit", async event => {
      event.preventDefault();
      try {
        els.cloudSignIn.disabled = true;
        await FinanceCloud.signIn(
          els.cloudEmail.value.trim(),
          els.cloudPassword.value
        );
        await refreshAll();
        showToast("Conta conectada e sincronizada.");
      } catch (error) {
        alert(`Não foi possível entrar.\n\n${error.message}`);
      } finally {
        els.cloudSignIn.disabled = false;
      }
    });

    els.cloudSignUp.addEventListener("click", async () => {
      const email = els.cloudEmail.value.trim();
      const password = els.cloudPassword.value;

      if (!email || password.length < 6) {
        showToast("Informe e-mail e uma senha com pelo menos 6 caracteres.");
        return;
      }

      try {
        els.cloudSignUp.disabled = true;
        const data = await FinanceCloud.signUp(email, password);

        if (data.session) {
          showToast("Conta criada e conectada.");
        } else {
          alert(
            "Conta criada. O Supabase enviou um e-mail de confirmação. " +
            "Confirme o endereço e depois volte ao aplicativo para entrar."
          );
        }
      } catch (error) {
        alert(`Não foi possível criar a conta.\n\n${error.message}`);
      } finally {
        els.cloudSignUp.disabled = false;
      }
    });

    els.cloudSyncNow.addEventListener("click", async () => {
      await FinanceCloud.syncNow();
      await refreshAll();
      showToast("Sincronização concluída.");
    });

    els.cloudSignOut.addEventListener("click", async () => {
      await FinanceCloud.signOut();
      renderCloudState();
      showToast("Você saiu da conta.");
    });

    window.addEventListener("finance-cloud-status", event => {
      renderCloudState(event.detail);
    });

    window.addEventListener("finance-cloud-change", async () => {
      await refreshAll();
      renderCloudState();
    });

    window.addEventListener("resize", () => {
      renderDashboard();
      renderHistory();
      if (window.FinanceInvestments) FinanceInvestments.refresh(selectedMonth);
    });

    window.addEventListener("beforeinstallprompt", event => {
      event.preventDefault();
      deferredInstallPrompt = event;
      els.installApp.classList.remove("hidden");
      els.installHelp.textContent = "Seu navegador informou que o aplicativo está pronto para instalação.";
    });

    els.installApp.addEventListener("click", async () => {
      if (!deferredInstallPrompt) return;
      deferredInstallPrompt.prompt();
      await deferredInstallPrompt.userChoice;
      deferredInstallPrompt = null;
      els.installApp.classList.add("hidden");
    });

    window.addEventListener("appinstalled", () => {
      deferredInstallPrompt = null;
      els.installApp.classList.add("hidden");
      showToast("Aplicativo instalado.");
    });
  }

  async function init() {
    try {
      els.databaseStatus.textContent = "IndexedDB";
      els.date.value = localToday();
      setCategoryOptions();
      registerEvents();
      if (window.FinanceInvestments) FinanceInvestments.init();
      await FinanceCloud.init();
      renderCloudState();

      const migrated = await FinanceStorage.migrateFromV1();
      await refreshAll();
      await syncAfterChange();

      if (migrated > 0) {
        showToast(`${migrated} movimentação${migrated === 1 ? "" : "ões"} da V1 migrada${migrated === 1 ? "" : "s"}.`);
      }

      if ("serviceWorker" in navigator) {
        navigator.serviceWorker.register("./service-worker.js").catch(error => {
          console.warn("Falha ao registrar service worker:", error);
        });
      }
    } catch (error) {
      console.error(error);
      els.databaseStatus.textContent = "Erro";
      alert(
        "Não foi possível iniciar o banco de dados local. " +
        "Abra o aplicativo em um navegador normal (não em modo privado) e tente novamente."
      );
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
