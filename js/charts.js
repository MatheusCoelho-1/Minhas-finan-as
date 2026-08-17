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

  function drawGroupedBars(canvas, data, options = {}) {
    if (!canvas) return;
    const { ctx, width, height } = resizeCanvas(canvas, options.height || 210);

    const incomeColor = cssColor("--income", "#168a54");
    const expenseColor = cssColor("--expense", "#c43d4d");
    const muted = cssColor("--muted", "#6b7280");
    const border = cssColor("--border", "#e5e7eb");

    ctx.clearRect(0, 0, width, height);

    const left = 42;
    const right = 8;
    const top = 15;
    const bottom = 32;
    const plotW = width - left - right;
    const plotH = height - top - bottom;

    const maxValue = Math.max(
      1,
      ...data.flatMap(d => [Number(d.income) || 0, Number(d.expense) || 0])
    );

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
    const barW = Math.min(18, groupW * .28);
    const gap = 3;

    data.forEach((d, i) => {
      const center = left + groupW * i + groupW / 2;

      const incomeH = plotH * ((Number(d.income) || 0) / maxValue);
      const expenseH = plotH * ((Number(d.expense) || 0) / maxValue);

      ctx.fillStyle = incomeColor;
      ctx.beginPath();
      ctx.roundRect(center - barW - gap / 2, top + plotH - incomeH, barW, incomeH, 4);
      ctx.fill();

      ctx.fillStyle = expenseColor;
      ctx.beginPath();
      ctx.roundRect(center + gap / 2, top + plotH - expenseH, barW, expenseH, 4);
      ctx.fill();

      ctx.fillStyle = muted;
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.fillText(d.label, center, top + plotH + 9);
    });
  }

  window.FinanceCharts = {
    drawGroupedBars
  };
})();
