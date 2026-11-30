# Forex_Calculator — Piano & Checklist di Verifica

## Overview
Web App finanziaria autonoma e PWA (`Forex_Calculator`) ispirata a `FOREX Calculator.xlsm`, completamente distinta da `FOREX_Cross`.
Offre calcolatore bidirezionale su 51 valute (50 dell'Excel + EUR), tabella tassi e matrice cross-rate interattiva, raccolta storica mensile 1999–oggi per la triade `USD/BRL`, `EUR/BRL`, `EUR/USD`, statistiche avanzate, grafici Chart.js ed export Excel/CSV.

## Project Type
**WEB** — HTML5 + CSS3 + JavaScript ES5/ES6 modulare (zero-build, pronta per hosting statico / GitHub Pages / esecuzione locale).

## File Structure
- `index.html` — Applicazione single-page a 4 tab + modali Impostazioni e Storico
- `manifest.json`, `sw.js`, `assets/favicon.svg` — Supporto PWA e brand icon
- `Avvia Forex_Calculator.bat` — Avvio rapido server HTTP locale su Windows
- `css/styles.css` — Design system Light Slate-Emerald (default) + Dark mode, zero viola/indaco
- `scripts/extract_excel_data.py` — Estrattore dati da `../FOREX Calculator.xlsm`
- `js/historical_data.js` — Seed storico (`51` valute, `324` mesi `1999-01`→`2025-12`, serie giornaliera `1999-01-01`→`2026-01-13`)
- `js/i18n.js` — Sistema multilingue completo (`it` default, `en`, `fr`, `pt` Brasiliano) + formattazione locale
- `js/state.js` — Stato reattivo, persistenza `localStorage`, ruoli Admin/User e visibilità tab
- `js/api.js` — Integrazione `open.er-api.com`, `frankfurter.dev` (live + backfill 2026+), opzionale TwelveData
- `js/stats.js` — Calcoli MoM%, YoY%, medie annue, mediana, volatilità annualizzata, stagionalità, SMA12, percentili
- `js/ui_calculator.js` — Tab 1: Calcolatore bidirezionale + contesto storico + prontuario importi
- `js/ui_rates.js` — Tab 2: Top 10, Matrice Cross-Rate 5×5 / 8×8, Tabella 50 valute ordinabile
- `js/ui_history.js` — Tab 3: Mese per Mese, Medie Annue, Heatmap Anno×Mese, Modale override (solo Admin), Export XLSX/CSV
- `js/ui_charts.js` — Tab 4: Deck KPI, barra percentile, 4 grafici Chart.js interattivi
- `js/app.js` — Bootstrap, login Admin (`admin` / `edo2bia`), occhio verde/rosso visibilità User, ticker triade live, auto-refresh, toast

## Task Checklist
- [x] Estrazione dati da `FOREX Calculator.xlsm` in `js/historical_data.js` e verifica integrità
- [x] Shell HTML5 accessibile, asset SVG, PWA (`manifest.json`, `sw.js`) e launcher `.bat`
- [x] Design System CSS Light Slate-Emerald + Dark Mode (zero viola/indaco)
- [x] Stato (`state.js`), API client (`api.js`), Motore statistico (`stats.js`)
- [x] Sezioni UI (`ui_calculator.js`, `ui_rates.js`, `ui_history.js`, `ui_charts.js`, `app.js`)
- [x] Controlli statici: `node --check`, audit Purple Ban, `security_scan.py`, `ux_audit.py`
- [x] Test live nel browser su tutti e 4 i tab, theme toggle e layout responsive

## ✅ PHASE X COMPLETE
- Data Parity (2000–2025 vs `Cambi R$`): ✅ Exact match (`USD/BRL=3.188505`, `EUR/BRL=3.697522`, `EUR/USD=1.187818`)
- JS Syntax (`node --check`): ✅ Pass (all 9 JS files)
- Security (`security_scan.py`): ✅ 0 critical, 0 high, 0 secrets
- Purple Ban: ✅ 0 matches
- Live Browser E2E (Desktop `1366×900` + Mobile `390×844`): ✅ Pass (0 console errors, 335 monthly + 7.116 daily points, all 4 Chart.js canvases rendered, Light/Dark toggle verified)
- Date: 2026-11-30
