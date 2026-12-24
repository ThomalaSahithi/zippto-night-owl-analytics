# Zippto Night Owl — Are Late-Night Orders Making or Losing Money?

End-to-end profitability, unit economics, A/B experiment, cohort behavior, forecasting, and SQL validation dashboard evaluating Zippto's midnight-to-4 AM grocery delivery service (**Night Owl**) across 4 Indian cities (`3 Aug – 22 Nov 2026 IST`, launch `28 Sep 2026 00:00 IST`).

## 1. Key Findings & Business Recommendation

- **Decision: MODIFY (Do Not Shut Down — Do Not Subsidize)**
  - Keep Night Owl live, **end the blanket ₹25 free-delivery waiver**, and **consolidate Gurugram and Hyderabad** from 4 night-enabled stores to 2 hub stores per city (saving `₹10,30,400` per 8 weeks / `₹1,28,800` per week in fixed night store cost).
- **Data Cleaning Summary (`zippto_night_owl_v1.1`):**
  - `340,249` raw rows → `102,224` UTC rows converted to IST (`+05:30`) → `102,359` city spelling fixes (13 variants → 4 canonical cities) → `3,702` duplicate `order_id`s removed (`1,133` exact + `2,569` disguised) → `900` unique QA test orders removed → `10,005` refund rows linked 1-to-1 to delivered orders → `8,661` cancelled orders excluded → **`316,981` cleaned delivered orders** (`173,726` since launch: `29,343` night / `144,383` day).
- **Unit Economics Formulas (Since Launch, W9–W16):**
  - **Primary (official `cost_sheet.json`):** `Net Revenue = 22% × (GMV − discount) + delivery fee`; `Contribution Margin = Net Revenue − rider cost − ₹7 packaging − ₹2,300/store-night` (allocated across all `896` store-nights, including zero-order nights).
  - **Refund-adjusted sensitivity (dashboard toggle):** `Net Revenue_adj = 22% × (GMV − refunds − discount) + delivery fee`.
  - **Night (`00:00–03:59 IST`):** `29,343` orders (`16.89%`), AOV `₹475.08`, **CM/order `−₹21.52`** (`−₹6,31,513` total; refund-adjusted `−₹24.36`), on-time `80.31%`, refund rate `2.72%`.
  - **Day (`04:00–23:59 IST`):** `144,383` orders (`83.11%`), AOV `₹575.30`, **CM/order `+₹97.17`** (`+₹1,40,30,314` total; refund-adjusted `+₹94.88`), on-time `66.58%`, refund rate `1.81%`.
  - **City Profitability at Full Fee (Control arm paying ₹25):** Bengaluru **`+₹10.58/order`**, Mumbai **`+₹4.31/order`**, Gurugram `−₹37.14/order`, Hyderabad `−₹38.24/order`.
- **Habit & Spillover:** `85.72%` night repeat rate (`7,687 / 8,968` night buyers placed 2+ night orders in 8 weeks). No significant daytime order spillover from free delivery (`+0.95%`, `p = 0.275`).

## 2. Experiment Methodology & Limitations

- **Design:** Customer-level randomized controlled trial across `42,000` assigned users (`21,098` free delivery vs `20,902` control), analyzed by **Intention-to-Treat (ITT)** over Weeks 9–16 (`28 Sep – 22 Nov 2026 IST`).
- **Randomization & Compliance:** SRM `χ² = 0.9147, p = 0.3389` (PASS); city balance `χ² = 2.4062, p = 0.4953` (PASS); pre-experiment orders/user diff `−0.0066, p = 0.826` (PASS); 100% delivery-fee compliance (`₹25.00` control vs `₹0.00` free delivery).
- **Headline ITT Results:**
  - Night orders/assigned user: `0.7467` vs `0.6501` (**`+14.85%`, `p < 0.0001`**).
  - Contribution margin/assigned user: **`−₹14.16` (`−4.34%`, `p < 0.0001`)**.
  - **Novelty decay:** Weekly lift fell from **`+36.57%` (W9)** → `+27.19%` (W10) → `+12.05%` (W11) → **`−0.03%` (W16)** (`95% CI [-7.5%, 7.4%]`).
