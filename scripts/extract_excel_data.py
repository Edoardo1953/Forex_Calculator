"""Extract historical forex data and currency metadata from FOREX Calculator.xlsm."""

from __future__ import annotations

import datetime
import json
from pathlib import Path
import openpyxl

EXCEL_PATH = Path(__file__).resolve().parents[2] / "FOREX Calculator.xlsm"
OUT_PATH = Path(__file__).resolve().parents[1] / "js" / "historical_data.js"

CURRENCY_META = {
    "Euro": ("EUR", "Euro", "€", "eu", "Europa", False, False),
    "Argentine Peso": ("ARS", "Peso Argentino", "$", "ar", "Americhe", False, False),
    "Australian Dollar": ("AUD", "Dollaro Australiano", "A$", "au", "Asia-Pacifico", True, False),
    "Bahraini Dinar": ("BHD", "Dinaro del Bahrein", "BD", "bh", "Medio Oriente & Africa", False, False),
    "Botswana Pula": ("BWP", "Pula del Botswana", "P", "bw", "Medio Oriente & Africa", False, False),
    "Brazilian Real": ("BRL", "Real Brasiliano", "R$", "br", "Americhe", False, True),
    "Bruneian Dollar": ("BND", "Dollaro del Brunei", "B$", "bn", "Asia-Pacifico", False, False),
    "Canadian Dollar": ("CAD", "Dollaro Canadese", "C$", "ca", "Americhe", True, False),
    "Chilean Peso": ("CLP", "Peso Cileno", "$", "cl", "Americhe", False, False),
    "Chinese Yuan Renminbi": ("CNY", "Yuan Cinese", "¥", "cn", "Asia-Pacifico", True, False),
    "Colombian Peso": ("COP", "Peso Colombiano", "$", "co", "Americhe", False, False),
    "Czech Koruna": ("CZK", "Corona Ceca", "Kč", "cz", "Europa", False, False),
    "Danish Krone": ("DKK", "Corona Danese", "kr", "dk", "Europa", False, False),
    "Hong Kong Dollar": ("HKD", "Dollaro di Hong Kong", "HK$", "hk", "Asia-Pacifico", False, False),
    "Hungarian Forint": ("HUF", "Fiorino Ungherese", "Ft", "hu", "Europa", False, False),
    "Icelandic Krona": ("ISK", "Corona Islandese", "kr", "is", "Europa", False, False),
    "Indian Rupee": ("INR", "Rupia Indiana", "₹", "in", "Asia-Pacifico", True, False),
    "Indonesian Rupiah": ("IDR", "Rupia Indonesiana", "Rp", "id", "Asia-Pacifico", False, False),
    "Iranian Rial": ("IRR", "Rial Iraniano", "﷼", "ir", "Medio Oriente & Africa", False, False),
    "Israeli Shekel": ("ILS", "Shekel Israeliano", "₪", "il", "Medio Oriente & Africa", False, False),
    "Japanese Yen": ("JPY", "Yen Giapponese", "¥", "jp", "Asia-Pacifico", True, True),
    "Kazakhstani Tenge": ("KZT", "Tenge Kazako", "₸", "kz", "Asia-Pacifico", False, False),
    "South Korean Won": ("KRW", "Won Sudcoreano", "₩", "kr", "Asia-Pacifico", False, False),
    "Kuwaiti Dinar": ("KWD", "Dinaro Kuwaitiano", "KD", "kw", "Medio Oriente & Africa", False, False),
    "Libyan Dinar": ("LYD", "Dinaro Libico", "LD", "ly", "Medio Oriente & Africa", False, False),
    "Malaysian Ringgit": ("MYR", "Ringgit Malese", "RM", "my", "Asia-Pacifico", True, False),
    "Mauritian Rupee": ("MUR", "Rupia Mauriziana", "₨", "mu", "Medio Oriente & Africa", False, False),
    "Mexican Peso": ("MXN", "Peso Messicano", "$", "mx", "Americhe", False, False),
    "Nepalese Rupee": ("NPR", "Rupia Nepalese", "₨", "np", "Asia-Pacifico", False, False),
    "New Zealand Dollar": ("NZD", "Dollaro Neozelandese", "NZ$", "nz", "Asia-Pacifico", False, False),
    "Norwegian Krone": ("NOK", "Corona Norvegese", "kr", "no", "Europa", False, False),
    "Omani Rial": ("OMR", "Rial dell'Oman", "﷼", "om", "Medio Oriente & Africa", False, False),
    "Pakistani Rupee": ("PKR", "Rupia Pakistana", "₨", "pk", "Asia-Pacifico", False, False),
    "Philippine Peso": ("PHP", "Peso Filippino", "₱", "ph", "Asia-Pacifico", False, False),
    "Polish Zloty": ("PLN", "Zloty Polacco", "zł", "pl", "Europa", False, False),
    "Qatari Riyal": ("QAR", "Riyal del Qatar", "﷼", "qa", "Medio Oriente & Africa", False, False),
    "Romanian New Leu": ("RON", "Leu Rumeno", "lei", "ro", "Europa", False, False),
    "Russian Ruble": ("RUB", "Rublo Russo", "₽", "ru", "Europa", False, False),
    "Saudi Arabian Riyal": ("SAR", "Riyal Saudita", "﷼", "sa", "Medio Oriente & Africa", False, False),
    "Singapore Dollar": ("SGD", "Dollaro di Singapore", "S$", "sg", "Asia-Pacifico", True, False),
    "South African Rand": ("ZAR", "Rand Sudafricano", "R", "za", "Medio Oriente & Africa", False, False),
    "Sri Lankan Rupee": ("LKR", "Rupia dello Sri Lanka", "₨", "lk", "Asia-Pacifico", False, False),
    "Swedish Krona": ("SEK", "Corona Svedese", "kr", "se", "Europa", False, False),
    "Swiss Franc": ("CHF", "Franco Svizzero", "CHF", "ch", "Europa", True, True),
    "Taiwan New Dollar": ("TWD", "Dollaro di Taiwan", "NT$", "tw", "Asia-Pacifico", False, False),
    "Thai Baht": ("THB", "Baht Thailandese", "฿", "th", "Asia-Pacifico", False, False),
    "Trinidadian Dollar": ("TTD", "Dollaro di Trinidad e Tobago", "TT$", "tt", "Americhe", False, False),
    "Turkish Lira": ("TRY", "Lira Turca", "₺", "tr", "Europa", False, False),
    "Emirati Dirham": ("AED", "Dirham degli Emirati", "د.إ", "ae", "Medio Oriente & Africa", False, False),
    "British Pound": ("GBP", "Sterlina Britannica", "£", "gb", "Europa", True, True),
    "US Dollar": ("USD", "Dollaro Statunitense", "$", "us", "Americhe", True, True),
}


