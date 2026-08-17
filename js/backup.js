(() => {
  "use strict";

  const BACKUP_VERSION = 2;

  function validateTransaction(item) {
    if (!item || typeof item !== "object") return null;

    const amount = Number(item.amount);
    const type = item.type === "income" ? "income" : item.type === "expense" ? "expense" : null;
    const description = String(item.description || "").trim();
    const category = String(item.category || "").trim();
    const date = String(item.date || "");

    if (!Number.isFinite(amount) || amount <= 0) return null;
    if (!type || !description || !category || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;

    return {
      id: String(item.id || (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`)),
      description,
      amount: Math.round(amount * 100) / 100,
      type,
      category,
      date,
      createdAt: item.createdAt || new Date().toISOString(),
      updatedAt: item.updatedAt || new Date().toISOString()
    };
  }

  async function exportBackup(transactions) {
    const payload = {
      app: "Minhas Finanças",
      version: BACKUP_VERSION,
      exportedAt: new Date().toISOString(),
      transactionCount: transactions.length,
      transactions
    };

    const json = JSON.stringify(payload, null, 2);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);

    const now = new Date();
    const date = [
      now.getFullYear(),
      String(now.getMonth() + 1).padStart(2, "0"),
      String(now.getDate()).padStart(2, "0")
    ].join("-");

    const link = document.createElement("a");
    link.href = url;
    link.download = `financas-backup-${date}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();

    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function readBackupFile(file) {
    const text = await file.text();
    const parsed = JSON.parse(text);

    let items;
    if (Array.isArray(parsed)) {
      items = parsed;
    } else if (parsed && Array.isArray(parsed.transactions)) {
      items = parsed.transactions;
    } else {
      throw new Error("Formato de backup não reconhecido.");
    }

    const valid = items.map(validateTransaction).filter(Boolean);
    if (items.length > 0 && valid.length === 0) {
      throw new Error("Nenhuma movimentação válida encontrada.");
    }

    return valid;
  }

  window.FinanceBackup = {
    exportBackup,
    readBackupFile
  };
})();
