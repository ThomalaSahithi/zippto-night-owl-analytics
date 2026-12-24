# Zippto Night Owl — Executive Profitability & Growth Analytics

End-to-end analytics dashboard evaluating whether Zippto's midnight-to-4 AM delivery service (**Night Owl**) makes or loses money, whether the randomized free-delivery experiment creates durable value, and what management should do next.

## Key Verified Findings (zippto_night_owl_v1.1)

- **Decision: MODIFY** — Keep Night Owl live, **end the blanket ₹25 free-delivery waiver**, and **consolidate Gurugram & Hyderabad** from 4 night-enabled stores to 2 hub stores per city.
- **Data Cleaning:** `340,249` raw rows → `316,981` cleaned delivered orders (`102,224` UTC rows converted to IST, `102,359` city spelling variants normalized across 13 spellings → 4 cities, `3,702` duplicate `order_id`s removed, `900` unique QA test orders excluded, `10,005` refund rows linked 1-to-1, `8,661` cancelled orders excluded).
- **Unit Economics Formulas (since launch, 28 Sep – 22 Nov 2026 IST):**
  - **Primary (official `cost_sheet.json`):** `Net Revenue = 22% × (GMV − discount) + delivery fee`; `Contribution Margin = Net Revenue − rider cost − ₹7 packaging − ₹2,300/store-night` (allocated across all 896 store-nights, including 0-order nights).
  - **Refund-adjusted sensitivity (toggle):** `Net Revenue_adj = 22% × (GMV − refunds − discount) + delivery fee` (deducts 22% margin loss on linked refunded GMV).
  - **Night (00:00–03:59 IST):** `29,343` orders (`16.89%`), AOV `₹475.08`, **CM/order `−₹21.52`** (`−₹631,513` total; refund-adjusted `−₹24.36`).
  - **Day (04:00–23:59 IST):** `144,383` orders (`83.11%`), AOV `₹575.30`, **CM/order `+₹97.17`** (`+₹14.03M` total; refund-adjusted `+₹94.88`).
  - **City Profitability Flip (Control arm paying ₹25 fee):** Bengaluru **`+₹10.58/order`**, Mumbai **`+₹4.31/order`**, Gurugram `−₹37.14/order`, Hyderabad `−₹38.24/order`.
- **Experiment (ITT, n = 42,000 assigned users):**
  - Pooled 8-week lift: `+14.85%` night orders/user (`p < 0.0001`), **CM/user `−₹14.16` (`−4.34%`, `p < 0.0001`)**.
  - **Novelty decay:** `+36.57%` (W9) → `+27.19%` (W10) → `+12.05%` (W11) → **`−0.03%` (W16)**.
  - **Inference:** Analytical Welch two-sample z/normal SEs (`welch_diff_ci`), spot-checked against 1,000 seeded percentile bootstrap resamples (`seed=42`).
- **Habit & Retention:** `85.72%` night repeat rate (`7,687 / 8,968`), with no significant daytime order spillover (`+0.95%`, `p = 0.275`).

## Quick Start (Dashboard Only)

The pre-computed analytical output `src/data/zipptoAnalytics.json` is committed, so you can run the dashboard immediately without downloading the raw dataset:

```bash
npm install
npm run dev
```

Note: The **Ask the Data** tab is a **deterministic rule-based assistant** that reads `src/data/zipptoAnalytics.json` using keyword rules (no external LLM/Gemini API key required).

## Dataset Download & Extraction (Required Only to Re-run Python ETL)

Raw input CSV/JSON files are excluded from Git via `.gitignore` (`public/assets/aistudio/`). To reproduce `src/data/zipptoAnalytics.json` and the SQL verification suite from scratch:

1. Download the official dataset ZIP:
   `https://d2ufls9ug2ki79.cloudfront.net/uploaded/1797833337810-zippto_night_owl_v1.1.zip`
2. Extract it into `public/assets/aistudio/`:

**macOS / Linux:**
```bash
mkdir -p public/assets/aistudio
curl -L -o zippto_night_owl_v1.1.zip \
  "https://d2ufls9ug2ki79.cloudfront.net/uploaded/1797833337810-zippto_night_owl_v1.1.zip"
unzip -o zippto_night_owl_v1.1.zip -d public/assets/aistudio
```

**Windows (PowerShell):**
```powershell
New-Item -ItemType Directory -Force -Path public/assets/aistudio | Out-Null
Invoke-WebRequest -Uri "https://d2ufls9ug2ki79.cloudfront.net/uploaded/1797833337810-zippto_night_owl_v1.1.zip" -OutFile zippto_night_owl_v1.1.zip
Expand-Archive -Path zippto_night_owl_v1.1.zip -DestinationPath public/assets/aistudio -Force
```

Expected files inside `public/assets/aistudio/` (either plain names or AI Studio hashed suffixes are auto-resolved by `scripts/build_analytics.py`; you can also override the folder via `ZIPPTO_DATA_DIR=/path/to/csvs`):
- `orders.csv`
- `customers.csv`
- `stores.csv`
- `riders.csv`
- `experiment_assignment.csv`
- `cost_rider_by_hour.csv`
- `cost_sheet.json`

3. Run the Python ETL, validation assertions, SQLite verification of all 12 queries, and JSON generator (Python 3 stdlib only — no pip packages needed):

```bash
python3 scripts/build_analytics.py
```

## Executing the Standalone SQLite Queries

Load the raw CSV/JSON inputs into SQLite tables (`raw_orders`, `stores`, `experiment_assignment`, `cost_rider_by_hour`, `cost_sheet`), then run:

```bash
sqlite3 zippto.db < sql/01_cleaning_pipeline.sql
sqlite3 -header -column zippto.db < sql/06_all_12_answers.sql
```

You can also click **SQL Suite (.sql)** on the **CFO Memo & Reports** page to download both scripts combined into a single executable file.

## Checks & Build

```bash
npm run lint    # TypeScript check (tsc --noEmit)
npm run build   # Production Vite build
```

## Project Structure

- `scripts/explore_data.py` — initial schema and anomaly profiler
- `scripts/deep_check.py` — integrity, duplicate, timezone, and refund-link assertions
- `scripts/build_analytics.py` — reproducible Python ETL, validation assertions, `welch_diff_ci` + bootstrap spot-check, SQLite execution of all 12 queries, forecasting, and cube generator producing `src/data/zipptoAnalytics.json`
- `sql/01_cleaning_pipeline.sql` — executable SQLite schema, cleaning transforms, and indexed analytical tables
- `sql/06_all_12_answers.sql` — executable SQLite queries for all 12 business questions
- `src/components/pages/` — 9 interactive dashboard views (Overview, Unit Economics, 12 Questions & SQL, Experiment Results, Customer Behaviour, Data Quality, Demand Forecast, CFO Memo & Reports, Ask the Data — Rule-Based)
- `src/data/reportExports.ts` — one-click dynamic downloads for Executive Report (`.md` with CFO memo, formulas, DQ audit, experiment readout, AI verification log, and all 12 Q&A + SQL), standalone CFO Memo (`.md`), 12 Answers (`.md`), and combined SQLite suite (`.sql`)
