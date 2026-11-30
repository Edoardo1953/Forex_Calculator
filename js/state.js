/**
 * Central reactive state, localStorage persistence, and shared formatting utilities.
 */
(function () {
  const KEYS = {
    THEME: 'fc_theme',
    TD_KEY: 'fc_td_key',
    REFRESH_MS: 'fc_refresh_ms',
    LIVE_CACHE: 'fc_live_cache',
    ECB_BACKFILL: 'fc_ecb_backfill',
    MANUAL_MONTHS: 'fc_manual_months',
    CALC_PREFS: 'fc_calc_prefs',
    PAGE_VISIBILITY: 'fc_page_visibility',
    ADMIN_SESSION: 'fc_admin_session',
  };

  const TAB_ORDER = ['calculator', 'rates', 'history', 'charts'];
  const DEFAULT_VISIBILITY = {
    calculator: true,
    rates: true,
    history: true,
    charts: true,
  };

  const seed = window.FOREX_SEED_DATA || { currencies: [], monthly: [], daily: [], meta: {} };
  const currencyMap = {};
  seed.currencies.forEach((c) => {
    currencyMap[c.code] = c;
  });

  function readJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function writeJson(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch (_) {
      // Ignore storage quota errors in restricted browsing contexts
    }
  }

  function buildFallbackRates() {
    const map = {};
    seed.currencies.forEach((c) => {
      map[c.code] = c.fallbackRate;
    });
    return map;
  }

  const cachedLive = readJson(KEYS.LIVE_CACHE, null);
  const cachedBackfill = readJson(KEYS.ECB_BACKFILL, null);
  const manualMonths = readJson(KEYS.MANUAL_MONTHS, {});
  const calcPrefs = readJson(KEYS.CALC_PREFS, {
    base: 'EUR',
    target: 'BRL',
    amountForward: 1000,
    amountReverse: 1000,
  });

  const savedTheme = (function () {
    try {
      return localStorage.getItem(KEYS.THEME) || 'light';
    } catch (_) {
      return 'light';
    }
  })();

  const savedTdKey = (function () {
    try {
      return localStorage.getItem(KEYS.TD_KEY) || '';
    } catch (_) {
      return '';
    }
  })();

  const savedRefreshMs = (function () {
    try {
      const raw = localStorage.getItem(KEYS.REFRESH_MS);
      return raw !== null ? Number(raw) : 300000;
    } catch (_) {
      return 300000;
    }
  })();

  const savedVisibility = Object.assign({}, DEFAULT_VISIBILITY, readJson(KEYS.PAGE_VISIBILITY, {}));
  const initialAdmin = (function () {
    try {
      return sessionStorage.getItem(KEYS.ADMIN_SESSION) === 'true';
    } catch (_) {
      return false;
    }
  })();

  const state = {
    theme: savedTheme === 'dark' ? 'dark' : 'light',
    activeTab: 'calculator',
    isAdminSession: initialAdmin,
    pageVisibility: savedVisibility,
    tdApiKey: savedTdKey,
    refreshIntervalMs: Number.isFinite(savedRefreshMs) ? savedRefreshMs : 300000,
    rates: (cachedLive && cachedLive.rates) ? Object.assign(buildFallbackRates(), cachedLive.rates) : buildFallbackRates(),
    liveMeta: {
      source: (cachedLive && cachedLive.source) ? `${cachedLive.source} (cache)` : 'Snapshot Excel',
      status: cachedLive ? 'cached' : 'fallback',
      updatedAt: cachedLive ? cachedLive.updatedAt : null,
      marketDate: cachedLive ? cachedLive.marketDate : null,
      isFetching: false,
    },
    ecbBackfill: cachedBackfill || { fetchedAt: null, monthly: [], daily: [] },
    manualMonths: manualMonths || {},
    calc: calcPrefs,
    charts: {
      pair: 'USD/BRL',
      horizon: 'ALL',
      granularity: 'monthly',
      showSMA: true,
      showMean: true,
    },
    history: {
      view: 'monthly', // monthly | annual | heatmap
      period: 'ALL',
      sortDesc: true,
      heatmapMetric: 'usdBrl',
    },
    ratesUI: {
      search: '',
      region: 'ALL',
      sortBy: 'nameIt',
      sortDir: 'asc',
      matrixSize: 5,
    },
  };

  const listeners = new Set();

  function subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  function notify(topic) {
    listeners.forEach((fn) => {
      try {
        fn(topic, state);
      } catch (err) {
        console.error('Subscriber error:', err);
      }
    });
  }

  function setTheme(theme) {
    state.theme = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', state.theme);
    try {
      localStorage.setItem(KEYS.THEME, state.theme);
    } catch (_) {}
    notify('theme');
  }

  function setActiveTab(tab) {
    if (!isAdmin() && !isTabVisibleForUser(tab)) {
      tab = getFirstVisibleTab();
    }
    state.activeTab = tab;
    notify('tab');
  }

  function isAdmin() {
    return Boolean(state.isAdminSession);
  }

  function loginAdmin(username, password) {
    const u = String(username || '').trim().toLowerCase();
    const p = String(password || '');
    const validUser = u === 'admin' || u === 'edoardo' || u === 'tubia.edoardo@gmail.com';
    if (validUser && p === 'edo2bia') {
      state.isAdminSession = true;
      try {
        sessionStorage.setItem(KEYS.ADMIN_SESSION, 'true');
      } catch (_) {}
      notify('role');
      return true;
    }
    return false;
  }

  function logoutAdmin() {
    state.isAdminSession = false;
    try {
      sessionStorage.removeItem(KEYS.ADMIN_SESSION);
    } catch (_) {}
    if (!isTabVisibleForUser(state.activeTab)) {
      state.activeTab = getFirstVisibleTab();
    }
    notify('role');
  }

  function getPageVisibility() {
    return Object.assign({}, state.pageVisibility);
  }

  function isTabVisibleForUser(tab) {
    return state.pageVisibility[tab] !== false;
  }

  function getFirstVisibleTab() {
    return TAB_ORDER.find((t) => isTabVisibleForUser(t)) || 'calculator';
  }

  function toggleTabVisibility(tab) {
    if (!isAdmin()) return { ok: false, reason: 'auth' };
    const currentlyVisible = isTabVisibleForUser(tab);
    if (currentlyVisible) {
      const visibleCount = TAB_ORDER.filter((t) => isTabVisibleForUser(t)).length;
      if (visibleCount <= 1) {
        return { ok: false, reason: 'min_one' };
      }
    }
    state.pageVisibility[tab] = !currentlyVisible;
    writeJson(KEYS.PAGE_VISIBILITY, state.pageVisibility);
    notify('visibility');
    return { ok: true, visible: state.pageVisibility[tab] };
  }

  function setLiveRates(ratesObj, meta) {
    state.rates = Object.assign(buildFallbackRates(), ratesObj || {});
    state.liveMeta = Object.assign({}, state.liveMeta, meta, { isFetching: false });
    writeJson(KEYS.LIVE_CACHE, {
      rates: state.rates,
      source: state.liveMeta.source,
      updatedAt: state.liveMeta.updatedAt,
      marketDate: state.liveMeta.marketDate,
    });
    notify('rates');
  }

  function setFetching(flag) {
    state.liveMeta.isFetching = Boolean(flag);
    notify('fetching');
  }

  function setEcbBackfill(payload) {
    state.ecbBackfill = payload || { fetchedAt: Date.now(), monthly: [], daily: [] };
    writeJson(KEYS.ECB_BACKFILL, state.ecbBackfill);
    notify('history');
  }

  function saveManualMonth(ym, usdBrl, eurBrl, note) {
    const y = Number(ym.slice(0, 4));
    const m = Number(ym.slice(5, 7));
    const lastDay = new Date(y, m, 0).getDate();
    state.manualMonths[ym] = {
      ym,
      date: `${ym}-${String(lastDay).padStart(2, '0')}`,
      year: y,
      month: m,
      usdBrl: Number(usdBrl.toFixed(4)),
      eurBrl: Number(eurBrl.toFixed(4)),
      eurUsd: Number((eurBrl / usdBrl).toFixed(6)),
      note: note ? String(note).trim() : '',
      source: 'manual',
    };
    writeJson(KEYS.MANUAL_MONTHS, state.manualMonths);
    notify('history');
  }

  function deleteManualMonth(ym) {
    if (state.manualMonths[ym]) {
      delete state.manualMonths[ym];
      writeJson(KEYS.MANUAL_MONTHS, state.manualMonths);
      notify('history');
    }
  }

  function clearAllManualMonths() {
    state.manualMonths = {};
    writeJson(KEYS.MANUAL_MONTHS, {});
    notify('history');
  }

  function clearApiCache() {
    try {
      localStorage.removeItem(KEYS.LIVE_CACHE);
      localStorage.removeItem(KEYS.ECB_BACKFILL);
    } catch (_) {}
    state.ecbBackfill = { fetchedAt: null, monthly: [], daily: [] };
    state.rates = buildFallbackRates();
    state.liveMeta = {
      source: 'Snapshot Excel',
      status: 'fallback',
      updatedAt: null,
      marketDate: null,
      isFetching: false,
    };
    notify('rates');
    notify('history');
  }

  function saveSettings(tdKey, intervalMs) {
    state.tdApiKey = (tdKey || '').trim();
    state.refreshIntervalMs = Number(intervalMs) || 0;
    try {
      localStorage.setItem(KEYS.TD_KEY, state.tdApiKey);
      localStorage.setItem(KEYS.REFRESH_MS, String(state.refreshIntervalMs));
    } catch (_) {}
    notify('settings');
  }

  function updateCalcPrefs(patch) {
    state.calc = Object.assign({}, state.calc, patch);
    writeJson(KEYS.CALC_PREFS, state.calc);
  }

  /**
   * Merge monthly series in priority order:
   * 1) Excel seed (1999-2025)
   * 2) ECB backfill (2026+)
   * 3) Live current month (if live rates fetched)
   * 4) User manual overrides (highest priority)
   */
  function getMergedMonthlySeries() {
    const byYm = {};
    seed.monthly.forEach((row) => {
      byYm[row.ym] = Object.assign({}, row);
    });

    if (state.ecbBackfill && Array.isArray(state.ecbBackfill.monthly)) {
      state.ecbBackfill.monthly.forEach((row) => {
        byYm[row.ym] = Object.assign({}, row);
      });
    }

    const eurBrl = Number(state.rates.BRL);
    const eurUsd = Number(state.rates.USD);
    if (eurBrl > 0 && eurUsd > 0 && state.liveMeta.status === 'live') {
      const mktDate = state.liveMeta.marketDate || new Date().toISOString().slice(0, 10);
      const liveYm = mktDate.slice(0, 7);
      const y = Number(liveYm.slice(0, 4));
      const m = Number(liveYm.slice(5, 7));
      byYm[liveYm] = {
        ym: liveYm,
        date: mktDate,
        year: y,
        month: m,
        usdBrl: Number((eurBrl / eurUsd).toFixed(4)),
        eurBrl: Number(eurBrl.toFixed(4)),
        eurUsd: Number(eurUsd.toFixed(6)),
        source: 'live',
        isLive: true,
      };
    }

    Object.keys(state.manualMonths).forEach((ym) => {
      byYm[ym] = Object.assign({}, state.manualMonths[ym]);
    });

    return Object.keys(byYm)
      .sort()
      .map((ym) => byYm[ym]);
  }

  function getMergedDailySeries() {
    const seedDaily = seed.daily || [];
    const lastSeedDate = seedDaily.length ? seedDaily[seedDaily.length - 1][0] : '1999-01-01';
    const extra = (state.ecbBackfill && Array.isArray(state.ecbBackfill.daily))
      ? state.ecbBackfill.daily.filter((row) => row[0] > lastSeedDate)
      : [];
    return seedDaily.concat(extra);
  }

  function getCrossRate(fromCode, toCode) {
    if (fromCode === toCode) return 1;
    const fromEur = fromCode === 'EUR' ? 1 : Number(state.rates[fromCode]);
    const toEur = toCode === 'EUR' ? 1 : Number(state.rates[toCode]);
    if (!fromEur || !toEur) return 0;
    return toEur / fromEur;
  }

  function adaptiveDecimals(val) {
    const abs = Math.abs(val);
    if (abs === 0) return 2;
    if (abs >= 1000) return 2;
    if (abs >= 100) return 3;
    if (abs >= 1) return 4;
    if (abs >= 0.01) return 5;
    return 6;
  }

  function formatNumber(val, decimals) {
    if (val === null || val === undefined || Number.isNaN(val)) return '—';
    const d = typeof decimals === 'number' ? decimals : adaptiveDecimals(val);
    const loc = window.ForexI18n ? window.ForexI18n.getLocale() : 'it-IT';
    return Number(val).toLocaleString(loc, {
      minimumFractionDigits: d,
      maximumFractionDigits: d,
    });
  }

  function formatPct(val) {
    if (val === null || val === undefined || Number.isNaN(val)) return '—';
    const sign = val > 0 ? '+' : '';
    const loc = window.ForexI18n ? window.ForexI18n.getLocale() : 'it-IT';
    return `${sign}${val.toLocaleString(loc, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}%`;
  }

  function parseLocaleNumber(raw) {
    if (typeof raw === 'number') return Number.isFinite(raw) ? raw : NaN;
    if (!raw) return NaN;
    let s = String(raw).trim().replace(/\s+/g, '');
    // Handle Italian "1.234,56" vs standard "1234.56"
    if (s.includes(',') && s.includes('.')) {
      if (s.lastIndexOf(',') > s.lastIndexOf('.')) {
        s = s.replace(/\./g, '').replace(',', '.');
      } else {
        s = s.replace(/,/g, '');
      }
    } else if (s.includes(',')) {
      s = s.replace(',', '.');
    }
    const n = Number(s);
    return Number.isFinite(n) ? n : NaN;
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  window.ForexState = {
    state,
    currencies: seed.currencies,
    currencyMap,
    subscribe,
    notify,
    setTheme,
    setActiveTab,
    isAdmin,
    loginAdmin,
    logoutAdmin,
    getPageVisibility,
    isTabVisibleForUser,
    getFirstVisibleTab,
    toggleTabVisibility,
    setLiveRates,
    setFetching,
    setEcbBackfill,
    saveManualMonth,
    deleteManualMonth,
    clearAllManualMonths,
    clearApiCache,
    saveSettings,
    updateCalcPrefs,
    getMergedMonthlySeries,
    getMergedDailySeries,
    getCrossRate,
    formatNumber,
    formatPct,
    parseLocaleNumber,
    adaptiveDecimals,
    escapeHtml,
  };
})();
