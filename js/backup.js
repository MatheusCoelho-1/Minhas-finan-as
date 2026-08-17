(() => {
  "use strict";

  const BACKUP_VERSION = 4;
  const VALID_TYPES = new Set(["income", "expense", "investment"]);

  function makeId() {
    return crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;
  }

  function validateTransaction(item) {
    if (!item || typeof item !== "object") return null;
    const amount = Number(item.amount);
    const type = VALID_TYPES.has(item.type) ? item.type : null;
    const description = String(item.description || "").trim();
    const category = String(item.category || "").trim();
    const date = String(item.date || "");
    if (!Number.isFinite(amount) || amount <= 0) return null;
    if (!type || !description || !category || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
    return {
      id: String(item.id || makeId()),
      description,
      amount: Math.round(amount * 100) / 100,
      type,
      category,
      date,
      createdAt: item.createdAt || new Date().toISOString(),
      updatedAt: item.updatedAt || new Date().toISOString(),
      deleted: false
    };
  }

  function validateSnapshot(item) {
    if (!item || typeof item !== "object") return null;
    const date = String(item.date || "");
    const grossTotal = Number(item.grossTotal);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(grossTotal) || grossTotal < 0) return null;
    const categoryValues = {};
    const source = item.categoryValues && typeof item.categoryValues === "object" ? item.categoryValues : {};
    for (const [key, value] of Object.entries(source)) {
      const numeric = Number(value);
      if (Number.isFinite(numeric) && numeric >= 0) categoryValues[String(key)] = Math.round(numeric * 100) / 100;
    }
    return {
      id: String(item.id || makeId()),
      date,
      grossTotal: Math.round(grossTotal * 100) / 100,
      categoryValues,
      createdAt: item.createdAt || new Date().toISOString(),
      updatedAt: item.updatedAt || new Date().toISOString(),
      deleted: false
    };
  }

  async function exportBackup(transactions, investmentSnapshots = []) {
    const payload = {
      app: "Minhas Finanças",
      version: BACKUP_VERSION,
      exportedAt: new Date().toISOString(),
      transactionCount: transactions.length,
      investmentSnapshotCount: investmentSnapshots.length,
      transactions,
      investmentSnapshots
    };

    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const now = new Date();
    const date = [now.getFullYear(), String(now.getMonth() + 1).padStart(2, "0"), String(now.getDate()).padStart(2, "0")].join("-");
    const link = document.createElement("a");
    link.href = url;
    link.download = `financas-backup-${date}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function readBackupFile(file) {
    const parsed = JSON.parse(await file.text());
    let txItems = [], snapItems = [];
    if (Array.isArray(parsed)) {
      txItems = parsed; // Backwards compatible V1/V2
    } else if (parsed && typeof parsed === "object") {
      txItems = Array.isArray(parsed.transactions) ? parsed.transactions : [];
      snapItems = Array.isArray(parsed.investmentSnapshots) ? parsed.investmentSnapshots : [];
    } else {
      throw new Error("Formato de backup não reconhecido.");
    }

    const transactions = txItems.map(validateTransaction).filter(Boolean);
    const investmentSnapshots = snapItems.map(validateSnapshot).filter(Boolean);
    if (txItems.length > 0 && transactions.length === 0) throw new Error("Nenhuma movimentação válida encontrada.");
    return { transactions, investmentSnapshots };
  }

  window.FinanceBackup = { exportBackup, readBackupFile };
})();
