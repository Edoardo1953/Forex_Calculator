/**
 * Tab 3: Monthly History Ledger, Annual Summaries, Heatmap & XLSX/CSV Export (i18n + Admin/User roles).
 */
(function () {
  let initialized = false;
  let bound = false;

  function t(key, vars) {
    return window.ForexI18n ? window.ForexI18n.t(key, vars) : key;
  }

  function sourceBadge(src) {
    if (src === 'manual') return `<span class="badge badge-manual">${t('src_manual')}</span>`;
    if (src === 'live') return `<span class="badge badge-live">${t('src_live')}</span>`;
    if (src === 'ecb') return `<span class="badge badge-ecb">${t('src_ecb')}</span>`;
    return `<span class="badge badge-excel">${t('src_excel')}</span>`;
  }

  function formatPctCell(val) {
    if (val === null || val === undefined || Number.isNaN(val)) {
      return '<td class="num mono" style="color:var(--text-muted);">—</td>';
    }
    const cls = val > 0 ? 'delta-pos' : val < 0 ? 'delta-neg' : '';
    return `<td class="num mono ${cls}">${window.ForexState.formatPct(val)}</td>`;
  }

  function buildSkeleton() {
    const panel = document.getElementById('panel-history');
    if (!panel) return;
    panel.innerHTML = `
      <div class="toolbar">
        <div class="toolbar-group">
          <div class="segmented" id="historyViewSwitch">
            <button type="button" class="seg-btn active" data-hview="monthly">${t('hist_view_monthly')}</button>
            <button type="button" class="seg-btn" data-hview="annual">${t('hist_view_annual')}</button>
            <button type="button" class="seg-btn" data-hview="heatmap">${t('hist_view_heatmap')}</button>
          </div>
        </div>

        <div class="toolbar-group">
          <select id="historyPeriodSelect" class="form-control" style="width:170px;" aria-label="Period">
            <option value="ALL">${t('hist_per_all')}</option>
            <option value="2000">${t('hist_per_2000')}</option>
            <option value="10Y">${t('hist_per_10y')}</option>
            <option value="5Y">${t('hist_per_5y')}</option>
            <option value="3Y">${t('hist_per_3y')}</option>
            <option value="12M">${t('hist_per_12m')}</option>
          </select>
          <select id="historyHeatmapMetric" class="form-control" style="width:175px;" hidden aria-label="Metric">
            <option value="usdBrl">${t('hist_hm_usdbrl')}</option>
            <option value="eurBrl">${t('hist_hm_eurbrl')}</option>
            <option value="eurUsd">${t('hist_hm_eurusd')}</option>
            <option value="momUsdBrl">${t('hist_hm_mom_usd')}</option>
            <option value="momEurBrl">${t('hist_hm_mom_eur')}</option>
            <option value="momEurUsd">${t('hist_hm_mom_eu')}</option>
          </select>
          <button type="button" class="btn btn-secondary" id="btnToggleHistorySort">
            <i data-lucide="arrow-up-down"></i>
            <span id="historySortLabel">${t('hist_sort_desc')}</span>
          </button>
          <button type="button" class="btn btn-primary" id="btnAddMonthModal">
            <i data-lucide="plus"></i>
            <span>${t('hist_btn_add')}</span>
          </button>
          <button type="button" class="btn btn-secondary" id="btnExportXlsx">
            <i data-lucide="file-spreadsheet"></i>
            <span>Excel (.xlsx)</span>
          </button>
          <button type="button" class="btn btn-secondary" id="btnExportCsv">
            <i data-lucide="download"></i>
            <span>CSV</span>
          </button>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h3 class="card-title" id="historyCardTitle">${t('hist_title_monthly')}</h3>
          <span class="form-help" id="historyRowCount" style="margin:0;"></span>
        </div>
        <div class="table-wrap" style="border:none; max-height:620px;" id="historyTableContainer"></div>
      </div>
    `;

    bindEventsOnce();
    initialized = true;
  }

  function bindEventsOnce() {
    if (bound) return;
    const FS = window.ForexState;
    const panel = document.getElementById('panel-history');

    panel.addEventListener('click', (e) => {
      const viewBtn = e.target.closest('[data-hview]');
      if (viewBtn) {
        FS.state.history.view = viewBtn.dataset.hview;
        render();
        return;
      }

      const editBtn = e.target.closest('[data-edit-ym]');
      if (editBtn) {
        if (!FS.isAdmin()) return;
        window.ForexApp && window.ForexApp.openMonthModal(editBtn.dataset.editYm);
        return;
      }

      if (e.target.closest('#btnToggleHistorySort')) {
        FS.state.history.sortDesc = !FS.state.history.sortDesc;
        render();
        return;
      }

      if (e.target.closest('#btnAddMonthModal')) {
        if (!FS.isAdmin()) return;
        window.ForexApp && window.ForexApp.openMonthModal(null);
        return;
      }

      if (e.target.closest('#btnExportCsv')) {
        exportCsv();
        return;
      }

      if (e.target.closest('#btnExportXlsx')) {
        exportXlsx();
      }
    });

    panel.addEventListener('change', (e) => {
      if (e.target.id === 'historyPeriodSelect') {
        FS.state.history.period = e.target.value;
        render();
      } else if (e.target.id === 'historyHeatmapMetric') {
        FS.state.history.heatmapMetric = e.target.value;
        render();
      }
    });

    bound = true;
  }

  function filterByPeriod(enriched) {
    const period = window.ForexState.state.history.period;
    if (!enriched.length || period === 'ALL') return enriched;
    if (period === '2000') return enriched.filter((r) => r.year >= 2000);
    if (period === '12M') return enriched.slice(-12);
    const yearsMap = { '10Y': 10, '5Y': 5, '3Y': 3 };
    const span = yearsMap[period];
    if (span) {
      const maxYear = enriched[enriched.length - 1].year;
      return enriched.filter((r) => r.year >= maxYear - span + 1);
    }
    return enriched;
  }

  function renderMonthlyTable(rows) {
    const FS = window.ForexState;
    const admin = FS.isAdmin();
    const ordered = FS.state.history.sortDesc ? rows.slice().reverse() : rows;
    document.getElementById('historyCardTitle').textContent = t('hist_title_monthly');
    document.getElementById('historyRowCount').textContent = t('hist_count_months', { n: ordered.length });

    const bodyHtml = ordered
      .map((r) => {
        const mmYyyy = `${String(r.month).padStart(2, '0')}-${r.year}`;
        const actionCell = admin
          ? `<td class="num"><button type="button" class="btn btn-secondary btn-sm" data-edit-ym="${r.ym}">${t('hist_btn_edit')}</button></td>`
          : '';
        return `
        <tr>
          <td class="sticky-col mono"><strong>${mmYyyy}</strong></td>
          <td class="mono">${r.date}</td>
          <td class="num mono"><strong>${FS.formatNumber(r.usdBrl, 4)}</strong></td>
          ${formatPctCell(r.momUsdBrl)}
          <td class="num mono"><strong>${FS.formatNumber(r.eurBrl, 4)}</strong></td>
          ${formatPctCell(r.momEurBrl)}
          <td class="num mono"><strong>${FS.formatNumber(r.eurUsd, 4)}</strong></td>
          ${formatPctCell(r.momEurUsd)}
          <td>${sourceBadge(r.source)}</td>
          ${actionCell}
        </tr>
      `;
      })
      .join('');

    const actionHeader = admin ? `<th class="num">${t('hist_col_actions')}</th>` : '';
    document.getElementById('historyTableContainer').innerHTML = `
      <table class="data-table">
        <thead>
          <tr>
            <th class="sticky-col">${t('hist_col_month')}</th>
            <th>${t('hist_col_date')}</th>
            <th class="num">USD/BRL</th>
            <th class="num">% MoM</th>
            <th class="num">EUR/BRL</th>
            <th class="num">% MoM</th>
            <th class="num">EUR/USD</th>
            <th class="num">% MoM</th>
            <th>${t('hist_col_source')}</th>
            ${actionHeader}
          </tr>
        </thead>
        <tbody>${bodyHtml}</tbody>
      </table>
    `;
  }

  function renderAnnualTable(rows) {
    const FS = window.ForexState;
    const { years, totalAverage } = window.ForexStats.computeAnnualSummaries(rows);
    const ordered = FS.state.history.sortDesc ? years.slice().reverse() : years;
    document.getElementById('historyCardTitle').textContent = t('hist_title_annual');
    document.getElementById('historyRowCount').textContent = t('hist_count_years', { n: ordered.length });

    const bodyHtml = ordered
      .map((y) => `
        <tr>
          <td class="sticky-col mono"><strong>${y.year}</strong></td>
          <td class="num mono">${y.monthsCount}</td>
          <td class="num mono"><strong>${FS.formatNumber(y.usdBrl.avg, 4)}</strong></td>
          <td class="num mono">${FS.formatNumber(y.usdBrl.min, 4)} / ${FS.formatNumber(y.usdBrl.max, 4)}</td>
          ${formatPctCell(y.usdBrl.yoyPct)}
          <td class="num mono"><strong>${FS.formatNumber(y.eurBrl.avg, 4)}</strong></td>
          <td class="num mono">${FS.formatNumber(y.eurBrl.min, 4)} / ${FS.formatNumber(y.eurBrl.max, 4)}</td>
          ${formatPctCell(y.eurBrl.yoyPct)}
          <td class="num mono"><strong>${FS.formatNumber(y.eurUsd.avg, 4)}</strong></td>
          ${formatPctCell(y.eurUsd.yoyPct)}
        </tr>
      `)
      .join('');

    const totalRow = `
      <tr class="row-summary">
        <td class="sticky-col mono">${t('hist_total_row')}</td>
        <td class="num mono">${totalAverage.monthsCount}</td>
        <td class="num mono">${FS.formatNumber(totalAverage.usdBrl.avg, 4)}</td>
        <td class="num mono">${FS.formatNumber(totalAverage.usdBrl.min, 4)} / ${FS.formatNumber(totalAverage.usdBrl.max, 4)}</td>
        <td class="num mono">—</td>
        <td class="num mono">${FS.formatNumber(totalAverage.eurBrl.avg, 4)}</td>
        <td class="num mono">${FS.formatNumber(totalAverage.eurBrl.min, 4)} / ${FS.formatNumber(totalAverage.eurBrl.max, 4)}</td>
        <td class="num mono">—</td>
        <td class="num mono">${FS.formatNumber(totalAverage.eurUsd.avg, 4)}</td>
        <td class="num mono">—</td>
      </tr>
    `;

    document.getElementById('historyTableContainer').innerHTML = `
      <table class="data-table">
        <thead>
          <tr>
            <th class="sticky-col">${t('hist_col_year')}</th>
            <th class="num">${t('hist_col_months')}</th>
            <th class="num">${t('hist_col_avg')} USD/BRL</th>
            <th class="num">Min / Max USD</th>
            <th class="num">${t('hist_col_yoy')}</th>
            <th class="num">${t('hist_col_avg')} EUR/BRL</th>
            <th class="num">Min / Max EUR</th>
            <th class="num">${t('hist_col_yoy')}</th>
            <th class="num">${t('hist_col_avg')} EUR/USD</th>
            <th class="num">${t('hist_col_yoy')}</th>
          </tr>
        </thead>
        <tbody>${totalRow}${bodyHtml}</tbody>
      </table>
    `;
  }

  function heatColor(val, minVal, maxVal, isMom) {
    if (val === null || val === undefined || Number.isNaN(val)) return '';
    if (isMom) {
      const intensity = Math.min(0.45, Math.abs(val) / 14);
      if (val > 0) return `background: rgba(5, 150, 105, ${0.08 + intensity});`;
      if (val < 0) return `background: rgba(190, 18, 60, ${0.08 + intensity});`;
      return '';
    }
    const span = maxVal - minVal || 1;
    const ratio = (val - minVal) / span;
    if (ratio >= 0.5) {
      const alpha = 0.08 + (ratio - 0.5) * 0.65;
      return `background: rgba(180, 83, 9, ${alpha.toFixed(2)});`;
    }
    const alpha = 0.08 + (0.5 - ratio) * 0.65;
    return `background: rgba(4, 120, 87, ${alpha.toFixed(2)});`;
  }

  function renderHeatmap(rows) {
    const FS = window.ForexState;
    const metric = FS.state.history.heatmapMetric;
    const isMom = metric.startsWith('mom');
    const vals = rows.map((r) => r[metric]).filter((v) => typeof v === 'number' && !Number.isNaN(v));
    const minVal = vals.length ? Math.min(...vals) : 0;
    const maxVal = vals.length ? Math.max(...vals) : 1;

    const byYear = {};
    rows.forEach((r) => {
      if (!byYear[r.year]) byYear[r.year] = {};
      byYear[r.year][r.month] = r[metric];
    });

    const years = Object.keys(byYear)
      .map(Number)
      .sort((a, b) => (FS.state.history.sortDesc ? b - a : a - b));

    document.getElementById('historyCardTitle').textContent = t('hist_title_heatmap');
    document.getElementById('historyRowCount').textContent = t('hist_count_hm', { n: years.length });

    const monthNames = window.ForexI18n ? window.ForexI18n.getMonthNames() : window.ForexStats.MONTH_NAMES_SHORT;
    const monthHeaders = monthNames.map((m) => `<th class="num">${m}</th>`).join('');
    const bodyHtml = years
      .map((y) => {
        let sum = 0;
        let cnt = 0;
        const cells = Array.from({ length: 12 }, (_, idx) => {
          const val = byYear[y][idx + 1];
          if (typeof val === 'number' && !Number.isNaN(val)) {
            sum += val;
            cnt++;
            const txt = isMom ? FS.formatPct(val) : FS.formatNumber(val, 3);
            return `<td class="heat-cell" style="${heatColor(val, minVal, maxVal, isMom)}">${txt}</td>`;
          }
          return `<td class="heat-cell" style="color:var(--text-muted);">—</td>`;
        }).join('');
        const avg = cnt ? (isMom ? FS.formatPct(sum / cnt) : FS.formatNumber(sum / cnt, 3)) : '—';
        return `<tr><td class="sticky-col mono"><strong>${y}</strong></td>${cells}<td class="num mono"><strong>${avg}</strong></td></tr>`;
      })
      .join('');

    document.getElementById('historyTableContainer').innerHTML = `
      <table class="data-table heatmap-table">
        <thead>
          <tr><th class="sticky-col">${t('hist_col_year')}</th>${monthHeaders}<th class="num">${t('hist_col_avg')}</th></tr>
        </thead>
        <tbody>${bodyHtml}</tbody>
      </table>
    `;
  }

  function exportCsv() {
    const FS = window.ForexState;
    const enriched = filterByPeriod(window.ForexStats.enrichMonthlyWithDeltas(FS.getMergedMonthlySeries()));
    const header = ['Mese', 'Data', 'USD_BRL', 'MoM_USD_BRL_Pct', 'EUR_BRL', 'MoM_EUR_BRL_Pct', 'EUR_USD', 'MoM_EUR_USD_Pct', 'Fonte'];
    const lines = [header.join(';')];
    enriched.forEach((r) => {
      lines.push([
        `${String(r.month).padStart(2, '0')}-${r.year}`,
        r.date,
        r.usdBrl,
        r.momUsdBrl != null ? r.momUsdBrl.toFixed(4) : '',
        r.eurBrl,
        r.momEurBrl != null ? r.momEurBrl.toFixed(4) : '',
        r.eurUsd,
        r.momEurUsd != null ? r.momEurUsd.toFixed(4) : '',
        r.source,
      ].join(';'));
    });

    const blob = new Blob(['\ufeff' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Forex_Calculator_Storico_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    window.ForexApp && window.ForexApp.toast(t('export_csv_ok'));
  }

  function exportXlsx() {
    if (!window.XLSX) {
      exportCsv();
      return;
    }
    const FS = window.ForexState;
    const enriched = window.ForexStats.enrichMonthlyWithDeltas(FS.getMergedMonthlySeries());
    const { years, totalAverage } = window.ForexStats.computeAnnualSummaries(enriched);

    const wb = window.XLSX.utils.book_new();
    const tassoRows = FS.currencies.filter((c) => c.code !== 'EUR').map((c) => {
      const rate = FS.getCrossRate('EUR', c.code);
      return {
        Codice: c.code,
        Valuta_IT: c.nameIt,
        Valuta_EN: c.nameEn,
        '1_EUR': Number(rate.toFixed(6)),
        'Inv_1_EUR': rate > 0 ? Number((1 / rate).toFixed(6)) : 0,
      };
    });
    window.XLSX.utils.book_append_sheet(wb, window.XLSX.utils.json_to_sheet(tassoRows), 'Tasso');

    const monthlyRows = enriched.map((r) => ({
      Mese: `${String(r.month).padStart(2, '0')}-${r.year}`,
      Data: r.date,
      USD_BRL: r.usdBrl,
      MoM_USD_BRL_Pct: r.momUsdBrl != null ? Number(r.momUsdBrl.toFixed(4)) : null,
      EUR_BRL: r.eurBrl,
      MoM_EUR_BRL_Pct: r.momEurBrl != null ? Number(r.momEurBrl.toFixed(4)) : null,
      EUR_USD: r.eurUsd,
      MoM_EUR_USD_Pct: r.momEurUsd != null ? Number(r.momEurUsd.toFixed(4)) : null,
      Fonte: r.source,
    }));
    window.XLSX.utils.book_append_sheet(wb, window.XLSX.utils.json_to_sheet(monthlyRows), 'Cambi Mensili');

    const annualRows = years.map((y) => ({
      Anno: y.year,
      Mesi: y.monthsCount,
      Media_USD_BRL: Number(y.usdBrl.avg.toFixed(4)),
      Min_USD_BRL: Number(y.usdBrl.min.toFixed(4)),
      Max_USD_BRL: Number(y.usdBrl.max.toFixed(4)),
      Media_EUR_BRL: Number(y.eurBrl.avg.toFixed(4)),
      Min_EUR_BRL: Number(y.eurBrl.min.toFixed(4)),
      Max_EUR_BRL: Number(y.eurBrl.max.toFixed(4)),
      Media_EUR_USD: Number(y.eurUsd.avg.toFixed(4)),
    }));
    annualRows.push({
      Anno: 'MEDIA TOTALE',
      Mesi: totalAverage.monthsCount,
      Media_USD_BRL: Number(totalAverage.usdBrl.avg.toFixed(4)),
      Min_USD_BRL: Number(totalAverage.usdBrl.min.toFixed(4)),
      Max_USD_BRL: Number(totalAverage.usdBrl.max.toFixed(4)),
      Media_EUR_BRL: Number(totalAverage.eurBrl.avg.toFixed(4)),
      Min_EUR_BRL: Number(totalAverage.eurBrl.min.toFixed(4)),
      Max_EUR_BRL: Number(totalAverage.eurBrl.max.toFixed(4)),
      Media_EUR_USD: Number(totalAverage.eurUsd.avg.toFixed(4)),
    });
    window.XLSX.utils.book_append_sheet(wb, window.XLSX.utils.json_to_sheet(annualRows), 'Medie Annue');

    window.XLSX.writeFile(wb, `Forex_Calculator_Report_${new Date().toISOString().slice(0, 10)}.xlsx`);
    window.ForexApp && window.ForexApp.toast(t('export_xlsx_ok'));
  }

  function render(forceRebuild) {
    if (!initialized || forceRebuild) buildSkeleton();
    const FS = window.ForexState;
    const view = FS.state.history.view;

    document.querySelectorAll('#historyViewSwitch .seg-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.hview === view);
    });

    document.getElementById('historyPeriodSelect').value = FS.state.history.period;
    const hmSelect = document.getElementById('historyHeatmapMetric');
    hmSelect.hidden = view !== 'heatmap';
    hmSelect.value = FS.state.history.heatmapMetric;

    document.getElementById('historySortLabel').textContent = FS.state.history.sortDesc
      ? t('hist_sort_desc')
      : t('hist_sort_asc');

    const addBtn = document.getElementById('btnAddMonthModal');
    if (addBtn) addBtn.hidden = !FS.isAdmin();

    const enriched = window.ForexStats.enrichMonthlyWithDeltas(FS.getMergedMonthlySeries());
    const filtered = filterByPeriod(enriched);

    if (view === 'annual') renderAnnualTable(filtered);
    else if (view === 'heatmap') renderHeatmap(filtered);
    else renderMonthlyTable(filtered);

    if (window.lucide) window.lucide.createIcons();
  }

  window.ForexHistoryUI = { render };
})();
