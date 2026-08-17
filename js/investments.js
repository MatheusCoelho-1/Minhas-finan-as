(() => {
  "use strict";

  const CATEGORIES = ["CDB", "LCI", "LCA", "Tesouro Direto IPCA+", "Tesouro Direto Selic"];
  const COLORS = ["#2563eb", "#0ea5e9", "#14b8a6", "#8b5cf6", "#f59e0b"];
  const currency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
  const monthFormatter = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric" });
  const shortMonthFormatter = new Intl.DateTimeFormat("pt-BR", { month: "short" });

  let initialized = false;
  let selectedMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  let transactions = [];
  let snapshots = [];

  const $ = id => document.getElementById(id);
  const els = {};

  function localToday() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }

  function monthKey(date) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
  }

  function addMonths(date, amount) {
    return new Date(date.getFullYear(), date.getMonth() + amount, 1);
  }

  function endOfMonthISO(date) {
    const d = new Date(date.getFullYear(), date.getMonth() + 1, 0);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }

  function displayDate(iso) {
    const [y, m, d] = iso.split("-").map(Number);
    return new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date(y, m - 1, d));
  }

  function parseMoney(value) {
    let s = String(value).trim().replace(/R\$/gi, "").replace(/\s/g, "");
    if (!s) return 0;
    if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
    else if ((s.match(/\./g) || []).length > 1) s = s.replace(/\./g, "");
    const n = Number(s);
    return Number.isFinite(n) ? n : 0;
  }

  function makeId() {
    return crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  }

  function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#039;" })[c]);
  }

  function emptyState(title, text) {
    return `<div class="empty-state"><strong>${escapeHTML(title)}</strong><p>${escapeHTML(text)}</p></div>`;
  }

  function setMoneyClass(element, value) {
    if (!element) return;
    element.classList.remove("positive", "negative");
    if (value > 0) element.classList.add("positive");
    if (value < 0) element.classList.add("negative");
  }

  function investmentTx(startExclusive = null, endInclusive = null) {
    return transactions.filter(t => {
      if (t.type !== "investment") return false;
      if (startExclusive && t.date <= startExclusive) return false;
      if (endInclusive && t.date > endInclusive) return false;
      return true;
    });
  }

  function contributionBetween(startExclusive, endInclusive) {
    return investmentTx(startExclusive, endInclusive).reduce((sum, t) => sum + Number(t.amount || 0), 0);
  }

  function sortedSnapshots() {
    const byDate = new Map();
    [...snapshots]
      .sort((a, b) => String(a.date).localeCompare(String(b.date)) || String(a.updatedAt || "").localeCompare(String(b.updatedAt || "")))
      .forEach(s => byDate.set(s.date, s));
    return [...byDate.values()].sort((a, b) => String(a.date).localeCompare(String(b.date)));
  }

  function metrics() {
    const list = sortedSnapshots();
    return list.map((s, i) => {
      const prev = i ? list[i - 1] : null;
      const contributions = prev ? contributionBetween(prev.date, s.date) : null;
      const base = prev ? Number(prev.grossTotal) + contributions : null;
      const result = prev ? Number(s.grossTotal) - base : null;
      const pct = prev && base > 0 ? (result / base) * 100 : null;
      return { ...s, previousGross: prev ? Number(prev.grossTotal) : null, contributions, returnAmount: result, returnPct: pct };
    });
  }

  function latestSnapshotAtOrBefore(dateISO) {
    return sortedSnapshots().filter(s => s.date <= dateISO).at(-1) || null;
  }

  function estimatedAllocation(dateISO = localToday()) {
    const latest = latestSnapshotAtOrBefore(dateISO);
    const values = Object.fromEntries(CATEGORIES.map(c => [c, 0]));
    let baseDate = null;
    let source = "contributions";

    if (latest) {
      source = "snapshot";
      baseDate = latest.date;
      for (const c of CATEGORIES) values[c] = Number(latest.categoryValues?.[c]) || 0;
    }

    for (const t of investmentTx(baseDate, dateISO)) {
      if (Object.prototype.hasOwnProperty.call(values, t.category)) values[t.category] += Number(t.amount) || 0;
    }

    return { values, total: Object.values(values).reduce((a, b) => a + b, 0), latest, source };
  }

  function monthReturn(date) {
    const key = monthKey(date);
    const list = metrics().filter(m => m.date.slice(0, 7) === key && m.returnAmount !== null);
    if (!list.length) return null;
    return list.reduce((sum, m) => sum + m.returnAmount, 0);
  }

  function monthlyReturnSeries(count) {
    const all = metrics();
    const result = [];
    for (let off = count - 1; off >= 0; off--) {
      const d = addMonths(selectedMonth, -off);
      const key = monthKey(d);
      const ms = all.filter(m => m.date.slice(0, 7) === key && m.returnAmount !== null);
      const raw = shortMonthFormatter.format(d).replace(".", "");
      result.push({
        date: d,
        key,
        label: raw.charAt(0).toUpperCase() + raw.slice(1),
        value: ms.reduce((sum, m) => sum + m.returnAmount, 0),
        metrics: ms,
        hasMeasurement: ms.length > 0
      });
    }
    return result;
  }

  function renderHome() {
    const end = endOfMonthISO(selectedMonth);
    const allocation = estimatedAllocation(end);
    const monthlyContribution = investmentTx(null, end).filter(t => t.date.slice(0, 7) === monthKey(selectedMonth)).reduce((s, t) => s + Number(t.amount || 0), 0);
    const monthlyIncome = transactions.filter(t => t.type === "income" && t.date.slice(0, 7) === monthKey(selectedMonth)).reduce((s, t) => s + Number(t.amount || 0), 0);
    const ret = monthReturn(selectedMonth);

    if (els.homeInvestmentGross) els.homeInvestmentGross.textContent = allocation.total > 0 ? currency.format(allocation.total) : "—";
    if (els.homeInvestmentContribution) els.homeInvestmentContribution.textContent = currency.format(monthlyContribution);
    if (els.homeInvestmentRate) els.homeInvestmentRate.textContent = `${(monthlyIncome > 0 ? monthlyContribution / monthlyIncome * 100 : 0).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
    if (els.homeInvestmentReturn) {
      els.homeInvestmentReturn.textContent = ret === null ? "Sem atualização" : currency.format(ret);
      els.homeInvestmentReturn.classList.remove("positive", "negative");
      if (ret !== null) setMoneyClass(els.homeInvestmentReturn, ret);
    }
  }

  function renderPortfolio() {
    const alloc = estimatedAllocation(localToday());
    const ms = metrics();
    const latest = ms.at(-1) || null;
    const totalContrib = investmentTx().reduce((s, t) => s + Number(t.amount || 0), 0);

    els.investmentEstimatedGross.textContent = currency.format(alloc.total);
    els.investmentLastGross.textContent = latest ? currency.format(latest.grossTotal) : "—";
    els.investmentTotalContributions.textContent = currency.format(totalContrib);
    els.investmentLatestReturn.textContent = latest && latest.returnAmount !== null ? currency.format(latest.returnAmount) : "—";
    els.investmentLatestReturn.classList.remove("positive", "negative");
    if (latest && latest.returnAmount !== null) setMoneyClass(els.investmentLatestReturn, latest.returnAmount);

    const entries = CATEGORIES.map((c, i) => ({ label: c, value: Number(alloc.values[c]) || 0, color: COLORS[i] }));
    FinanceCharts.drawPieChart(els.investmentPieChart, entries, { height: 250, colors: COLORS });

    if (alloc.total <= 0) {
      els.investmentAllocationSummary.innerHTML = emptyState("Carteira ainda vazia", "Cadastre aportes ou informe seus valores brutos atuais.");
      els.allocationDataNote.textContent = "";
    } else {
      els.investmentAllocationSummary.innerHTML = entries.map((e, i) => {
        const pct = alloc.total ? e.value / alloc.total * 100 : 0;
        return `<div class="allocation-row"><span class="allocation-swatch" style="background:${COLORS[i]}"></span><div class="allocation-name"><strong>${escapeHTML(e.label)}</strong><span>${pct.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}% da carteira</span></div><strong class="allocation-value">${currency.format(e.value)}</strong></div>`;
      }).join("");
      els.allocationDataNote.textContent = alloc.source === "snapshot" && alloc.latest
        ? `Base: valores brutos informados em ${displayDate(alloc.latest.date)}, acrescidos dos aportes posteriores.`
        : "Sem atualização de valor bruto: a composição usa apenas os aportes cadastrados.";
    }

    renderSnapshotHistory();
    updatePreview();
  }

  function renderReturns() {
    const count = Number(els.returnRange.value) || 12;
    const series = monthlyReturnSeries(count);
    FinanceCharts.drawReturnBars(els.investmentReturnChart, series, { height: 240 });
    const measured = [...series].reverse().filter(x => x.hasMeasurement);
    if (!measured.length) {
      els.investmentReturnHistory.innerHTML = emptyState("Ainda não há rendimento calculável", "É preciso ter pelo menos duas atualizações de valor bruto.");
      return;
    }
    els.investmentReturnHistory.innerHTML = measured.map(item => {
      const contrib = item.metrics.reduce((s, m) => s + (m.contributions || 0), 0);
      const last = item.metrics.at(-1);
      return `<article class="return-item"><div><strong>${monthFormatter.format(item.date)}</strong><span>Aportes no período: ${currency.format(contrib)}</span></div><div class="return-item-value"><strong class="${item.value >= 0 ? "positive" : "negative"}">${item.value >= 0 ? "+" : "−"} ${currency.format(Math.abs(item.value))}</strong>${last?.returnPct !== null ? `<span>${last.returnPct >= 0 ? "+" : ""}${last.returnPct.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%</span>` : ""}</div></article>`;
    }).join("");
  }

  function buildFields() {
    els.snapshotCategoryFields.innerHTML = CATEGORIES.map(c => `<div class="field"><label>${escapeHTML(c)}</label><div class="money-input"><span>R$</span><input data-snapshot-category="${escapeHTML(c)}" inputmode="decimal" placeholder="0,00" value="0,00"></div></div>`).join("");
    els.snapshotCategoryFields.querySelectorAll("[data-snapshot-category]").forEach(input => input.addEventListener("input", updatePreview));
  }

  function readValues() {
    const values = {};
    els.snapshotCategoryFields.querySelectorAll("[data-snapshot-category]").forEach(input => {
      values[input.dataset.snapshotCategory] = Math.max(0, Math.round(parseMoney(input.value) * 100) / 100);
    });
    return values;
  }

  function formTotal() {
    return Object.values(readValues()).reduce((s, v) => s + v, 0);
  }

  function previousFor(date, editingId = null) {
    return sortedSnapshots().filter(s => s.id !== editingId && s.date < date).at(-1) || null;
  }

  function updatePreview() {
    if (!els.snapshotDate) return;
    const date = els.snapshotDate.value || localToday();
    const gross = formTotal();
    const previous = previousFor(date, els.snapshotEditingId.value || null);
    els.snapshotGrossTotal.textContent = currency.format(gross);
    if (!previous) {
      els.snapshotPreviousGross.textContent = "Primeira medição";
      els.snapshotContributions.textContent = currency.format(0);
      els.snapshotReturnPreview.textContent = "Será usada como base";
      els.snapshotReturnPreview.classList.remove("positive", "negative");
      return;
    }
    const contributions = contributionBetween(previous.date, date);
    const result = gross - (Number(previous.grossTotal) + contributions);
    els.snapshotPreviousGross.textContent = currency.format(previous.grossTotal);
    els.snapshotContributions.textContent = currency.format(contributions);
    els.snapshotReturnPreview.textContent = currency.format(result);
    setMoneyClass(els.snapshotReturnPreview, result);
  }

  function prefillForm() {
    els.snapshotEditingId.value = "";
    els.snapshotFormTitle.textContent = "Informar valores brutos atuais";
    els.saveSnapshotButton.textContent = "Salvar atualização da carteira";
    els.cancelSnapshotEdit.classList.add("hidden");
    els.snapshotDate.value = localToday();
    const alloc = estimatedAllocation(localToday());
    els.snapshotCategoryFields.querySelectorAll("[data-snapshot-category]").forEach(input => {
      input.value = Number(alloc.values[input.dataset.snapshotCategory] || 0).toFixed(2).replace(".", ",");
    });
    updatePreview();
  }

  async function saveSnapshot(event) {
    event.preventDefault();
    const date = els.snapshotDate.value;
    if (!date) return;
    const categoryValues = readValues();
    const grossTotal = Object.values(categoryValues).reduce((s, v) => s + v, 0);
    if (grossTotal <= 0) { alert("Informe pelo menos um valor bruto de investimento."); return; }

    const editingId = els.snapshotEditingId.value;
    const sameDate = sortedSnapshots().find(s => s.date === date && s.id !== editingId);
    const existing = editingId ? await FinanceStorage.getSnapshot(editingId) : sameDate ? await FinanceStorage.getSnapshot(sameDate.id) : null;
    const now = new Date().toISOString();
    await FinanceStorage.putSnapshot({
      id: existing?.id || editingId || makeId(),
      date,
      grossTotal: Math.round(grossTotal * 100) / 100,
      categoryValues,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
      deleted: false
    });

    if (FinanceCloud.isAuthenticated() && navigator.onLine) await FinanceCloud.syncNow({ silent: true });
    await refresh(selectedMonth);
    prefillForm();
  }

  async function editSnapshot(id) {
    const s = await FinanceStorage.getSnapshot(id);
    if (!s) return;
    els.snapshotEditingId.value = s.id;
    els.snapshotDate.value = s.date;
    els.snapshotCategoryFields.querySelectorAll("[data-snapshot-category]").forEach(input => {
      input.value = Number(s.categoryValues?.[input.dataset.snapshotCategory] || 0).toFixed(2).replace(".", ",");
    });
    els.snapshotFormTitle.textContent = "Editar valores brutos";
    els.saveSnapshotButton.textContent = "Salvar alterações";
    els.cancelSnapshotEdit.classList.remove("hidden");
    updatePreview();
    els.snapshotForm.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function deleteSnapshot(id) {
    const s = await FinanceStorage.getSnapshot(id);
    if (!s || !confirm(`Excluir a atualização de ${displayDate(s.date)} no valor de ${currency.format(s.grossTotal)}?`)) return;
    await FinanceStorage.removeSnapshot(id);
    if (FinanceCloud.isAuthenticated() && navigator.onLine) await FinanceCloud.syncNow({ silent: true });
    await refresh(selectedMonth);
    if (els.snapshotEditingId.value === id) prefillForm();
  }

  function renderSnapshotHistory() {
    const list = [...metrics()].reverse();
    if (!list.length) {
      els.snapshotHistory.innerHTML = emptyState("Nenhuma atualização ainda", "Informe os valores brutos atuais para criar a primeira base de rendimento.");
      return;
    }
    els.snapshotHistory.innerHTML = list.map(m => `<article class="snapshot-item"><div><strong>${displayDate(m.date)}</strong><span>Bruto ${currency.format(m.grossTotal)}</span></div><div class="snapshot-return">${m.returnAmount === null ? `<span class="muted-text">Base inicial</span>` : `<strong class="${m.returnAmount >= 0 ? "positive" : "negative"}">${m.returnAmount >= 0 ? "+" : "−"} ${currency.format(Math.abs(m.returnAmount))}</strong><span>${m.returnPct >= 0 ? "+" : ""}${m.returnPct.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%</span>`}</div><div class="transaction-actions snapshot-actions"><button class="mini-action edit" type="button" data-snapshot-action="edit" data-id="${escapeHTML(m.id)}">Editar</button><button class="mini-action delete" type="button" data-snapshot-action="delete" data-id="${escapeHTML(m.id)}">Excluir</button></div></article>`).join("");
  }

  async function refresh(month = selectedMonth) {
    selectedMonth = month instanceof Date ? month : selectedMonth;
    [transactions, snapshots] = await Promise.all([FinanceStorage.getAll(), FinanceStorage.getAllSnapshots()]);
    renderHome();
    renderPortfolio();
    renderReturns();
  }

  function init() {
    if (initialized) return;
    initialized = true;
    [
      "homeInvestmentGross", "homeInvestmentContribution", "homeInvestmentReturn", "homeInvestmentRate",
      "investmentEstimatedGross", "investmentLastGross", "investmentTotalContributions", "investmentLatestReturn",
      "investmentPieChart", "investmentAllocationSummary", "allocationDataNote", "snapshotForm", "snapshotFormTitle",
      "snapshotEditingId", "snapshotDate", "snapshotCategoryFields", "snapshotGrossTotal", "snapshotPreviousGross",
      "snapshotContributions", "snapshotReturnPreview", "saveSnapshotButton", "cancelSnapshotEdit", "snapshotHistory",
      "returnRange", "investmentReturnChart", "investmentReturnHistory"
    ].forEach(id => els[id] = $(id));

    buildFields();
    prefillForm();

    els.snapshotForm.addEventListener("submit", saveSnapshot);
    els.snapshotDate.addEventListener("change", updatePreview);
    els.cancelSnapshotEdit.addEventListener("click", prefillForm);
    els.returnRange.addEventListener("change", renderReturns);
    els.snapshotHistory.addEventListener("click", event => {
      const b = event.target.closest("[data-snapshot-action]");
      if (!b) return;
      if (b.dataset.snapshotAction === "edit") editSnapshot(b.dataset.id);
      if (b.dataset.snapshotAction === "delete") deleteSnapshot(b.dataset.id);
    });

    document.querySelectorAll("[data-investment-tab]").forEach(button => {
      button.addEventListener("click", () => {
        const tab = button.dataset.investmentTab;
        document.querySelectorAll("[data-investment-tab]").forEach(b => b.classList.toggle("active", b === button));
        document.querySelectorAll("[data-investment-panel]").forEach(p => p.classList.toggle("active", p.dataset.investmentPanel === tab));
        if (tab === "returns") renderReturns();
      });
    });
  }

  async function getActiveSnapshots() {
    return FinanceStorage.getAllSnapshots();
  }

  window.FinanceInvestments = { init, refresh, getActiveSnapshots };
})();
