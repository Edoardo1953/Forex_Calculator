/**
 * Live & Historical FX API client:
 * - Primary live rates: open.er-api.com (50+ currencies, CORS-enabled, no key)
 * - Fallback live + 2026+ historical backfill: api.frankfurter.dev (ECB official rates)
 * - Optional minute-level real-time boost: api.twelvedata.com (user API key)
 */
(function () {
  const BACKFILL_TTL_MS = 6 * 60 * 60 * 1000;

  async function fetchJsonWithTimeout(url, timeoutMs) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs || 8500);
    try {
      const resp = await fetch(url, { signal: ctrl.signal });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      return await resp.json();
    } finally {
      clearTimeout(timer);
    }
  }

  function parseUtcDateIso(utcString) {
    if (!utcString) return new Date().toISOString().slice(0, 10);
    const dt = new Date(utcString);
    if (Number.isNaN(dt.getTime())) return new Date().toISOString().slice(0, 10);
    return dt.toISOString().slice(0, 10);
  }

  async function fetchTwelveDataTriad(apiKey) {
    const symbols = 'USD/BRL,EUR/BRL,EUR/USD';
    const url = `https://api.twelvedata.com/price?symbol=${encodeURIComponent(symbols)}&apikey=${encodeURIComponent(apiKey)}`;
    const data = await fetchJsonWithTimeout(url, 7000);
    if (data && data.status === 'error') {
      throw new Error(data.message || 'TwelveData error');
    }
    const eurBrl = Number(data['EUR/BRL'] && data['EUR/BRL'].price);
    const eurUsd = Number(data['EUR/USD'] && data['EUR/USD'].price);
    const usdBrl = Number(data['USD/BRL'] && data['USD/BRL'].price);
    if (!(eurBrl > 0 && eurUsd > 0)) {
      throw new Error('Risposta TwelveData incompleta');
    }
    return { eurBrl, eurUsd, usdBrl };
  }

  async function fetchLiveRates() {
    const FS = window.ForexState;
    FS.setFetching(true);

    let baseRates = null;
    let sourceLabel = '';
    let marketDate = new Date().toISOString().slice(0, 10);

    try {
      const erData = await fetchJsonWithTimeout('https://open.er-api.com/v6/latest/EUR', 8500);
      if (erData && erData.result === 'success' && erData.rates) {
        baseRates = erData.rates;
        sourceLabel = 'open.er-api.com';
        marketDate = parseUtcDateIso(erData.time_last_update_utc);
      }
    } catch (_) {
      // Fallback below
    }

    if (!baseRates) {
      try {
        const ffData = await fetchJsonWithTimeout('https://api.frankfurter.dev/v1/latest?base=EUR', 8500);
        if (ffData && ffData.rates) {
          baseRates = Object.assign({ EUR: 1 }, ffData.rates);
          sourceLabel = 'Frankfurter (BCE)';
          marketDate = ffData.date || marketDate;
        }
      } catch (_) {
        // Both public endpoints failed
      }
    }

    if (!baseRates) {
      FS.setFetching(false);
      FS.state.liveMeta.status = 'offline';
      FS.notify('fetching');
      return { ok: false, error: 'Impossibile raggiungere le API tassi (uso dati offline)' };
    }

    const tdKey = FS.state.tdApiKey;
    if (tdKey) {
      try {
        const td = await fetchTwelveDataTriad(tdKey);
        baseRates.BRL = td.eurBrl;
        baseRates.USD = td.eurUsd;
        sourceLabel = 'TwelveData Real-Time + ER-API';
      } catch (err) {
        console.warn('TwelveData fallback to public API:', err.message);
      }
    }

    FS.setLiveRates(baseRates, {
      source: sourceLabel,
      status: 'live',
      updatedAt: Date.now(),
      marketDate,
    });

    return { ok: true, source: sourceLabel };
  }

  async function fetchHistoricalBackfill(force) {
    const FS = window.ForexState;
    const cached = FS.state.ecbBackfill;
    if (!force && cached && cached.fetchedAt && Date.now() - cached.fetchedAt < BACKFILL_TTL_MS) {
      return { ok: true, cached: true, monthsAdded: (cached.monthly || []).length };
    }

    try {
      // Open-ended range from 2026-01-01 avoids 404 errors regardless of local clock
      const data = await fetchJsonWithTimeout(
        'https://api.frankfurter.dev/v1/2026-01-01..?base=EUR&symbols=USD,BRL',
        10000
      );
      if (!data || !data.rates || typeof data.rates !== 'object') {
        return { ok: false, monthsAdded: 0 };
      }

      const dates = Object.keys(data.rates).sort();
      const daily = [];
      const byYm = {};

      dates.forEach((ds) => {
        const entry = data.rates[ds];
        if (!entry) return;
        const eurBrl = Number(entry.BRL);
        const eurUsd = Number(entry.USD);
        if (!(eurBrl > 0 && eurUsd > 0)) return;
        const usdBrl = Number((eurBrl / eurUsd).toFixed(4));
        daily.push([ds, usdBrl, Number(eurBrl.toFixed(4))]);

        const ym = ds.slice(0, 7);
        byYm[ym] = {
          ym,
          date: ds,
          year: Number(ym.slice(0, 4)),
          month: Number(ym.slice(5, 7)),
          usdBrl,
          eurBrl: Number(eurBrl.toFixed(4)),
          eurUsd: Number(eurUsd.toFixed(6)),
          source: 'ecb',
        };
      });

      const monthly = Object.keys(byYm).sort().map((ym) => byYm[ym]);
      FS.setEcbBackfill({
        fetchedAt: Date.now(),
        monthly,
        daily,
      });

      return { ok: true, monthsAdded: monthly.length, daysAdded: daily.length };
    } catch (err) {
      return { ok: false, error: err.message, monthsAdded: 0 };
    }
  }

  async function testTwelveDataKey(key) {
    const clean = (key || '').trim();
    if (!clean) return { ok: false, message: 'Inserisci una chiave API valida.' };
    try {
      const td = await fetchTwelveDataTriad(clean);
      return {
        ok: true,
        message: `Connessione riuscita! USD/BRL: ${td.usdBrl.toFixed(4)} · EUR/BRL: ${td.eurBrl.toFixed(4)}`,
      };
    } catch (err) {
      return { ok: false, message: `Errore TwelveData: ${err.message}` };
    }
  }

  window.ForexApi = {
    fetchLiveRates,
    fetchHistoricalBackfill,
    testTwelveDataKey,
  };
})();
