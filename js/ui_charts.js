/**
 * Tab 4: Interactive Charts (Chart.js) & Comprehensive Statistical KPI Deck (i18n-enabled).
 */
(function () {
  let initialized = false;
  let bound = false;
  const chartInstances = {};

  function t(key, vars) {
    return window.ForexI18n ? window.ForexI18n.t(key, vars) : key;
  }

  function destroyChart(id) {
    if (chartInstances[id]) {
      chartInstances[id].destroy();
      delete chartInstances[id];
    }
  }

  function buildSkeleton() {
    const panel = document.getElementById('panel-charts');
    if (!panel) return;
    panel.innerHTML = `
      <div class="toolbar">
        <div class="toolbar-group">
          <div class="segmented" id="chartPairGroup">
            <button type="button" class="seg-btn active" data-cpair="USD/BRL">USD / BRL</button>
            <button type="button" class="seg-btn" data-cpair="EUR/BRL">EUR / BRL</button>
            <button type="button" class="seg-btn" data-cpair="EUR/USD">EUR / USD</button>
            <button type="button" class="seg-btn" data-cpair="COMPARE">${t('charts_compare')}</button>
          </div>
        </div>

        <div class="toolbar-group">
          <div class="segmented" id="chartHorizonGroup">
            <button type="button" class="seg-btn" data-chorizon="1Y">${t('charts_1y')}</button>
            <button type="button" class="seg-btn" data-chorizon="3Y">${t('charts_3y')}</button>
            <button type="button" class="seg-btn" data-chorizon="5Y">${t('charts_5y')}</button>
            <button type="button" class="seg-btn" data-chorizon="10Y">${t('charts_10y')}</button>
            <button type="button" class="seg-btn" data-chorizon="2000">${t('charts_from_2000')}</button>
            <button type="button" class="seg-btn active" data-chorizon="ALL">${t('charts_all_1999')}</button>
          </div>

          <div class="segmented" id="chartGranularityGroup">
            <button type="button" class="seg-btn active" data-cgran="monthly">${t('charts_monthly')}</button>
            <button type="button" class="seg-btn" data-cgran="daily">${t('charts_daily')}</button>
          </div>

          <button type="button" class="btn btn-secondary btn-sm" id="btnToggleSMA">SMA 12M: ON</button>
          <button type="button" class="btn btn-secondary btn-sm" id="btnToggleMean">${t('charts_mean_btn', { state: 'ON' })}</button>
        </div>
      </div>

      <div class="kpi-deck" id="chartsKpiDeck"></div>

      <div class="card percentile-card" id="chartsPercentileCard"></div>

      <div class="charts-grid">
        <div class="card card-accent chart-span-12">
          <div class="card-header">
            <h3 class="card-title" id="mainChartTitle">${t('charts_main_title')}</h3>
            <span class="form-help" id="mainChartSub" style="margin:0;"></span>
          </div>
          <div class="card-body">
            <div class="chart-box chart-box-lg"><canvas id="canvasMainTrend"></canvas></div>
          </div>
        </div>

        <div class="card chart-span-6">
          <div class="card-header">
            <h3 class="card-title">${t('charts_mom_title')}</h3>
            <span class="form-help" style="margin:0;">${t('charts_mom_sub')}</span>
          </div>
          <div class="card-body">
            <div class="chart-box"><canvas id="canvasMomBars"></canvas></div>
          </div>
        </div>

        <div class="card chart-span-6">
          <div class="card-header">
            <h3 class="card-title">${t('charts_seas_title')}</h3>
            <span class="form-help" style="margin:0;">${t('charts_seas_sub')}</span>
          </div>
          <div class="card-body">
            <div class="chart-box"><canvas id="canvasSeasonality"></canvas></div>
          </div>
        </div>

        <div class="card chart-span-12">
          <div class="card-header">
            <h3 class="card-title">${t('charts_ann_title')}</h3>
            <span class="form-help" style="margin:0;">${t('charts_ann_sub')}</span>
          </div>
          <div class="card-body">
            <div class="chart-box"><canvas id="canvasAnnualAvg"></canvas></div>
          </div>
        </div>
      </div>
    `;

    bindEventsOnce();
    initialized = true;
  }

  function bindEventsOnce() {
    if (bound) return;
    const FS = window.ForexState;
    const panel = document.getElementById('panel-charts');

    panel.addEventListener('click', (e) => {
      const pBtn = e.target.closest('[data-cpair]');
      if (pBtn) {
        FS.state.charts.pair = pBtn.dataset.cpair;
        render();
        return;
      }

      const hBtn = e.target.closest('[data-chorizon]');
      if (hBtn) {
        FS.state.charts.horizon = hBtn.dataset.chorizon;
        render();
        return;
      }

      const gBtn = e.target.closest('[data-cgran]');
      if (gBtn) {
        FS.state.charts.granularity = gBtn.dataset.cgran;
        render();
        return;
      }

      if (e.target.closest('#btnToggleSMA')) {
        FS.state.charts.showSMA = !FS.state.charts.showSMA;
        render();
        return;
      }

      if (e.target.closest('#btnToggleMean')) {
        FS.state.charts.showMean = !FS.state.charts.showMean;
        render();
      }
    });

    bound = true;
  }

  function sliceMonthlyHorizon(series, horizon) {
    if (!series.length || horizon === 'ALL') return series;
    if (horizon === '2000') return series.filter((r) => r.year >= 2000);
    const map = { '1Y': 12, '3Y': 36, '5Y': 60, '10Y': 120 };
    const n = map[horizon];
    return n ? series.slice(-n) : series;
  }

  function sliceDailyHorizon(daily, horizon) {
    if (!daily.length || horizon === 'ALL') return daily;
    if (horizon === '2000') return daily.filter((d) => d[0] >= '2000-01-01');
    const lastDate = new Date(daily[daily.length - 1][0]);
    const yearsMap = { '1Y': 1, '3Y': 3, '5Y': 5, '10Y': 10 };
    const yrs = yearsMap[horizon];
    if (!yrs) return daily;
    const cutoff = new Date(lastDate);
    cutoff.setFullYear(cutoff.getFullYear() - yrs);
    const cutoffIso = cutoff.toISOString().slice(0, 10);
    return daily.filter((d) => d[0] >= cutoffIso);
  }

  function getThemeColors() {
    const cs = getComputedStyle(document.documentElement);
    return {
      text: cs.getPropertyValue('--text-secondary').trim() || '#3B5248',
      muted: cs.getPropertyValue('--text-muted').trim() || '#5E756B',
      grid: cs.getPropertyValue('--border-hairline').trim() || '#D4DFD7',
      emerald: cs.getPropertyValue('--accent-primary').trim() || '#047857',
      amber: cs.getPropertyValue('--accent-amber').trim() || '#B45309',
      pos: cs.getPropertyValue('--positive').trim() || '#059669',
      neg: cs.getPropertyValue('--negative').trim() || '#BE123C',
    };
  }

  function fieldForPair(pair) {
    if (pair === 'EUR/BRL') return 'eurBrl';
    if (pair === 'EUR/USD') return 'eurUsd';
    return 'usdBrl';
  }

  function renderKpis(stats, pairLabel) {
    const FS = window.ForexState;
    const deck = document.getElementById('chartsKpiDeck');
    const percCard = document.getElementById('chartsPercentileCard');
    if (!stats) {
      deck.innerHTML = '';
      percCard.hidden = true;
      return;
    }

    const momCls = stats.deltaPct >= 0 ? 'delta-pos' : 'delta-neg';
    const retCls = stats.periodReturnPct >= 0 ? 'delta-pos' : 'delta-neg';

    deck.innerHTML = `
      <div class="kpi-box">
        <div class="kpi-label">${t('kpi_last', { pair: pairLabel })}</div>
        <div class="kpi-value">${FS.formatNumber(stats.current, 4)}</div>
        <div class="kpi-sub">${stats.currentDate} · <span class="${momCls}">${FS.formatPct(stats.deltaPct)}</span></div>
      </div>
      <div class="kpi-box">
        <div class="kpi-label">${t('kpi_mean_med')}</div>
        <div class="kpi-value">${FS.formatNumber(stats.mean, 4)}</div>
        <div class="kpi-sub">${t('kpi_median_pre')} ${FS.formatNumber(stats.median, 4)}</div>
      </div>
      <div class="kpi-box">
        <div class="kpi-label">${t('kpi_min')}</div>
        <div class="kpi-value">${FS.formatNumber(stats.min, 4)}</div>
        <div class="kpi-sub">${t('kpi_date_pre')} ${stats.minDate}</div>
      </div>
      <div class="kpi-box">
        <div class="kpi-label">${t('kpi_max')}</div>
        <div class="kpi-value">${FS.formatNumber(stats.max, 4)}</div>
        <div class="kpi-sub">${t('kpi_date_pre')} ${stats.maxDate}</div>
      </div>
      <div class="kpi-box">
        <div class="kpi-label">${t('kpi_vol')}</div>
        <div class="kpi-value">${stats.annualizedVolPct != null ? FS.formatNumber(stats.annualizedVolPct, 2) + '%' : '—'}</div>
        <div class="kpi-sub">${t('kpi_std_pre')} ${FS.formatNumber(stats.stdDev, 4)}</div>
      </div>
      <div class="kpi-box">
        <div class="kpi-label">${t('kpi_ret')}</div>
        <div class="kpi-value ${retCls}">${FS.formatPct(stats.periodReturnPct)}</div>
        <div class="kpi-sub">${t('kpi_pos_months')} ${stats.winRatePct != null ? FS.formatNumber(stats.winRatePct, 1) + '%' : '—'} (${stats.count} ${t('kpi_months_unit')})</div>
      </div>
    `;

    percCard.hidden = false;
    const pct = Math.max(0, Math.min(100, stats.percentileRank));
    percCard.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
        <strong style="font-size:0.86rem;">${t('perc_title', { pair: pairLabel })}</strong>
        <span class="mono" style="font-size:0.84rem;">${t('perc_desc', { p: Math.round(pct) })}</span>
      </div>
      <div class="percentile-track">
        <div class="percentile-fill" style="width:${pct.toFixed(1)}%;"></div>
        <div class="percentile-marker" style="left:${pct.toFixed(1)}%;"></div>
      </div>
      <div class="percentile-labels mono">
        <span>Min: ${FS.formatNumber(stats.min, 4)}</span>
        <span>${t('kpi_median_pre')} ${FS.formatNumber(stats.median, 4)}</span>
        <span>Max: ${FS.formatNumber(stats.max, 4)}</span>
      </div>
    `;
  }

  function renderMainChart(monthlySliced, dailySliced) {
    const FS = window.ForexState;
    const S = window.ForexStats;
    const loc = window.ForexI18n ? window.ForexI18n.getLocale() : 'it-IT';
    const { pair, granularity, showSMA, showMean } = FS.state.charts;
    const colors = getThemeColors();
    destroyChart('main');

    if (!window.Chart) return;
    const ctx = document.getElementById('canvasMainTrend').getContext('2d');

    if (pair === 'COMPARE') {
      document.getElementById('mainChartTitle').textContent = t('chart_comp_title');
      document.getElementById('mainChartSub').textContent = `${monthlySliced.length} ${t('kpi_months_unit')}`;
      const base100 = S.computeBase100(monthlySliced);
      chartInstances.main = new window.Chart(ctx, {
        type: 'line',
        data: {
          labels: base100.map((d) => d.label),
          datasets: [
            { label: 'USD/BRL (Base 100)', data: base100.map((d) => d.usdBrl), borderColor: colors.emerald, borderWidth: 2.2, pointRadius: 0, tension: 0.15 },
            { label: 'EUR/BRL (Base 100)', data: base100.map((d) => d.eurBrl), borderColor: colors.amber, borderWidth: 2.2, pointRadius: 0, tension: 0.15 },
            { label: 'EUR/USD (Base 100)', data: base100.map((d) => d.eurUsd), borderColor: '#0284C7', borderWidth: 2.0, pointRadius: 0, tension: 0.15 },
          ],
        },
        options: baseChartOptions(colors, false),
      });
      return;
    }

    const field = fieldForPair(pair);
    const isDaily = granularity === 'daily';
    let labels = [];
    let values = [];

    if (isDaily) {
      const mapped = dailySliced
        .map((d) => {
          const u = d[1];
          const e = d[2];
          let v = null;
          if (field === 'usdBrl') v = u;
          else if (field === 'eurBrl') v = e;
          else if (u && e) v = e / u;
          return v ? [d[0], v] : null;
        })
        .filter(Boolean);
      labels = mapped.map((x) => x[0]);
      values = mapped.map((x) => x[1]);
      document.getElementById('mainChartTitle').textContent = t('chart_daily_title', { pair });
      document.getElementById('mainChartSub').textContent = t('chart_daily_sub', { n: mapped.length.toLocaleString(loc) });
    } else {
      labels = monthlySliced.map((r) => r.ym);
      values = monthlySliced.map((r) => r[field]);
      document.getElementById('mainChartTitle').textContent = t('chart_monthly_title', { pair });
      document.getElementById('mainChartSub').textContent = t('chart_monthly_sub', { n: monthlySliced.length });
    }

    const datasets = [
      {
        label: pair,
        data: values,
        borderColor: colors.emerald,
        backgroundColor: 'rgba(4, 120, 87, 0.10)',
        fill: true,
        borderWidth: isDaily ? 1.5 : 2.2,
        pointRadius: 0,
        pointHoverRadius: 4,
        tension: 0.1,
      },
    ];

    if (showSMA && !isDaily && values.length >= 12) {
      datasets.push({
        label: t('chart_sma_label'),
        data: S.computeSMA(values, 12),
        borderColor: colors.amber,
        borderWidth: 1.8,
        borderDash: [5, 4],
        pointRadius: 0,
        tension: 0.2,
      });
    }

    if (showMean && values.length > 0) {
      const avg = values.reduce((a, b) => a + b, 0) / values.length;
      datasets.push({
        label: t('chart_mean_label', { val: FS.formatNumber(avg, 4) }),
        data: values.map(() => avg),
        borderColor: colors.muted,
        borderWidth: 1.3,
        borderDash: [2, 3],
        pointRadius: 0,
      });
    }

    chartInstances.main = new window.Chart(ctx, {
      type: 'line',
      data: { labels, datasets },
      options: baseChartOptions(colors, false),
    });
  }

  function renderSecondaryCharts(monthlySliced) {
    const FS = window.ForexState;
    const S = window.ForexStats;
    if (!window.Chart) return;
    const colors = getThemeColors();
    const pair = FS.state.charts.pair === 'COMPARE' ? 'USD/BRL' : FS.state.charts.pair;
    const field = fieldForPair(pair);
    const enriched = S.enrichMonthlyWithDeltas(monthlySliced);
    const momKey = field === 'usdBrl' ? 'momUsdBrl' : field === 'eurBrl' ? 'momEurBrl' : 'momEurUsd';

    destroyChart('mom');
    const momRows = enriched.filter((r) => r[momKey] !== null);
    chartInstances.mom = new window.Chart(document.getElementById('canvasMomBars').getContext('2d'), {
      type: 'bar',
      data: {
        labels: momRows.map((r) => r.ym),
        datasets: [{
          label: `MoM % ${pair}`,
          data: momRows.map((r) => Number(r[momKey].toFixed(2))),
          backgroundColor: momRows.map((r) => (r[momKey] >= 0 ? colors.pos : colors.neg)),
          borderRadius: 1,
        }],
      },
      options: baseChartOptions(colors, true),
    });

    destroyChart('seasonality');
    const seas = S.computeSeasonality(enriched, field);
    chartInstances.seasonality = new window.Chart(document.getElementById('canvasSeasonality').getContext('2d'), {
      type: 'bar',
      data: {
        labels: seas.map((s) => s.label),
        datasets: [{
          label: `MoM % ${pair}`,
          data: seas.map((s) => Number(s.avgMomPct.toFixed(2))),
          backgroundColor: seas.map((s) => (s.avgMomPct >= 0 ? colors.emerald : colors.neg)),
          borderRadius: 2,
        }],
      },
      options: Object.assign(baseChartOptions(colors, true), {
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              afterLabel: (ctx) => {
                const item = seas[ctx.dataIndex];
                return t('chart_pos_months', { p: item.winRatePct.toFixed(0), n: item.samples });
              },
            },
          },
        },
      }),
    });

    destroyChart('annual');
    const { years } = S.computeAnnualSummaries(monthlySliced);
    chartInstances.annual = new window.Chart(document.getElementById('canvasAnnualAvg').getContext('2d'), {
      type: 'bar',
      data: {
        labels: years.map((y) => String(y.year)),
        datasets: [{
          label: t('chart_ann_avg_label', { pair }),
          data: years.map((y) => Number(y[field].avg.toFixed(4))),
          backgroundColor: colors.emerald,
          borderRadius: 2,
        }],
      },
      options: Object.assign(baseChartOptions(colors, false), {
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              afterLabel: (ctx) => {
                const y = years[ctx.dataIndex][field];
                return `Min: ${FS.formatNumber(y.min, 4)} · Max: ${FS.formatNumber(y.max, 4)}`;
              },
            },
          },
        },
      }),
    });
  }

  function baseChartOptions(colors, isPct) {
    return {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: {
          labels: { color: colors.text, boxWidth: 12, font: { family: 'IBM Plex Sans', size: 12 } },
        },
      },
      scales: {
        x: {
          ticks: { color: colors.muted, maxTicksLimit: 12, font: { family: 'JetBrains Mono', size: 11 } },
          grid: { color: colors.grid, drawBorder: false },
        },
        y: {
          ticks: {
            color: colors.muted,
            font: { family: 'JetBrains Mono', size: 11 },
            callback: (val) => (isPct ? `${val}%` : val),
          },
          grid: { color: colors.grid, drawBorder: false },
        },
      },
    };
  }

  function render(forceRebuild) {
    if (!initialized || forceRebuild) buildSkeleton();
    const FS = window.ForexState;
    const S = window.ForexStats;
    const { pair, horizon, granularity, showSMA, showMean } = FS.state.charts;

    document.querySelectorAll('#chartPairGroup .seg-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.cpair === pair);
    });
    document.querySelectorAll('#chartHorizonGroup .seg-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.chorizon === horizon);
    });
    document.querySelectorAll('#chartGranularityGroup .seg-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.cgran === granularity);
    });
    document.getElementById('btnToggleSMA').textContent = `SMA 12M: ${showSMA ? 'ON' : 'OFF'}`;
    document.getElementById('btnToggleMean').textContent = t('charts_mean_btn', { state: showMean ? 'ON' : 'OFF' });

    const monthlyAll = FS.getMergedMonthlySeries();
    const dailyAll = FS.getMergedDailySeries();
    const monthlySliced = sliceMonthlyHorizon(monthlyAll, horizon);
    const dailySliced = sliceDailyHorizon(dailyAll, horizon);

    const kpiPair = pair === 'COMPARE' ? 'USD/BRL' : pair;
    const stats = S.computePairStats(monthlySliced, fieldForPair(kpiPair));
    renderKpis(stats, kpiPair);

    renderMainChart(monthlySliced, dailySliced);
    renderSecondaryCharts(monthlySliced);
  }

  window.ForexChartsUI = { render };
})();
