/**
 * Tab 1: Bidirectional Currency Calculator (i18n-enabled).
 */
(function () {
  const QUICK_AMOUNTS = [100, 500, 1000, 5000, 10000];
  const TABLE_AMOUNTS = [1, 10, 50, 100, 250, 500, 1000, 5000, 10000];
  const PRESETS = [
    { base: 'EUR', target: 'BRL', label: 'EUR ↔ BRL' },
    { base: 'EUR', target: 'USD', label: 'EUR ↔ USD' },
    { base: 'USD', target: 'BRL', label: 'USD ↔ BRL' },
    { base: 'EUR', target: 'GBP', label: 'EUR ↔ GBP' },
    { base: 'EUR', target: 'CHF', label: 'EUR ↔ CHF' },
  ];

  let initialized = false;
  let bound = false;

  function t(key, vars) {
    return window.ForexI18n ? window.ForexI18n.t(key, vars) : key;
  }

  function localizedCurrencyName(c) {
    const lang = window.ForexI18n ? window.ForexI18n.getLang() : 'it';
    return lang === 'it' ? c.nameIt : c.nameEn;
  }

  function currencyOptionsHtml(selectedCode, filterText) {
    const FS = window.ForexState;
    const q = (filterText || '').trim().toLowerCase();
    const list = FS.currencies.filter((c) => {
      if (!q) return true;
      return (
        c.code.toLowerCase().includes(q) ||
        c.nameIt.toLowerCase().includes(q) ||
        c.nameEn.toLowerCase().includes(q)
      );
    });
    const finalList = list.length ? list : FS.currencies;
    return finalList
      .map(
        (c) =>
          `<option value="${c.code}" ${c.code === selectedCode ? 'selected' : ''}>${c.code} — ${FS.escapeHtml(localizedCurrencyName(c))} (${FS.escapeHtml(c.nameIt === localizedCurrencyName(c) ? c.nameEn : c.nameIt)})</option>`
      )
      .join('');
  }

  function getHistoricalContext(base, target) {
    const FS = window.ForexState;
    const key = `${base}/${target}`;
    const invKey = `${target}/${base}`;
    let field = null;
    let invert = false;

    if (key === 'USD/BRL') field = 'usdBrl';
    else if (invKey === 'USD/BRL') { field = 'usdBrl'; invert = true; }
    else if (key === 'EUR/BRL') field = 'eurBrl';
    else if (invKey === 'EUR/BRL') { field = 'eurBrl'; invert = true; }
    else if (key === 'EUR/USD') field = 'eurUsd';
    else if (invKey === 'EUR/USD') { field = 'eurUsd'; invert = true; }

    if (!field) return null;

    const monthly = FS.getMergedMonthlySeries().filter((r) => r.year >= 2000);
    if (!monthly.length) return null;

    const vals = monthly.map((r) => (invert ? 1 / r[field] : r[field]));
    const last12 = vals.slice(-12);
    const avg12 = last12.reduce((a, b) => a + b, 0) / last12.length;
    const avgAll = vals.reduce((a, b) => a + b, 0) / vals.length;
    const minAll = Math.min(...vals);
    const maxAll = Math.max(...vals);
    const live = FS.getCrossRate(base, target);
    const vsAvg12Pct = avg12 > 0 ? ((live - avg12) / avg12) * 100 : 0;

    return { avg12, avgAll, minAll, maxAll, vsAvg12Pct, label: `${base}/${target}` };
  }

  function buildSkeleton() {
    const panel = document.getElementById('panel-calculator');
    if (!panel) return;
    const loc = window.ForexI18n ? window.ForexI18n.getLocale() : 'it-IT';

    panel.innerHTML = `
      <div class="calc-topbar">
        <div class="preset-row" id="calcPresets"></div>
        <div class="toolbar-group">
          <input type="search" id="calcQuickSearch" class="form-control" style="width:230px;" placeholder="${t('calc_filter_ph')}" aria-label="${t('calc_filter_ph')}">
        </div>
      </div>

      <div class="pair-selector-bar">
        <div class="currency-select-wrap">
          <span id="calcBaseFlag" class="fi fi-eu"></span>
          <select id="calcBaseSelect" aria-label="Base"></select>
        </div>
        <button type="button" class="btn btn-secondary" id="calcSwapBtn" title="${t('calc_swap')}">
          <i data-lucide="arrow-left-right"></i>
          <span>${t('calc_swap')}</span>
        </button>
        <div class="currency-select-wrap">
          <span id="calcTargetFlag" class="fi fi-br"></span>
          <select id="calcTargetSelect" aria-label="Target"></select>
        </div>
      </div>

      <div class="calc-dual-grid">
        <div class="card card-accent">
          <div class="card-body">
            <div class="calc-card-head">
              <div class="calc-direction-badge" id="calcFwdTitle"></div>
              <span class="calc-unit-rate mono" id="calcFwdUnit"></span>
            </div>
            <input type="text" inputmode="decimal" id="calcFwdInput" class="calc-amount-input" aria-label="Amount">
            <div class="chip-row" data-chip-target="forward">
              ${QUICK_AMOUNTS.map((a) => `<button type="button" class="chip-btn" data-amt="${a}">${a.toLocaleString(loc)}</button>`).join('')}
            </div>
            <div class="calc-result-box">
              <div>
                <div class="calc-result-label" id="calcFwdOutLabel"></div>
                <div class="calc-result-value" id="calcFwdResult">—</div>
              </div>
              <button type="button" class="btn btn-secondary btn-sm" id="calcCopyFwd" title="${t('calc_copy')}">
                <i data-lucide="copy"></i>
                <span>${t('calc_copy')}</span>
              </button>
            </div>
          </div>
        </div>

        <div class="card card-accent">
          <div class="card-body">
            <div class="calc-card-head">
              <div class="calc-direction-badge" id="calcRevTitle"></div>
              <span class="calc-unit-rate mono" id="calcRevUnit"></span>
            </div>
            <input type="text" inputmode="decimal" id="calcRevInput" class="calc-amount-input" aria-label="Reverse amount">
            <div class="chip-row" data-chip-target="reverse">
              ${QUICK_AMOUNTS.map((a) => `<button type="button" class="chip-btn" data-amt="${a}">${a.toLocaleString(loc)}</button>`).join('')}
            </div>
            <div class="calc-result-box">
              <div>
                <div class="calc-result-label" id="calcRevOutLabel"></div>
                <div class="calc-result-value" id="calcRevResult">—</div>
              </div>
              <button type="button" class="btn btn-secondary btn-sm" id="calcCopyRev" title="${t('calc_copy')}">
                <i data-lucide="copy"></i>
                <span>${t('calc_copy')}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      <div class="card context-strip" id="calcContextStrip" hidden></div>

      <div class="card">
        <div class="card-header">
          <h3 class="card-title"><i data-lucide="table"></i> ${t('calc_table_title')}</h3>
          <span class="form-help" style="margin:0;">${t('calc_table_sub')}</span>
        </div>
        <div class="table-wrap" style="border:none;">
          <table class="data-table">
            <thead>
              <tr>
                <th class="num" id="tblColBase">Base</th>
                <th class="num" id="tblColTarget">Target</th>
                <th class="num" id="tblColRevTarget">Target</th>
                <th class="num" id="tblColRevBase">Base</th>
              </tr>
            </thead>
            <tbody id="calcQuickTableBody"></tbody>
          </table>
        </div>
      </div>
    `;

    bindEventsOnce();
    initialized = true;
  }

  function bindEventsOnce() {
    if (bound) return;
    const FS = window.ForexState;
    const panel = document.getElementById('panel-calculator');

    panel.addEventListener('change', (e) => {
      if (e.target.id === 'calcBaseSelect') {
        FS.updateCalcPrefs({ base: e.target.value });
        render();
      } else if (e.target.id === 'calcTargetSelect') {
        FS.updateCalcPrefs({ target: e.target.value });
        render();
      }
    });

    panel.addEventListener('input', (e) => {
      if (e.target.id === 'calcQuickSearch') {
        const q = e.target.value;
        const { base, target } = FS.state.calc;
        document.getElementById('calcBaseSelect').innerHTML = currencyOptionsHtml(base, q);
        document.getElementById('calcTargetSelect').innerHTML = currencyOptionsHtml(target, q);
      } else if (e.target.id === 'calcFwdInput') {
        const val = FS.parseLocaleNumber(e.target.value);
        FS.updateCalcPrefs({ amountForward: Number.isNaN(val) ? 0 : val });
        updateResultsOnly();
      } else if (e.target.id === 'calcRevInput') {
        const val = FS.parseLocaleNumber(e.target.value);
        FS.updateCalcPrefs({ amountReverse: Number.isNaN(val) ? 0 : val });
        updateResultsOnly();
      }
    });

    panel.addEventListener('click', (e) => {
      if (e.target.closest('#calcSwapBtn')) {
        const { base, target } = FS.state.calc;
        FS.updateCalcPrefs({ base: target, target: base });
        render();
        return;
      }

      if (e.target.closest('#calcCopyFwd')) {
        copyText(document.getElementById('calcFwdResult').textContent);
        return;
      }
      if (e.target.closest('#calcCopyRev')) {
        copyText(document.getElementById('calcRevResult').textContent);
        return;
      }

      const presetBtn = e.target.closest('.preset-btn');
      if (presetBtn) {
        FS.updateCalcPrefs({ base: presetBtn.dataset.base, target: presetBtn.dataset.target });
        render();
        return;
      }

      const chipBtn = e.target.closest('.chip-btn');
      if (chipBtn) {
        const amt = Number(chipBtn.dataset.amt);
        const dir = chipBtn.parentElement.dataset.chipTarget;
        if (dir === 'forward') {
          FS.updateCalcPrefs({ amountForward: amt });
          document.getElementById('calcFwdInput').value = String(amt);
        } else {
          FS.updateCalcPrefs({ amountReverse: amt });
          document.getElementById('calcRevInput').value = String(amt);
        }
        updateResultsOnly();
      }
    });

    bound = true;
  }

  function copyText(text) {
    if (!text || text === '—') return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(
        () => window.ForexApp && window.ForexApp.toast(t('toast_copied', { text })),
        () => {}
      );
    }
  }

  function updateResultsOnly() {
    const FS = window.ForexState;
    const { base, target, amountForward, amountReverse } = FS.state.calc;
    const rate = FS.getCrossRate(base, target);
    const invRate = rate > 0 ? 1 / rate : 0;

    const fwdOut = amountForward * rate;
    const revOut = amountReverse * invRate;

    document.getElementById('calcFwdResult').innerHTML =
      rate > 0
        ? `${FS.formatNumber(fwdOut, FS.adaptiveDecimals(fwdOut))}&nbsp;<span class="result-curr">${target}</span>`
        : '—';
    document.getElementById('calcRevResult').innerHTML =
      invRate > 0
        ? `${FS.formatNumber(revOut, FS.adaptiveDecimals(revOut))}&nbsp;<span class="result-curr">${base}</span>`
        : '—';
  }

  function render(forceRebuild) {
    if (!initialized || forceRebuild) buildSkeleton();
    const FS = window.ForexState;
    const loc = window.ForexI18n ? window.ForexI18n.getLocale() : 'it-IT';
    const { base, target, amountForward, amountReverse } = FS.state.calc;
    const baseInfo = FS.currencyMap[base] || { flag: 'eu', nameIt: base, nameEn: base };
    const targetInfo = FS.currencyMap[target] || { flag: 'br', nameIt: target, nameEn: target };

    document.getElementById('calcPresets').innerHTML = PRESETS.map((p) => {
      const active = p.base === base && p.target === target ? 'active' : '';
      return `<button type="button" class="preset-btn ${active}" data-base="${p.base}" data-target="${p.target}">${p.label}</button>`;
    }).join('');

    const q = document.getElementById('calcQuickSearch').value;
    document.getElementById('calcBaseSelect').innerHTML = currencyOptionsHtml(base, q);
    document.getElementById('calcTargetSelect').innerHTML = currencyOptionsHtml(target, q);
    document.getElementById('calcBaseFlag').className = `fi fi-${baseInfo.flag}`;
    document.getElementById('calcTargetFlag').className = `fi fi-${targetInfo.flag}`;

    const rate = FS.getCrossRate(base, target);
    const invRate = rate > 0 ? 1 / rate : 0;

    document.getElementById('calcFwdTitle').innerHTML =
      `<span class="fi fi-${baseInfo.flag}"></span> ${base} → <span class="fi fi-${targetInfo.flag}"></span> ${target}`;
    document.getElementById('calcRevTitle').innerHTML =
      `<span class="fi fi-${targetInfo.flag}"></span> ${target} → <span class="fi fi-${baseInfo.flag}"></span> ${base}`;

    document.getElementById('calcFwdUnit').textContent = `1 ${base} = ${FS.formatNumber(rate)} ${target}`;
    document.getElementById('calcRevUnit').textContent = `1 ${target} = ${FS.formatNumber(invRate)} ${base}`;

    document.getElementById('calcFwdOutLabel').textContent = t('calc_equiv', { name: localizedCurrencyName(targetInfo) });
    document.getElementById('calcRevOutLabel').textContent = t('calc_equiv', { name: localizedCurrencyName(baseInfo) });

    const fwdInput = document.getElementById('calcFwdInput');
    const revInput = document.getElementById('calcRevInput');
    if (document.activeElement !== fwdInput) fwdInput.value = String(amountForward);
    if (document.activeElement !== revInput) revInput.value = String(amountReverse);

    updateResultsOnly();

    const ctxEl = document.getElementById('calcContextStrip');
    const ctx = getHistoricalContext(base, target);
    if (ctx) {
      const diffCls = ctx.vsAvg12Pct >= 0 ? 'delta-pos' : 'delta-neg';
      ctxEl.hidden = false;
      ctxEl.innerHTML = `
        <div>
          <div class="context-metric-label">${t('calc_avg12', { pair: ctx.label })}</div>
          <div class="context-metric-val mono">${FS.formatNumber(ctx.avg12, 4)} <span class="${diffCls}">(${FS.formatPct(ctx.vsAvg12Pct)})</span></div>
        </div>
        <div>
          <div class="context-metric-label">${t('calc_avg_all')}</div>
          <div class="context-metric-val mono">${FS.formatNumber(ctx.avgAll, 4)}</div>
        </div>
        <div>
          <div class="context-metric-label">${t('calc_min_hist')}</div>
          <div class="context-metric-val mono">${FS.formatNumber(ctx.minAll, 4)}</div>
        </div>
        <div>
          <div class="context-metric-label">${t('calc_max_hist')}</div>
          <div class="context-metric-val mono">${FS.formatNumber(ctx.maxAll, 4)}</div>
        </div>
      `;
    } else {
      ctxEl.hidden = true;
    }

    document.getElementById('tblColBase').textContent = t('calc_col_amt', { code: base });
    document.getElementById('tblColTarget').textContent = t('calc_col_val', { code: target });
    document.getElementById('tblColRevTarget').textContent = t('calc_col_amt', { code: target });
    document.getElementById('tblColRevBase').textContent = t('calc_col_val', { code: base });

    document.getElementById('calcQuickTableBody').innerHTML = TABLE_AMOUNTS.map((amt) => `
      <tr>
        <td class="num mono">${amt.toLocaleString(loc)} ${base}</td>
        <td class="num mono"><strong>${FS.formatNumber(amt * rate, FS.adaptiveDecimals(amt * rate))}</strong> ${target}</td>
        <td class="num mono">${amt.toLocaleString(loc)} ${target}</td>
        <td class="num mono"><strong>${FS.formatNumber(amt * invRate, FS.adaptiveDecimals(amt * invRate))}</strong> ${base}</td>
      </tr>
    `).join('');

    if (window.lucide) window.lucide.createIcons();
  }

  window.ForexCalculatorUI = { render };
})();