- **Statistical Inference:** Analytical Welch two-sample z/normal SEs (`welch_diff_ci`) for user-level means, two-proportion z-tests for rates, and user-clustered delta-method SEs for ratio metrics (AOV, CM/order). Cross-checked on the primary metric with **1,000 genuine seeded exact resampling-with-replacement bootstrap draws** (`random.Random(42).choices`, zero Gaussian approximation): **Bootstrap 95% CI `[0.0676, 0.1250]`** vs **Welch 95% CI `[0.0670, 0.1262]`**.
- **Limitations:** The 56-day post-launch window cannot prove 6–12 month LTV or acquisition payback. Demand forecasts (linear trend + day-of-week slope `−7.4 orders/week`, holdout MAPE `4.61%` vs naive lag-7 `3.47%`) reflect steep W9–W11 novelty decay and should not be extrapolated indefinitely. Observational day/night cohort comparisons are correlational; only the free-delivery arm comparison is causal. Full-fee city scenarios assume constant volume (lower bound).

## 3. Dashboard Features & Filter Scope

All 8 dashboard pages run client-side from precomputed `src/data/zipptoAnalytics.json` with **no login and no external API keys required**. The Overview page opens directly with the competition **Problem Statement**.

| Page | Filters Applied? | Scope Explanation |
| --- | --- | --- |
| **Executive Overview** | Yes (All 4) | Problem Statement, executive verdict, and city, period/week, hour band & experiment group filters dynamically slicing KPIs, charts & trends |
| **Unit Economics** | Yes (All 4) | Filtered CM waterfall, hourly economics, store-level table & refund-adjusted CM toggle |
| **Experiment Results** | Yes (City, Week, Group) | Default shows full ITT readout; city shows exact precomputed ITT CI/p-value + weekly series; week slices `novelty_weekly`; single-arm shows descriptive metrics only (explaining why lift/CI require both arms) |
| **Customer Behaviour** | Yes (City, Period) | Updates customer-base KPIs and weekly orders/customer chart; highlights selected cohort week; keeps repeat rate & cohorts on the official 42,000-customer baseline with an explicit explanation |
| **Demand Forecast** | Yes (City, Week/Date Range) | Dynamically refits OLS trend + day-of-week model, 80%/95% PIs & holdout backtest on the selected city's historical night orders (`daily_cube`), with honest caveats for `< 14`-day windows |
| **Ask the Data (Rules)** | Partial | Deterministic rule-based assistant (no LLM/API key); ad-hoc slice queries use active filters while curated answers print their own explicit scope |
| **12 Questions & SQL** | No (Full dataset) | Official answers and SQLite SQL matching `sql/06_all_12_answers.sql` |
| **Data Quality Audit** | No (Full dataset) | Complete raw-to-clean row lineage across all `340,249` raw rows |

## 4. Final PDF Report (Standalone Submission File)

A standalone multi-page PDF report containing the 1-page CFO Decision Memo, Data Quality & ETL Audit, Unit Economics, Experiment Readout, Customer Behaviour, Demand Forecast, AI Judgment log, and all 12 verified Business Questions + SQLite SQL is kept separately in the repository for the competition submission (not linked in the live dashboard UI):

- **Repository path:** `public/reports/zippto_night_owl_final_report.pdf`
- **Contents (5 pages):** 1-page CFO Decision Memo, Data Quality Audit + City Variants, Experiment Readout (including bootstrap check & W9–W16 novelty table), Customer Behaviour + Forecast + AI Judgment & Mistakes Caught, and all 12 Business Questions + verified SQLite queries.
- **Regenerate from JSON (Python 3 stdlib only):**
  ```bash
  python3 scripts/generate_pdf_report.py
  ```

## 5. Installation & Local Development (`npm`)

This repository uses **`npm`** as its single package manager with `package-lock.json` committed for reproducible installs. No `.env` file or API key is needed to run the dashboard.

```bash
npm ci          # Clean, lockfile-exact install
npm run dev     # Start local Vite dev server (http://localhost:3000)
```

### Verification Commands

```bash
npm run lint    # TypeScript type-check (tsc --noEmit)
npm run build   # Production build into dist/
npm run preview # Preview the production dist/ bundle locally
```

## 6. Dataset Setup & SQL Validation

Raw CSV/JSON source files are **excluded from Git** via `.gitignore` (`public/assets/aistudio/`). Only the aggregated analytical summary (`src/data/zipptoAnalytics.json`) and final report PDF are committed, keeping the repository lightweight and avoiding redistributing raw source data.

### Download & Extract Raw Dataset (Only Needed for ETL / SQL Validation)

Download the competition dataset only if permitted by the dataset's sharing terms:
`https://d2ufls9ug2ki79.cloudfront.net/uploaded/1797833337810-zippto_night_owl_v1.1.zip`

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

