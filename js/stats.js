/**
 * Pure statistical calculations for monthly and daily FX time series.
 */
(function () {
  const MONTH_NAMES_SHORT = [
    'Gen', 'Feb', 'Mar', 'Apr', 'Mag', 'Giu',
    'Lug', 'Ago', 'Set', 'Ott', 'Nov', 'Dic',
  ];

  function enrichMonthlyWithDeltas(series) {
    const byYm = {};
    series.forEach((r) => {
      byYm[r.ym] = r;
    });

    return series.map((row, idx) => {
      const prev = idx > 0 ? series[idx - 1] : null;
      const prevYearYm = `${row.year - 1}-${String(row.month).padStart(2, '0')}`;
      const prevYear = byYm[prevYearYm] || null;

      function pct(curr, base) {
        if (!base || base <= 0 || !curr) return null;
        return ((curr - base) / base) * 100;
      }

      return Object.assign({}, row, {
        momUsdBrl: prev ? pct(row.usdBrl, prev.usdBrl) : null,
        momEurBrl: prev ? pct(row.eurBrl, prev.eurBrl) : null,
        momEurUsd: prev ? pct(row.eurUsd, prev.eurUsd) : null,
        yoyUsdBrl: prevYear ? pct(row.usdBrl, prevYear.usdBrl) : null,
        yoyEurBrl: prevYear ? pct(row.eurBrl, prevYear.eurBrl) : null,
        yoyEurUsd: prevYear ? pct(row.eurUsd, prevYear.eurUsd) : null,
      });
    });
  }

  function summarizeValues(rows, field) {
    const vals = rows.map((r) => r[field]).filter((v) => typeof v === 'number' && v > 0);
    if (!vals.length) return { avg: null, min: null, max: null, open: null, close: null, yoyPct: null };
    const sum = vals.reduce((a, b) => a + b, 0);
    const open = vals[0];
    const close = vals[vals.length - 1];
    return {
      avg: sum / vals.length,
      min: Math.min(...vals),
      max: Math.max(...vals),
      open,
      close,
      yoyPct: open > 0 ? ((close - open) / open) * 100 : null,
    };
  }

  function computeAnnualSummaries(monthly) {
    const byYear = {};
    monthly.forEach((row) => {
      if (!byYear[row.year]) byYear[row.year] = [];
      byYear[row.year].push(row);
    });

    const years = Object.keys(byYear)
      .map(Number)
      .sort((a, b) => a - b)
      .map((year) => {
        const rows = byYear[year].slice().sort((a, b) => a.month - b.month);
        return {
          year,
          monthsCount: rows.length,
          usdBrl: summarizeValues(rows, 'usdBrl'),
          eurBrl: summarizeValues(rows, 'eurBrl'),
          eurUsd: summarizeValues(rows, 'eurUsd'),
        };
      });

    const totalAverage = {
      monthsCount: monthly.length,
      usdBrl: summarizeValues(monthly, 'usdBrl'),
      eurBrl: summarizeValues(monthly, 'eurBrl'),
      eurUsd: summarizeValues(monthly, 'eurUsd'),
    };

    return { years, totalAverage };
  }

  function computePairStats(series, field) {
    const valid = series.filter((r) => typeof r[field] === 'number' && r[field] > 0);
    if (!valid.length) return null;

    const values = valid.map((r) => r[field]);
    const sorted = values.slice().sort((a, b) => a - b);
    const n = values.length;
    const sum = values.reduce((a, b) => a + b, 0);
    const mean = sum / n;
    const median = n % 2 === 1 ? sorted[(n - 1) / 2] : (sorted[n / 2 - 1] + sorted[n / 2]) / 2;

    let minRow = valid[0];
    let maxRow = valid[0];
    valid.forEach((r) => {
      if (r[field] < minRow[field]) minRow = r;
      if (r[field] > maxRow[field]) maxRow = r;
    });

    const variance = values.reduce((acc, v) => acc + Math.pow(v - mean, 2), 0) / n;
    const stdDev = Math.sqrt(variance);

    const returns = [];
    for (let i = 1; i < values.length; i++) {
      returns.push(((values[i] - values[i - 1]) / values[i - 1]) * 100);
    }

    let annualizedVolPct = null;
    if (returns.length > 1) {
      const rMean = returns.reduce((a, b) => a + b, 0) / returns.length;
      const rVar = returns.reduce((acc, r) => acc + Math.pow(r - rMean, 2), 0) / (returns.length - 1);
      annualizedVolPct = Math.sqrt(rVar) * Math.sqrt(12);
    }

    const positiveMonths = returns.filter((r) => r > 0).length;
    const negativeMonths = returns.filter((r) => r < 0).length;
    const winRatePct = returns.length ? (positiveMonths / returns.length) * 100 : null;

    const current = values[n - 1];
    const prev = n > 1 ? values[n - 2] : null;
    const deltaPct = prev ? ((current - prev) / prev) * 100 : null;
    const periodReturnPct = values[0] > 0 ? ((current - values[0]) / values[0]) * 100 : null;

    const belowOrEqual = sorted.filter((v) => v <= current).length;
    const percentileRank = (belowOrEqual / n) * 100;

    return {
      count: n,
      current,
      currentDate: valid[n - 1].ym || valid[n - 1].date,
      prev,
      deltaPct,
      mean,
      median,
      min: minRow[field],
      minDate: minRow.ym || minRow.date,
      max: maxRow[field],
      maxDate: maxRow.ym || maxRow.date,
      stdDev,
      annualizedVolPct,
      periodReturnPct,
      positiveMonths,
      negativeMonths,
      winRatePct,
      percentileRank,
    };
  }

  function computeSeasonality(enrichedMonthly, field) {
    const momKey =
      field === 'usdBrl' ? 'momUsdBrl' : field === 'eurBrl' ? 'momEurBrl' : 'momEurUsd';
    const names = window.ForexI18n ? window.ForexI18n.getMonthNames() : MONTH_NAMES_SHORT;

    return names.map((label, idx) => {
      const m = idx + 1;
      const rows = enrichedMonthly.filter((r) => r.month === m && r[momKey] !== null);
      const rates = enrichedMonthly.filter((r) => r.month === m && r[field] > 0).map((r) => r[field]);
      const avgMom = rows.length
        ? rows.reduce((acc, r) => acc + r[momKey], 0) / rows.length
        : 0;
      const posCount = rows.filter((r) => r[momKey] > 0).length;
      const avgRate = rates.length ? rates.reduce((a, b) => a + b, 0) / rates.length : 0;

      return {
        month: m,
        label,
        samples: rows.length,
        avgMomPct: avgMom,
        avgRate,
        winRatePct: rows.length ? (posCount / rows.length) * 100 : 0,
      };
    });
  }

  function computeSMA(values, windowSize) {
    const w = windowSize || 12;
    return values.map((_, idx) => {
      if (idx < w - 1) return null;
      let sum = 0;
      for (let j = idx - w + 1; j <= idx; j++) {
        if (values[j] == null) return null;
        sum += values[j];
      }
      return sum / w;
    });
  }

  function computeBase100(series) {
    if (!series.length) return [];
    const bUsd = series[0].usdBrl || 1;
    const bEur = series[0].eurBrl || 1;
    const bEu = series[0].eurUsd || 1;
    return series.map((r) => ({
      label: r.ym || r.date,
      usdBrl: (r.usdBrl / bUsd) * 100,
      eurBrl: (r.eurBrl / bEur) * 100,
      eurUsd: (r.eurUsd / bEu) * 100,
    }));
  }

  window.ForexStats = {
    MONTH_NAMES_SHORT,
    enrichMonthlyWithDeltas,
    computeAnnualSummaries,
    computePairStats,
    computeSeasonality,
    computeSMA,
    computeBase100,
  };
})();
