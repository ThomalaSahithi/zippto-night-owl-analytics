# Zippto Night Owl — Executive Profitability & Growth Analytics

End-to-end analytics dashboard evaluating whether Zippto's midnight-to-4 AM delivery service (**Night Owl**) makes or loses money, whether the randomized free-delivery experiment creates durable value, and what management should do next.

## Key Verified Findings (zippto_night_owl_v1.1)

- **Decision: MODIFY** — Keep Night Owl live, **end the blanket ₹25 free-delivery waiver**, and **consolidate Gurugram & Hyderabad** from 4 night-enabled stores to 2 hub stores per city.
- **Data Cleaning:** `340,249` raw rows → `316,981` cleaned delivered orders (`102,224` UTC rows converted to IST, `102,359` city spelling variants normalized, `3,702` duplicate `order_id`s removed, `900` unique QA test orders excluded, `10,005` refund rows linked 1-to-1).
- **Unit Economics (since launch, 28 Sep – 22 Nov 2026 IST):**
  - **Night (00:00–03:59 IST):** `29,343` orders (`16.89%`), AOV `₹475.08`, **CM/order `−₹21.52`** (`−₹631,513` total).
  - **Day (04:00–23:59 IST):** `144,383` orders (`83.11%`), AOV `₹575.30`, **CM/order `+₹97.17`** (`+₹14.03M` total).
  - **City Profitability Flip (Control arm paying ₹25 fee):** Bengaluru **`+₹10.58/order`**, Mumbai **`+₹4.31/order`**, Gurugram `−₹37.14/order`, Hyderabad `−₹38.24/order`.
- **Experiment (ITT, n = 42,000 assigned users):**
  - Pooled 8-week lift: `+14.85%` night orders/user (`p < 0.0001`), **CM/user `−₹14.16` (`−4.34%`, `p < 0.0001`)**.
  - **Novelty decay:** `+36.57%` (W9) → `+27.19%` (W10) → `+12.05%` (W11) → **`−0.03%` (W16)**.
- **Habit & Retention:** `85.72%` night repeat rate (`7,687 / 8,968`), with no significant daytime order spillover (`+0.95%`, `p = 0.275`).

## Reproduce Pipeline & Run Dashboard

```bash
# 1. Re-run Python ETL, SQLite verification, statistical tests & forecast cube
python3 scripts/build_analytics.py

# 2. Install dependencies & run the interactive executive dashboard
npm install
npm run dev
```

## Project Structure

- `scripts/explore_data.py` — initial schema and anomaly profiler
- `scripts/deep_check.py` — integrity, duplicate, timezone, and refund-link assertions
- `scripts/build_analytics.py` — full ETL, SQLite SQL verification, ITT statistics, cohort analysis, and forecasting generator producing `src/data/zipptoAnalytics.json` (auto-resolves both hashed and plain CSV/JSON dataset filenames)
- `sql/01_cleaning_pipeline.sql` & `sql/06_all_12_answers.sql` — standalone reproducible SQLite queries for the cleaning pipeline and all 12 business questions
- `src/components/pages/` — 9 interactive dashboard views (Overview, Unit Economics, 12 Questions & SQL, Experiment Results, Customer Behaviour, Data Quality, Demand Forecast, CFO Memo & Reports, Ask the Data)
- `src/data/reportExports.ts` — one-click dynamic downloads for Markdown reports, CFO memo, and reproducible SQL suite
