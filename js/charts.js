(() => {
  "use strict";

  function cssColor(name, fallback) {
    const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    return value || fallback;
  }

  function resizeCanvas(canvas, cssHeight) {
    const ratio = Math.max(1, window.devicePixelRatio || 1);
    const width = Math.max(280, canvas.clientWidth || canvas.parentElement.clientWidth || 320);
    const height = cssHeight;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    canvas.style.height = `${height}px`;
    const ctx = canvas.getContext("2d");
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    return { ctx, width, height };
  }

  function shortMoney(value) {
    const abs = Math.abs(value);
    if (abs >= 1000000) return `${(value / 1000000).toFixed(1).replace(".", ",")} mi`;
    if (abs >= 1000) return `${(value / 1000).toFixed(abs >= 10000 ? 0 : 1).replace(".", ",")} mil`;
    return Math.round(value).toLocaleString("pt-BR");
  }

  function rect(ctx, x, y, w, h, radius = 4) {
    if (w <= 0 || h <= 0) return;
    if (typeof ctx.roundRect === "function") {
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, radius);
      ctx.fill();
    } else {
      ctx.fillRect(x, y, w, h);
    }
  }

  function drawGroupedBars(canvas, data, options = {}) {
    if (!canvas) return;
    const { ctx, width, height } = resizeCanvas(canvas, options.height || 220);

    const incomeColor = cssColor("--income", "#168a54");
    const investmentColor = cssColor("--investment", "#2563eb");
    const expenseColor = cssColor("--expense", "#c43d4d");
    const muted = cssColor("--muted", "#6b7280");
    const border = cssColor("--border", "#e5e7eb");

    ctx.clearRect(0, 0, width, height);

    const left = 43, right = 8, top = 15, bottom = 34;
    const plotW = width - left - right;
    const plotH = height - top - bottom;
    const maxValue = Math.max(1, ...data.flatMap(d => [Number(d.income) || 0, Number(d.expense) || 0]));

    ctx.font = "10px system-ui, sans-serif";
    ctx.fillStyle = muted;
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";

    for (let i = 0; i <= 3; i++) {
      const y = top + (plotH * i / 3);
      const value = maxValue * (1 - i / 3);
      ctx.fillText(shortMoney(value), left - 7, y);
      ctx.strokeStyle = border;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(left, y);
      ctx.lineTo(width - right, y);
      ctx.stroke();
    }

    const groupW = plotW / Math.max(1, data.length);
    const barW = Math.min(19, groupW * .28);
    const gap = 4;

    data.forEach((d, i) => {
      const center = left + groupW * i + groupW / 2;
      const income = Math.max(0, Number(d.income) || 0);
      const expense = Math.max(0, Number(d.expense) || 0);
      const investment = Math.max(0, Number(d.investment) || 0);

      // Blue is the invested fraction of the month's income, capped at 100% of the income bar.
      const blueValue = Math.min(investment, income);
      const greenValue = Math.max(0, income - blueValue);
      const greenH = plotH * (greenValue / maxValue);
      const blueH = plotH * (blueValue / maxValue);
      const expenseH = plotH * (expense / maxValue);
      const baseY = top + plotH;
      const incomeX = center - barW - gap / 2;

      ctx.fillStyle = incomeColor;
      rect(ctx, incomeX, baseY - greenH, barW, greenH, blueH > 0 ? 2 : 4);

      ctx.fillStyle = investmentColor;
      rect(ctx, incomeX, baseY - greenH - blueH, barW, blueH, 4);

      ctx.fillStyle = expenseColor;
      rect(ctx, center + gap / 2, baseY - expenseH, barW, expenseH, 4);

      ctx.fillStyle = muted;
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.fillText(d.label, center, baseY + 10);
    });
  }

  function drawPieChart(canvas, entries, options = {}) {
    if (!canvas) return;
    const { ctx, width, height } = resizeCanvas(canvas, options.height || 250);
    ctx.clearRect(0, 0, width, height);

    const palette = options.colors || ["#2563eb", "#0ea5e9", "#14b8a6", "#8b5cf6", "#f59e0b"];
    const valid = entries.filter(item => Number(item.value) > 0);
    const total = valid.reduce((sum, item) => sum + Number(item.value), 0);
    const cx = width / 2, cy = height / 2;
    const radius = Math.min(width, height) * .39;

    if (total <= 0) {
      ctx.strokeStyle = cssColor("--border", "#e5e7eb");
      ctx.lineWidth = 18;
      ctx.beginPath();
      ctx.arc(cx, cy, radius * .72, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = cssColor("--muted", "#6b7280");
      ctx.font = "12px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("Sem valores", cx, cy);
      return;
    }

    let start = -Math.PI / 2;
    valid.forEach((item, index) => {
      const end = start + (Number(item.value) / total) * Math.PI * 2;
      ctx.fillStyle = palette[index % palette.length];
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, radius, start, end);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2;
      ctx.stroke();
      start = end;
    });
  }

  function drawReturnBars(canvas, data, options = {}) {
    if (!canvas) return;
    const { ctx, width, height } = resizeCanvas(canvas, options.height || 240);
    const positive = cssColor("--income", "#168a54");
    const negative = cssColor("--expense", "#c43d4d");
    const muted = cssColor("--muted", "#6b7280");
    const border = cssColor("--border", "#e5e7eb");
    ctx.clearRect(0, 0, width, height);

    const left = 48, right = 8, top = 16, bottom = 36;
    const plotW = width - left - right;
    const plotH = height - top - bottom;
    const maxAbs = Math.max(1, ...data.map(d => Math.abs(Number(d.value) || 0)));
    const zeroY = top + plotH / 2;

    ctx.font = "10px system-ui, sans-serif";
    ctx.fillStyle = muted;
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";

    [[maxAbs, top], [0, zeroY], [-maxAbs, top + plotH]].forEach(([value, y], idx) => {
      ctx.fillText(shortMoney(value), left - 7, y);
      ctx.strokeStyle = idx === 1 ? muted : border;
      ctx.lineWidth = idx === 1 ? 1.2 : 1;
      ctx.beginPath();
      ctx.moveTo(left, y);
      ctx.lineTo(width - right, y);
      ctx.stroke();
    });

    const groupW = plotW / Math.max(1, data.length);
    const barW = Math.min(24, groupW * .48);

    data.forEach((d, i) => {
      const center = left + groupW * i + groupW / 2;
      const value = Number(d.value) || 0;
      const h = (Math.abs(value) / maxAbs) * (plotH / 2);
      ctx.fillStyle = value >= 0 ? positive : negative;
      if (value >= 0) rect(ctx, center - barW / 2, zeroY - h, barW, h, 4);
      else rect(ctx, center - barW / 2, zeroY, barW, h, 4);
      ctx.fillStyle = muted;
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.fillText(d.label, center, top + plotH + 10);
    });
  }

  window.FinanceCharts = { drawGroupedBars, drawFinancialBars: drawGroupedBars, drawPieChart, drawReturnBars };
})();
