/**
 * Main application bootstrap: tab routing, live triad ticker, auto-refresh timer,
 * Admin/User access control with green/red menu eye toggles, multilingual support & modals.
 */
(function () {
  let refreshTimerId = null;
  let countdownTimerId = null;
  let nextRefreshAt = null;

  function t(key, vars) {
    return window.ForexI18n ? window.ForexI18n.t(key, vars) : key;
  }

  function toast(message, isError) {
    const container = document.getElementById('toastContainer');
    if (!container) return;
    const el = document.createElement('div');
    el.className = `toast ${isError ? 'error' : ''}`;
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => {
      el.remove();
    }, 3600);
  }

  function updateThemeUI() {
    const FS = window.ForexState;
    const isDark = FS.state.theme === 'dark';
    document.documentElement.setAttribute('data-theme', FS.state.theme);
    const btn = document.getElementById('btnTheme');
    if (btn) {
      btn.innerHTML = `<i data-lucide="${isDark ? 'sun' : 'moon'}"></i>`;
      if (window.lucide) window.lucide.createIcons();
    }
  }

  function updateLanguageUI() {
    if (!window.ForexI18n) return;
    const lang = window.ForexI18n.getLang();
    window.ForexI18n.translateDom(document);
    document.querySelectorAll('.lang-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.lang === lang);
    });
  }

  function updateRoleAndVisibilityUI() {
    const FS = window.ForexState;
    const admin = FS.isAdmin();

    // Header role pill + logout + settings
    const authBtn = document.getElementById('btnAdminAuth');
    const roleLabel = document.getElementById('roleBadgeLabel');
    const logoutBtn = document.getElementById('btnAdminLogout');
    const settingsBtn = document.getElementById('btnSettings');

    if (authBtn && roleLabel) {
      authBtn.classList.toggle('is-admin', admin);
      roleLabel.textContent = admin
        ? t('role_admin_badge')
        : `${t('role_user_label')} · ${t('role_admin_btn')}`;
    }
    if (logoutBtn) logoutBtn.hidden = !admin;
    if (settingsBtn) settingsBtn.hidden = !admin;

    // Tab visibility & Green/Red Eye Buttons
    const visibility = FS.getPageVisibility();
    document.querySelectorAll('.tab-item-wrap').forEach((wrap) => {
      const tab = wrap.dataset.tabWrap;
      const isVisibleForUser = visibility[tab] !== false;

      wrap.hidden = !admin && !isVisibleForUser;
      wrap.classList.toggle('user-hidden-preview', admin && !isVisibleForUser);

      const eyeBtn = wrap.querySelector('.tab-eye-btn');
      if (eyeBtn) {
        eyeBtn.hidden = !admin;
        eyeBtn.classList.toggle('eye-visible', isVisibleForUser);
        eyeBtn.classList.toggle('eye-hidden', !isVisibleForUser);
        eyeBtn.setAttribute('title', isVisibleForUser ? t('eye_visible_title') : t('eye_hidden_title'));
        eyeBtn.innerHTML = `<i data-lucide="${isVisibleForUser ? 'eye' : 'eye-off'}"></i>`;
      }
    });

    if (!admin && !FS.isTabVisibleForUser(FS.state.activeTab)) {
      FS.state.activeTab = FS.getFirstVisibleTab();
    }

    if (window.lucide) window.lucide.createIcons();
  }

  function updateTickerAndStatus() {
    const FS = window.ForexState;
    const S = window.ForexStats;
    const loc = window.ForexI18n ? window.ForexI18n.getLocale() : 'it-IT';
    const enriched = S.enrichMonthlyWithDeltas(FS.getMergedMonthlySeries());
    const last = enriched[enriched.length - 1];

    const eurBrl = Number(FS.state.rates.BRL);
    const eurUsd = Number(FS.state.rates.USD);
    const usdBrl = eurBrl > 0 && eurUsd > 0 ? eurBrl / eurUsd : 0;

    const currYear = last ? last.year : new Date().getFullYear();
    const prevDec =
      enriched.find((r) => r.year === currYear - 1 && r.month === 12) ||
      enriched.find((r) => r.year === currYear);

    function setDeltaBadge(id, prefix, val) {
      const el = document.getElementById(id);
      if (!el) return;
      el.classList.remove('pos', 'neg');
      if (val === null || val === undefined || Number.isNaN(val)) {
        el.textContent = `${prefix} —`;
        return;
      }
      el.textContent = `${prefix} ${FS.formatPct(val)}`;
      if (val > 0) el.classList.add('pos');
      else if (val < 0) el.classList.add('neg');
    }

    document.getElementById('tickerUsdBrl').textContent = usdBrl ? FS.formatNumber(usdBrl, 4) : '—';
    document.getElementById('tickerEurBrl').textContent = eurBrl ? FS.formatNumber(eurBrl, 4) : '—';
    document.getElementById('tickerEurUsd').textContent = eurUsd ? FS.formatNumber(eurUsd, 4) : '—';

    if (last) {
      setDeltaBadge('tickerUsdBrlMom', 'MoM', last.momUsdBrl);
      setDeltaBadge('tickerEurBrlMom', 'MoM', last.momEurBrl);
      setDeltaBadge('tickerEurUsdMom', 'MoM', last.momEurUsd);
    }

    if (prevDec && usdBrl && eurBrl && eurUsd) {
      setDeltaBadge('tickerUsdBrlYtd', 'YTD', ((usdBrl - prevDec.usdBrl) / prevDec.usdBrl) * 100);
      setDeltaBadge('tickerEurBrlYtd', 'YTD', ((eurBrl - prevDec.eurBrl) / prevDec.eurBrl) * 100);
      setDeltaBadge('tickerEurUsdYtd', 'YTD', ((eurUsd - prevDec.eurUsd) / prevDec.eurUsd) * 100);
    }

    const meta = FS.state.liveMeta;
    const dot = document.getElementById('liveStatusDot');
    const srcEl = document.getElementById('liveStatusText');
    const timeEl = document.getElementById('liveTimestamp');
    const refreshBtn = document.getElementById('btnRefresh');

    if (refreshBtn) refreshBtn.classList.toggle('spinning', Boolean(meta.isFetching));
    if (dot) {
      dot.classList.remove('live', 'offline');
      if (meta.status === 'live') dot.classList.add('live');
      else if (meta.status === 'offline') dot.classList.add('offline');
    }
    if (srcEl) srcEl.textContent = meta.isFetching ? t('status_updating') : meta.source;
    if (timeEl) {
      const timeStr = meta.updatedAt
        ? new Date(meta.updatedAt).toLocaleTimeString(loc, { hour: '2-digit', minute: '2-digit', second: '2-digit' })
        : t('status_offline_seed');
      timeEl.innerHTML = `${timeStr} <span id="refreshCountdown"></span>`;
    }
  }

  function renderActiveTab(forceRebuild) {
    const FS = window.ForexState;
    if (!FS.isAdmin() && !FS.isTabVisibleForUser(FS.state.activeTab)) {
      FS.state.activeTab = FS.getFirstVisibleTab();
    }
    const tab = FS.state.activeTab;

    document.querySelectorAll('.tab-btn').forEach((btn) => {
      const isAct = btn.dataset.tab === tab;
      btn.classList.toggle('active', isAct);
      btn.setAttribute('aria-selected', isAct ? 'true' : 'false');
    });
    document.querySelectorAll('.tab-panel').forEach((panel) => {
      const isAct = panel.id === `panel-${tab}`;
      panel.hidden = !isAct;
      panel.classList.toggle('active', isAct);
    });

    if (tab === 'calculator') window.ForexCalculatorUI.render(forceRebuild);
    else if (tab === 'rates') window.ForexRatesUI.render(forceRebuild);
    else if (tab === 'history') window.ForexHistoryUI.render(forceRebuild);
    else if (tab === 'charts') window.ForexChartsUI.render(forceRebuild);
  }

  function scheduleAutoRefresh() {
    if (refreshTimerId) clearInterval(refreshTimerId);
    if (countdownTimerId) clearInterval(countdownTimerId);
    refreshTimerId = null;
    countdownTimerId = null;
    nextRefreshAt = null;

    const ms = window.ForexState.state.refreshIntervalMs;
    if (!ms || ms <= 0) return;

    nextRefreshAt = Date.now() + ms;
    refreshTimerId = setInterval(() => {
      refreshAll(false);
      nextRefreshAt = Date.now() + ms;
    }, ms);

    countdownTimerId = setInterval(() => {
      const cdEl = document.getElementById('refreshCountdown');
      if (!cdEl || !nextRefreshAt) return;
      const rem = Math.max(0, Math.round((nextRefreshAt - Date.now()) / 1000));
      const m = Math.floor(rem / 60);
      const s = String(rem % 60).padStart(2, '0');
      cdEl.textContent = `· ${m}:${s}`;
    }, 1000);
  }

  async function refreshAll(manualTrigger) {
    const res = await window.ForexApi.fetchLiveRates();
    await window.ForexApi.fetchHistoricalBackfill(Boolean(manualTrigger));
    if (manualTrigger) {
      if (res.ok) toast(t('toast_updated', { source: res.source }));
      else toast(res.error || t('toast_update_err'), true);
    }
    if (window.ForexState.state.refreshIntervalMs > 0) {
      nextRefreshAt = Date.now() + window.ForexState.state.refreshIntervalMs;
    }
  }

  function openAdminModal() {
    if (window.ForexState.isAdmin()) return;
    document.getElementById('adminUserInput').value = '';
    document.getElementById('adminPassInput').value = '';
    document.getElementById('adminLoginError').hidden = true;
    document.getElementById('modalAdminLogin').hidden = false;
    setTimeout(() => document.getElementById('adminUserInput').focus(), 40);
  }

  function closeAdminModal() {
    document.getElementById('modalAdminLogin').hidden = true;
  }

  function openSettingsModal() {
    const FS = window.ForexState;
    if (!FS.isAdmin()) return;
    document.getElementById('refreshIntervalSelect').value = String(FS.state.refreshIntervalMs);
    document.getElementById('tdApiKeyInput').value = FS.state.tdApiKey;
    document.getElementById('settingsTestResult').hidden = true;
    document.getElementById('modalSettings').hidden = false;
  }

  function closeSettingsModal() {
    document.getElementById('modalSettings').hidden = true;
  }

  function openMonthModal(ym) {
    const FS = window.ForexState;
    if (!FS.isAdmin()) return;
    const merged = FS.getMergedMonthlySeries();
    const existing = ym ? merged.find((r) => r.ym === ym) : null;
    const isManual = ym && Boolean(FS.state.manualMonths[ym]);

    const defaultYm = ym || new Date().toISOString().slice(0, 7);
    document.getElementById('monthModalTitle').textContent = existing
      ? t('month_modal_edit', { ym: defaultYm })
      : t('month_modal_add');
    document.getElementById('monthYearMonthInput').value = defaultYm;
    document.getElementById('monthUsdBrlInput').value = existing ? String(existing.usdBrl) : '';
    document.getElementById('monthEurBrlInput').value = existing ? String(existing.eurBrl) : '';
    document.getElementById('monthNoteInput').value = (existing && existing.note) || '';
    document.getElementById('btnDeleteMonthOverride').hidden = !isManual;
    updateMonthModalPreview();
    document.getElementById('modalMonth').hidden = false;
  }

  function closeMonthModal() {
    document.getElementById('modalMonth').hidden = true;
  }

  function updateMonthModalPreview() {
    const FS = window.ForexState;
    const u = FS.parseLocaleNumber(document.getElementById('monthUsdBrlInput').value);
    const e = FS.parseLocaleNumber(document.getElementById('monthEurBrlInput').value);
    const prev = document.getElementById('monthEurUsdPreview');
    prev.textContent = u > 0 && e > 0 ? FS.formatNumber(e / u, 4) : '—';
  }

  function bindGlobalEvents() {
    const FS = window.ForexState;

    // Language buttons
    document.querySelectorAll('.lang-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (window.ForexI18n) window.ForexI18n.setLang(btn.dataset.lang);
      });
    });

    // Tabs + Eye visibility buttons
    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => FS.setActiveTab(btn.dataset.tab));
    });

    document.querySelectorAll('.tab-eye-btn').forEach((eyeBtn) => {
      eyeBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const tab = eyeBtn.dataset.eyeTab;
        const res = FS.toggleTabVisibility(tab);
        if (!res.ok) {
          if (res.reason === 'min_one') toast(t('eye_min_one'), true);
          return;
        }
        const tabLabel = t(`tab_${tab}`);
        toast(t(res.visible ? 'eye_toast_visible' : 'eye_toast_hidden', { tab: tabLabel }), !res.visible);
      });
    });

    document.querySelectorAll('[data-jump-pair]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!FS.isAdmin() && !FS.isTabVisibleForUser('charts')) return;
        FS.state.charts.pair = btn.dataset.jumpPair;
        FS.setActiveTab('charts');
      });
    });

    document.getElementById('btnRefresh').addEventListener('click', () => refreshAll(true));
    document.getElementById('btnTheme').addEventListener('click', () => {
      FS.setTheme(FS.state.theme === 'dark' ? 'light' : 'dark');
    });

    // Admin Auth Controls
    document.getElementById('btnAdminAuth').addEventListener('click', openAdminModal);
    document.getElementById('btnAdminLogout').addEventListener('click', () => {
      FS.logoutAdmin();
      toast(t('admin_logout_ok'));
    });
    document.getElementById('btnCloseAdminModal').addEventListener('click', closeAdminModal);
    document.getElementById('btnCancelAdminModal').addEventListener('click', closeAdminModal);
    document.getElementById('adminLoginForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const user = document.getElementById('adminUserInput').value;
      const pass = document.getElementById('adminPassInput').value;
      if (FS.loginAdmin(user, pass)) {
        closeAdminModal();
        toast(t('admin_login_ok'));
      } else {
        document.getElementById('adminLoginError').hidden = false;
      }
    });

    // Settings Modal
    document.getElementById('btnSettings').addEventListener('click', openSettingsModal);
    document.getElementById('btnCloseSettings').addEventListener('click', closeSettingsModal);
    document.getElementById('btnToggleKeyVis').addEventListener('click', () => {
      const inp = document.getElementById('tdApiKeyInput');
      inp.type = inp.type === 'password' ? 'text' : 'password';
    });
    document.getElementById('btnTestKey').addEventListener('click', async () => {
      const key = document.getElementById('tdApiKeyInput').value;
      const box = document.getElementById('settingsTestResult');
      box.hidden = false;
      box.className = 'inline-status';
      box.textContent = t('status_updating');
      const res = await window.ForexApi.testTwelveDataKey(key);
      box.className = `inline-status ${res.ok ? 'ok' : 'err'}`;
      box.textContent = res.message;
    });
    document.getElementById('btnSaveSettings').addEventListener('click', () => {
      const key = document.getElementById('tdApiKeyInput').value;
      const interval = document.getElementById('refreshIntervalSelect').value;
      FS.saveSettings(key, interval);
      scheduleAutoRefresh();
      closeSettingsModal();
      toast(t('settings_saved'));
      refreshAll(false);
    });
    document.getElementById('btnClearCache').addEventListener('click', () => {
      FS.clearApiCache();
      toast(t('cache_cleared'));
      refreshAll(false);
    });
    document.getElementById('btnClearManual').addEventListener('click', () => {
      FS.clearAllManualMonths();
      toast(t('manual_cleared'));
    });

    // Month Override Modal
    document.getElementById('btnCloseMonthModal').addEventListener('click', closeMonthModal);
    document.getElementById('btnCancelMonthModal').addEventListener('click', closeMonthModal);
    document.getElementById('monthUsdBrlInput').addEventListener('input', updateMonthModalPreview);
    document.getElementById('monthEurBrlInput').addEventListener('input', updateMonthModalPreview);

    document.getElementById('btnSaveMonthOverride').addEventListener('click', () => {
      const ym = document.getElementById('monthYearMonthInput').value;
      const u = FS.parseLocaleNumber(document.getElementById('monthUsdBrlInput').value);
      const e = FS.parseLocaleNumber(document.getElementById('monthEurBrlInput').value);
      const note = document.getElementById('monthNoteInput').value;
      if (!ym || !(u > 0) || !(e > 0)) {
        toast(t('month_invalid'), true);
        return;
      }
      FS.saveManualMonth(ym, u, e, note);
      closeMonthModal();
      toast(t('month_saved', { ym }));
    });

    document.getElementById('btnDeleteMonthOverride').addEventListener('click', () => {
      const ym = document.getElementById('monthYearMonthInput').value;
      FS.deleteManualMonth(ym);
      closeMonthModal();
      toast(t('month_restored', { ym }));
    });

    [
      document.getElementById('modalSettings'),
      document.getElementById('modalMonth'),
      document.getElementById('modalAdminLogin'),
    ].forEach((bd) => {
      bd.addEventListener('click', (e) => {
        if (e.target === bd) bd.hidden = true;
      });
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeSettingsModal();
        closeMonthModal();
        closeAdminModal();
      }
    });
  }

  function registerServiceWorker() {
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  }

  function init() {
    const FS = window.ForexState;
    updateThemeUI();
    updateLanguageUI();
    updateRoleAndVisibilityUI();
    bindGlobalEvents();
    updateTickerAndStatus();
    renderActiveTab();

    FS.subscribe((topic) => {
      if (topic === 'theme') {
        updateThemeUI();
        if (FS.state.activeTab === 'charts') window.ForexChartsUI.render();
        return;
      }
      if (topic === 'lang') {
        updateLanguageUI();
        updateRoleAndVisibilityUI();
        updateTickerAndStatus();
        // Rebuild inactive panels on next visit by forcing rebuild on active and resetting others
        window.ForexCalculatorUI.render(true);
        window.ForexRatesUI.render(true);
        window.ForexHistoryUI.render(true);
        window.ForexChartsUI.render(true);
        renderActiveTab();
        return;
      }
      if (topic === 'role' || topic === 'visibility') {
        updateRoleAndVisibilityUI();
        renderActiveTab();
        return;
      }
      if (topic === 'tab') {
        renderActiveTab();
        return;
      }
      if (topic === 'fetching' || topic === 'settings') {
        updateTickerAndStatus();
        return;
      }
      updateTickerAndStatus();
      renderActiveTab();
    });

    scheduleAutoRefresh();
    refreshAll(false);
    registerServiceWorker();
  }

  window.ForexApp = { toast, openMonthModal, refreshAll };
  document.addEventListener('DOMContentLoaded', init);
})();
