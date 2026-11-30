/**
 * Tab 2: Live Rates Table (50 world currencies from Tasso) + Interactive Cross-Rate Matrix (i18n-enabled).
 */
(function () {
  const MATRIX_5 = ['USD', 'GBP', 'CAD', 'EUR', 'AUD'];
  const MATRIX_8 = ['EUR', 'USD', 'BRL', 'GBP', 'CHF', 'JPY', 'CAD', 'AUD'];
  let initialized = false;
  let bound = false;

  function t(key, vars) {
    return window.ForexI18n ? window.ForexI18n.t(key, vars) : key;
  }

  function localizedRegion(region) {
    if (region === 'Europa') return t('rates_reg_eu');
    if (region === 'Americhe') return t('rates_reg_am');
    if (region === 'Asia-Pacifico') return t('rates_reg_ap');
    if (region === 'Medio Oriente & Africa') return t('rates_reg_mea');
    return region;
  }

  function localizedCurrencyName(c) {
    const lang = window.ForexI18n ? window.ForexI18n.getLang() : 'it';
    return lang === 'it' ? c.nameIt : c.nameEn;
  }

  function buildSkeleton() {
    const panel = document.getElementById('panel-rates');
    if (!panel) return;
    panel.innerHTML = `
      <div class="toolbar">
        <div class="card-title"><i data-lucide="star"></i> ${t('rates_top_title')}</div>
        <span class="form-help" style="margin:0;">${t('rates_top_sub')}</span>
      </div>
      <div class="top10-grid" id="ratesTopGrid"></div>

      <div class="card" style="margin-bottom:18px;">
        <div class="card-header">
          <h3 class="card-title"><i data-lucide="grid-3x3"></i> ${t('rates_matrix_title')}</h3>
          <div class="segmented" id="matrixSizeGroup">
            <button type="button" class="seg-btn active" data-msize="5">${t('rates_matrix_5')}</button>
            <button type="button" class="seg-btn" data-msize="8">${t('rates_matrix_8')}</button>
          </div>
        </div>
        <div class="table-wrap" style="border:none;">
          <table class="data-table matrix-table" id="crossMatrixTable"></table>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h3 class="card-title"><i data-lucide="globe"></i> ${t('rates_table_title')}</h3>
          <div class="toolbar-group">
            <input type="search" id="ratesSearchInput" class="form-control" style="width:220px;" placeholder="${t('rates_search_ph')}" aria-label="${t('rates_search_ph')}">
            <select id="ratesRegionSelect" class="form-control" style="width:190px;" aria-label="Region">
              <option value="ALL">${t('rates_reg_all')}</option>
              <option value="TOP10">${t('rates_reg_top10')}</option>
              <option value="Europa">${t('rates_reg_eu')}</option>
              <option value="Americhe">${t('rates_reg_am')}</option>
              <option value="Asia-Pacifico">${t('rates_reg_ap')}</option>
              <option value="Medio Oriente & Africa">${t('rates_reg_mea')}</option>
            </select>
          </div>
        </div>
        <div class="table-wrap" style="border:none; max-height:540px;">
          <table class="data-table">
            <thead>
              <tr>
                <th class="sortable-th" data-sort="nameIt">${t('rates_col_curr')}</th>
                <th class="sortable-th" data-sort="code">${t('rates_col_code')}</th>
                <th>${t('rates_col_area')}</th>
                <th class="num sortable-th" data-sort="rate">1,00 EUR = ↕</th>
                <th class="num sortable-th" data-sort="inv">${t('rates_col_inv')}</th>
                <th class="num">${t('rates_col_act')}</th>
              </tr>
            </thead>
            <tbody id="ratesTableBody"></tbody>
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
    const panel = document.getElementById('panel-rates');

    panel.addEventListener('input', (e) => {
      if (e.target.id === 'ratesSearchInput') {
        FS.state.ratesUI.search = e.target.value;
        renderTableOnly();
      }
    });

    panel.addEventListener('change', (e) => {
      if (e.target.id === 'ratesRegionSelect') {
        FS.state.ratesUI.region = e.target.value;
        renderTableOnly();
      }
    });

    panel.addEventListener('click', (e) => {
      const mBtn = e.target.closest('[data-msize]');
      if (mBtn) {
        FS.state.ratesUI.matrixSize = Number(mBtn.dataset.msize);
        renderMatrix();
        return;
      }

      const sortTh = e.target.closest('.sortable-th');
      if (sortTh) {
        const key = sortTh.dataset.sort;
        if (FS.state.ratesUI.sortBy === key) {
          FS.state.ratesUI.sortDir = FS.state.ratesUI.sortDir === 'asc' ? 'desc' : 'asc';
        } else {
          FS.state.ratesUI.sortBy = key;
          FS.state.ratesUI.sortDir = 'asc';
        }
        renderTableOnly();
        return;
      }

      const jumpEl = e.target.closest('[data-calc-pair]');
      if (jumpEl) {
        const [b, tgt] = jumpEl.dataset.calcPair.split('/');
        FS.updateCalcPrefs({ base: b, target: tgt });
        FS.setActiveTab('calculator');
      }
    });

    bound = true;
  }

  function renderTopCards() {
    const FS = window.ForexState;
    const featured = FS.currencies.filter((c) => c.code !== 'EUR' && (c.top10 || c.code === 'BRL'));
    const container = document.getElementById('ratesTopGrid');
    container.innerHTML = featured
      .map((c) => {
        const rate = FS.getCrossRate('EUR', c.code) || c.fallbackRate;
        const inv = rate > 0 ? 1 / rate : 0;
        return `
          <div class="rate-mini-card" data-calc-pair="EUR/${c.code}" role="button" tabindex="0">
            <div class="rate-mini-top">
              <span class="rate-mini-code"><span class="fi fi-${c.flag}"></span> ${c.code}</span>
              <span class="form-help" style="margin:0;">${FS.escapeHtml(localizedCurrencyName(c))}</span>
            </div>
            <div class="rate-mini-val mono">${FS.formatNumber(rate)}</div>
            <div class="rate-mini-inv mono">1 ${c.code} = ${FS.formatNumber(inv)} EUR</div>
          </div>
        `;
      })
      .join('');
  }

  function renderMatrix() {
    const FS = window.ForexState;
    const size = FS.state.ratesUI.matrixSize;
    const codes = size === 8 ? MATRIX_8 : MATRIX_5;

    document.querySelectorAll('#matrixSizeGroup .seg-btn').forEach((btn) => {
      btn.classList.toggle('active', Number(btn.dataset.msize) === size);
    });

    const headCells = codes
      .map((c) => {
        const info = FS.currencyMap[c] || { flag: 'eu' };
        return `<th class="num"><span class="fi fi-${info.flag}"></span> ${c}</th>`;
      })
      .join('');

    const rowsHtml = codes
      .map((rowCode) => {
        const rInfo = FS.currencyMap[rowCode] || { flag: 'eu' };
        const cells = codes
          .map((colCode) => {
            if (rowCode === colCode) {
              return `<td class="num mono matrix-diag">${FS.formatNumber(1, 4)}</td>`;
            }
            const val = FS.getCrossRate(rowCode, colCode);
            return `<td class="num mono matrix-cell" data-calc-pair="${rowCode}/${colCode}" title="${rowCode} → ${colCode}">${FS.formatNumber(val, FS.adaptiveDecimals(val))}</td>`;
          })
          .join('');
        return `<tr><th class="sticky-col"><span class="fi fi-${rInfo.flag}"></span> ${rowCode}</th>${cells}</tr>`;
      })
      .join('');

    document.getElementById('crossMatrixTable').innerHTML = `
      <thead>
        <tr><th class="sticky-col">1 Base ↓ / Target →</th>${headCells}</tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    `;
  }

  function renderTableOnly() {
    const FS = window.ForexState;
    const loc = window.ForexI18n ? window.ForexI18n.getLocale() : 'it-IT';
    const { search, region, sortBy, sortDir } = FS.state.ratesUI;
    const q = search.trim().toLowerCase();

    const rows = FS.currencies
      .filter((c) => c.code !== 'EUR')
      .map((c) => {
        const rate = FS.getCrossRate('EUR', c.code);
        return Object.assign({}, c, {
          rate,
          inv: rate > 0 ? 1 / rate : 0,
        });
      })
      .filter((c) => {
        if (region === 'TOP10' && !c.top10) return false;
        if (region !== 'ALL' && region !== 'TOP10' && c.region !== region) return false;
        if (!q) return true;
        return (
          c.code.toLowerCase().includes(q) ||
          c.nameIt.toLowerCase().includes(q) ||
          c.nameEn.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        let cmp = 0;
        if (sortBy === 'rate' || sortBy === 'inv') {
          cmp = a[sortBy] - b[sortBy];
        } else if (sortBy === 'nameIt') {
          cmp = localizedCurrencyName(a).localeCompare(localizedCurrencyName(b), loc);
        } else {
          cmp = String(a[sortBy]).localeCompare(String(b[sortBy]), loc);
        }
        return sortDir === 'asc' ? cmp : -cmp;
      });

    const tbody = document.getElementById('ratesTableBody');
    if (!rows.length) {
      tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; padding:24px; color:var(--text-muted);">${t('rates_empty')}</td></tr>`;
      return;
    }

    tbody.innerHTML = rows
      .map((c) => {
        const mainName = localizedCurrencyName(c);
        const subName = mainName === c.nameIt ? c.nameEn : c.nameIt;
        return `
      <tr class="clickable" data-calc-pair="EUR/${c.code}">
        <td>
          <span class="fi fi-${c.flag}" style="margin-right:8px;"></span>
          <strong>${FS.escapeHtml(mainName)}</strong>
          <span style="color:var(--text-muted); font-size:0.78rem;">(${FS.escapeHtml(subName)})</span>
        </td>
        <td class="mono"><strong>${c.code}</strong></td>
        <td><span class="badge badge-excel">${FS.escapeHtml(localizedRegion(c.region))}</span></td>
        <td class="num mono">${FS.formatNumber(c.rate)}</td>
        <td class="num mono">${FS.formatNumber(c.inv)}</td>
        <td class="num"><button type="button" class="btn btn-secondary btn-sm" data-calc-pair="EUR/${c.code}">${t('rates_btn_calc')}</button></td>
      </tr>
    `;
      })
      .join('');
  }

  function render(forceRebuild) {
    if (!initialized || forceRebuild) buildSkeleton();
    const FS = window.ForexState;
    document.getElementById('ratesSearchInput').value = FS.state.ratesUI.search;
    document.getElementById('ratesRegionSelect').value = FS.state.ratesUI.region;
    renderTopCards();
    renderMatrix();
    renderTableOnly();
    if (window.lucide) window.lucide.createIcons();
  }

  window.ForexRatesUI = { render };
})();