def build_currencies(ws_tasso) -> list[dict]:
    """Build EUR base + 50 world currencies from Tasso sheet."""
    code, it_name, sym, flag, region, top10, featured = CURRENCY_META["Euro"]
    currencies = [{
        "code": code,
        "nameEn": "Euro",
        "nameIt": it_name,
        "symbol": sym,
        "flag": flag,
        "region": region,
        "top10": top10,
        "featured": featured,
        "fallbackRate": 1.0,
    }]
    seen = {"EUR"}
    for row in range(14, 64):
        name_en = ws_tasso.cell(row, 2).value
        rate = ws_tasso.cell(row, 3).value
        if not name_en:
            continue
        name_en = str(name_en).strip()
        if name_en not in CURRENCY_META:
            raise ValueError(f"Missing metadata mapping for Excel currency: {name_en}")
        code, it_name, sym, flag, region, top10, featured = CURRENCY_META[name_en]
        if code in seen:
            raise ValueError(f"Duplicate currency code: {code}")
        seen.add(code)
        currencies.append({
            "code": code,
            "nameEn": name_en,
            "nameIt": it_name,
            "symbol": sym,
            "flag": flag,
            "region": region,
            "top10": top10,
            "featured": featured,
            "fallbackRate": round(float(rate), 6),
        })
    return currencies