Required files inside `public/assets/aistudio/` (or override location with `ZIPPTO_DATA_DIR=/path/to/csvs`):
- `orders.csv` *(required by `validate_sql.py` & `build_analytics.py`)*
- `stores.csv` *(required by `validate_sql.py` & `build_analytics.py`)*
- `experiment_assignment.csv` *(required by `validate_sql.py` & `build_analytics.py`)*
- `cost_rider_by_hour.csv` *(required by `validate_sql.py` & `build_analytics.py`)*
- `cost_sheet.json` *(required by `validate_sql.py` & `build_analytics.py`)*
- `customers.csv` *(required by `build_analytics.py`)*
- `riders.csv` *(required by `build_analytics.py`)*

### Run Python ETL & Standalone SQLite Validator (Python 3 stdlib only)

```bash
python3 scripts/build_analytics.py      # Rebuilds src/data/zipptoAnalytics.json + SQL files
python3 scripts/validate_sql.py         # Executes sql/01_cleaning_pipeline.sql + sql/06_all_12_answers.sql verbatim against SQLite; exits non-zero on FAIL or missing data
python3 scripts/generate_pdf_report.py  # Rebuilds public/reports/zippto_night_owl_final_report.pdf
```

The validator prints `[PASS]`/`[FAIL]` for each of Q01–Q12 plus `store_nights` reconciliation (`896` store-nights, `0` empty, `INR 2,060,800.00`), and exits with code `1` if any check fails or raw files are missing.

## 7. Deploying to Vercel

This project is a pure static Vite + React SPA (`vercel.json` included): no backend server, database, or environment variables are required.

1. Push the repository to GitHub (keep it private until your final review is complete).
2. In Vercel, click **Add New → Project** and import `ThomalaSahithi/zippto-night-owl-analytics`.
3. Vercel automatically detects `vercel.json`:
   - **Framework Preset:** `Vite`
   - **Install Command:** `npm ci`
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
   - **Environment Variables:** None required.
4. Click **Deploy**. Static files (including `/reports/zippto_night_owl_final_report.pdf`) are served directly, and unknown paths fall back to `/index.html`.
5. After deployment, verify in an incognito browser window that all 8 pages load with no login, the Problem Statement displays on Overview, and interactive filters update Overview, Unit Economics, Experiment Results, Customer Behaviour, Demand Forecast, and Ask the Data cleanly.

## 8. Project Structure

```text
├── public/
│   └── reports/
│       └── zippto_night_owl_final_report.pdf   # Final 5-page executive & SQL report PDF
├── scripts/
│   ├── explore_data.py                         # Initial schema & anomaly profiler
│   ├── deep_check.py                           # Integrity, dedup, UTC, discount & refund checks
│   ├── build_analytics.py                      # Reproducible ETL, Welch SEs, exact bootstrap, forecast & cube builder
│   ├── validate_sql.py                         # Standalone SQLite validator for submitted SQL files
│   └── generate_pdf_report.py                  # Pure-Python PDF generator (zero pip dependencies)
├── sql/
│   ├── 01_cleaning_pipeline.sql                # Executable SQLite cleaning & analytical table pipeline
│   └── 06_all_12_answers.sql                   # Executable SQLite queries for all 12 business questions
├── src/
│   ├── App.tsx                                 # App shell, navigation & explicit filter-scope banner
│   ├── components/                             # Sidebar, FilterBar, KpiCard, ChartTooltip, ErrorBoundary
│   │   └── pages/                              # All 9 dashboard views
│   ├── data/
│   │   ├── zipptoAnalytics.json                # Precomputed verified analytics & filter cube
│   │   └── reportExports.ts                    # Dynamic Markdown & combined SQL exports
│   ├── types/analytics.ts                      # TypeScript interfaces
│   └── utils/dataEngine.ts                     # Client-side filtering, aggregation & formatting helpers
├── .env.example                                # Placeholder template only (no real keys needed)
├── package.json                                # npm scripts & dependencies
├── package-lock.json                           # Committed lockfile for reproducible npm ci
├── vercel.json                                 # Vercel SPA build & rewrite configuration
└── vite.config.ts                              # Vite build config
```

## 9. Security & Data-Sharing Notes

- No API keys, credentials, or personal information are hardcoded in the repository.
- `.env*` files (except placeholder `.env.example`) and raw dataset files under `public/assets/aistudio/` are excluded via `.gitignore`.
- The **Ask the Data** tab runs strictly on local keyword rules over `src/data/zipptoAnalytics.json` with zero external network or LLM calls.