def build_daily(ws_cambi) -> list[list]:
    """Extract aligned daily USD/BRL and EUR/BRL series from Cambi sheet."""
    by_date: dict[str, list] = {}
    for row in range(4, ws_cambi.max_row + 1):
        bd = ws_cambi.cell(row, 2).value
        bc = ws_cambi.cell(row, 3).value
        if isinstance(bd, datetime.datetime) and isinstance(bc, (int, float)) and bc > 0:
            ds = bd.strftime("%Y-%m-%d")
            entry = by_date.setdefault(ds, [ds, None, None])
            entry[1] = round(float(bc), 4)

        fd = ws_cambi.cell(row, 6).value
        fg = ws_cambi.cell(row, 7).value
        if isinstance(fd, datetime.datetime) and isinstance(fg, (int, float)) and fg > 0:
            ds = fd.strftime("%Y-%m-%d")
            entry = by_date.setdefault(ds, [ds, None, None])
            entry[2] = round(float(fg), 4)

    return [by_date[k] for k in sorted(by_date.keys())]


def build_monthly(ws_cambi_r, daily: list[list]) -> list[dict]:
    """Combine 1999 monthly closes from Cambi daily + 2000-2025 from Cambi R$."""
    monthly: list[dict] = []

    # 1999 monthly closes derived from last trading day of each month in Cambi
    last_1999: dict[int, tuple[str, float, float]] = {}
    for ds, usd_brl, eur_brl in daily:
        if ds.startswith("1999-") and usd_brl and eur_brl:
            m = int(ds[5:7])
            last_1999[m] = (ds, usd_brl, eur_brl)

    for m in range(1, 13):
        ds, usd_brl, eur_brl = last_1999[m]
        monthly.append({
            "ym": f"1999-{m:02d}",
            "date": ds,
            "year": 1999,
            "month": m,
            "usdBrl": round(usd_brl, 4),
            "eurBrl": round(eur_brl, 4),
            "eurUsd": round(eur_brl / usd_brl, 6),
            "source": "excel_daily",
        })

    # 2000-2025 from Cambi R$ (authoritative monthly sheet, skipping 2026 zeros)
    for row in range(2, 326):
        dt = ws_cambi_r.cell(row, 2).value
        m = ws_cambi_r.cell(row, 3).value
        y = ws_cambi_r.cell(row, 4).value
        usd_brl = ws_cambi_r.cell(row, 5).value
        eur_brl = ws_cambi_r.cell(row, 6).value
        if y is None or m is None:
            continue
        if not usd_brl or not eur_brl or float(usd_brl) <= 0 or float(eur_brl) <= 0:
            continue
        year_i = int(y)
        month_i = int(m)
        if isinstance(dt, datetime.datetime):
            ds = dt.strftime("%Y-%m-%d")
        else:
            ds = f"{year_i}-{month_i:02d}-28"
        u = float(usd_brl)
        e = float(eur_brl)
        monthly.append({
            "ym": f"{year_i}-{month_i:02d}",
            "date": ds,
            "year": year_i,
            "month": month_i,
            "usdBrl": round(u, 4),
            "eurBrl": round(e, 4),
            "eurUsd": round(e / u, 6),
            "source": "excel",
        })

    monthly.sort(key=lambda item: item["ym"])
    return monthly


def main() -> None:
    wb = openpyxl.load_workbook(EXCEL_PATH, data_only=True)
    currencies = build_currencies(wb["Tasso"])
    daily = build_daily(wb["Cambi"])
    monthly = build_monthly(wb["Cambi R$"], daily)

    payload = {
        "meta": {
            "sourceFile": EXCEL_PATH.name,
            "generatedAt": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "currencyCount": len(currencies),
            "monthlyCount": len(monthly),
            "dailyCount": len(daily),
        },
        "currencies": currencies,
        "monthly": monthly,
        "daily": daily,
    }

    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    js_content = (
        "// Auto-generated from FOREX Calculator.xlsm by scripts/extract_excel_data.py\n"
        "window.FOREX_SEED_DATA = "
        + json.dumps(payload, separators=(",", ":"), ensure_ascii=False)
        + ";\n"
    )
    OUT_PATH.write_text(js_content, encoding="utf-8")
    print(
        f"Generated {OUT_PATH} ({OUT_PATH.stat().st_size} bytes): "
        f"{len(currencies)} currencies, {len(monthly)} monthly, {len(daily)} daily"
    )


if __name__ == "__main__":
    main()
