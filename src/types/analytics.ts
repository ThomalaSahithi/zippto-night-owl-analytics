export type PageId =
  | 'overview'
  | 'economics'
  | 'questions'
  | 'experiment'
  | 'customers'
  | 'quality'
  | 'forecast'
  | 'memo'
  | 'ask';

export type PeriodFilter = 'post_launch' | 'all_16w' | 'pre_launch' | string; // e.g. 'W9'..'W16'
export type BandFilter = 'all' | 'night' | 'day' | string; // e.g. '00-04 Night'
export type CityFilter = 'all' | 'Bengaluru' | 'Mumbai' | 'Gurugram' | 'Hyderabad';
export type ExpFilter = 'all' | 'free_delivery' | 'control';

export interface FilterState {
  city: CityFilter;
  period: PeriodFilter;
  band: BandFilter;
  expGroup: ExpFilter;
}

export interface CubeRow {
  w: number;
  c: string;
  hb: string;
  eg: string;
  n: number;
  o: number;
  ot: number;
  gmv: number;
  ref: number;
  disc: number;
  fee: number;
  rev: number;
  rid: number;
  pkg: number;
  st: number;
  rcnt: number;
  dmin: number;
  cm: number;
}

export interface HourlyCubeRow {
  w: number;
  h: number;
  c: string;
  eg: string;
  n: number;
  o: number;
  cm: number;
}

export interface DailyCubeRow {
  d: string;
  w: number;
  c: string;
  eg: string;
  day: number;
  night: number;
}

export interface DataQualityStep {
  step: string;
  issue: string;
  records_affected: number;
  action: string;
  records_remaining: number;
  severity: 'info' | 'warning' | 'critical';
}

export interface BusinessQuestion {
  num: number;
  question: string;
  answer: string;
  denominator: string;
  filters_used: string;
  sql: string;
  interpretation: string;
  raw_value?: number;
  ranked_cities?: Array<{
    rank: number;
    city: string;
    net_gmv: number;
    gmv: number;
    refunds: number;
    orders: number;
  }>;
}

export interface CityBreakevenRow {
  city: string;
  night_orders: number;
  night_stores: number;
  fixed_store_cost: number;
  store_cost_per_order: number;
  avg_net_revenue: number;
  avg_rider_cost: number;
  avg_pkg_cost: number;
  cm_per_order: number;
  total_cm: number;
  zero_order_nights: number;
  avg_orders_per_store_night: number;
  var_margin_per_order: number;
  breakeven_orders_per_store_night: number | null;
  gap_to_breakeven: number | null;
}

export interface StoreNightRow {
  store_id: string;
  city: string;
  night_orders: number;
  avg_orders_per_night: number;
  zero_order_nights: number;
  gmv: number;
  net_revenue: number;
  rider_cost: number;
  pkg_cost: number;
  fixed_store_cost: number;
  total_cm: number;
  cm_per_order: number;
  breakeven_orders_per_night: number | null;
  var_margin_per_order: number;
}

export interface ExperimentMetric {
  key: string;
  label: string;
  method: string;
  fmt: 'pct' | 'num3' | 'inr';
  control: number;
  treatment: number;
  diff: number;
  lift_pct: number | null;
  ci_low: number;
  ci_high: number;
  lift_ci_low: number | null;
  lift_ci_high: number | null;
  se: number;
  z_stat: number;
  p_value: number;
  significant_95: boolean;
  n_control: number;
  n_treatment: number;
}

export interface NoveltyWeekRow {
  week: number;
  week_label: string;
  week_since_launch: number;
  control_night_per_user: number;
  treatment_night_per_user: number;
  lift_pct: number;
  lift_ci_low: number;
  lift_ci_high: number;
  p_value: number;
  control_night_orders: number;
  treatment_night_orders: number;
  control_day_per_user: number;
  treatment_day_per_user: number;
  day_lift_pct: number;
  control_cm_per_user: number;
  treatment_cm_per_user: number;
  cm_diff: number;
  control_night_conv_pct: number;
  treatment_night_conv_pct: number;
}

export interface ZipptoAnalytics {
  meta: {
    raw_rows: number;
    clean_rows: number;
    delivered_all_16w: number;
    delivered_since_launch: number;
    night_orders_since_launch: number;
    day_orders_since_launch: number;
    cancelled_orders: number;
    refund_rows: number;
    dup_rows_removed: number;
    exact_raw_dups: number;
    disguised_dups: number;
    raw_utc_rows: number;
    raw_city_fixed: number;
    test_rows_removed: number;
    raw_test_rows: number;
    utc_flipped_to_night: number;
    utc_flipped_to_day: number;
    utc_shifted_date: number;
    date_range: string;
    launch_date: string;
    night_enabled_stores: number;
    total_stores: number;
    post_launch_nights: number;
    total_store_nights: number;
    zero_order_store_nights: number;
    fixed_night_store_cost_total: number;
    cost_sheet: {
      gross_margin_on_goods: number;
      packaging_cost_per_order: number;
      night_store_cost_per_store_per_night_inr: number;
      notes: string;
    };
    rider_cost_by_hour: Record<string, number>;
    night_stores_by_city: Record<string, number>;
    assigned_users_total: number;
    assigned_control: number;
    assigned_treatment: number;
    refunds_diff_band: number;
    night_var_cm_per_order: number;
    night_cm_per_order: number;
    night_cm_total: number;
    day_cm_per_order: number;
    day_cm_total: number;
    night_refund_rate_pct: number;
    day_refund_rate_pct: number;
    night_cm_ex_refund: number;
    day_cm_ex_refund: number;
    night_on_time_pct: number;
    day_on_time_pct: number;
    night_aov: number;
    day_aov: number;
    night_net_rev_po: number;
    day_net_rev_po: number;
    night_rider_po: number;
    day_rider_po: number;
    night_store_po: number;
  };
  data_quality: {
    steps: DataQualityStep[];
    city_spellings: Array<{
      canonical: string;
      variants: Array<{ raw: string; count: number }>;
    }>;
    dup_by_status: Record<string, number>;
    sample_issues: {
      duplicates: Array<Record<string, string | number>>;
      utc_shifts: Array<Record<string, string | number>>;
      city_variants: Array<Record<string, string | number>>;
      test_orders: Array<Record<string, string | number>>;
      refund_links: Array<Record<string, string | number>>;
    };
    zero_order_store_nights_list: Array<{ store_id: string; city: string; date: string }>;
  };
  questions_12: BusinessQuestion[];
  city_breakeven: CityBreakevenRow[];
  store_night_summary: StoreNightRow[];
  experiment: {
    srm: {
      control: number;
      treatment: number;
      total: number;
      treatment_pct: number;
      control_pct: number;
      chi2: number;
      p_value: number;
      pass: boolean;
    };
    city_balance: {
      rows: Array<{
        city: string;
        control: number;
        treatment: number;
        treatment_share_pct: number;
        control_share_pct: number;
      }>;
      chi2: number;
      p_value: number;
      pass: boolean;
    };
    pre_balance: {
      orders_per_user: ExperimentMetric;
      gmv_per_user: ExperimentMetric;
      conversion: ExperimentMetric;
    };
    metrics: ExperimentMetric[];
    novelty_weekly: NoveltyWeekRow[];
    by_city: Array<{
      city: string;
      n_control: number;
      n_treatment: number;
      ctrl_night_per_user: number;
      trt_night_per_user: number;
      lift_pct: number;
      ci_low: number;
      ci_high: number;
      p_value: number;
      cm_diff_per_user: number;
    }>;
    bootstrap_check?: {
      metric: string;
      method: string;
      ci_low: number;
      ci_high: number;
      n_boot: number;
      seed: number;
    };
  };
  customers: {
    night_buyers: number;
    night_repeat_buyers: number;
    night_repeat_rate_pct: number;
    freq_buckets: Array<{ bucket: string; customers: number; pct: number }>;
    cohort_matrix: Array<{
      cohort_week: string;
      cohort_size: number;
      retention: Array<{ offset: number; week: string; customers: number; pct: number }>;
    }>;
    segments: Array<{
      segment: string;
      customers: number;
      post_day_orders_per_cust: number;
      post_day_gmv_per_cust: number;
      post_night_orders_per_cust: number;
      post_total_orders_per_cust: number;
      post_total_gmv_per_cust: number;
      post_active_day_weeks: number;
      pre_day_orders_per_cust: number;
      pre_day_gmv_per_cust: number;
      day_repeat_rate_pct: number;
    }>;
    did_day_orders: {
      night_users_change: number;
      day_only_change: number;
    };
  };
  forecast: {
    slope_per_day: number;
    slope_per_week: number;
    residual_std: number;
    validation: {
      train_window: string;
      test_window: string;
      mae: number;
      rmse: number;
      mape: number;
      naive_mae: number;
      naive_mape: number;
      holdout_rows: Array<{ date: string; actual: number; predicted: number }>;
    };
    dow_effects: Array<{ dow: string; effect: number }>;
    daily: Array<{
      date: string;
      week: string;
      dow: string;
      actual: number | null;
      fitted: number | null;
      is_forecast: boolean;
      forecast: number | null;
      lo80: number | null;
      hi80: number | null;
      lo95: number | null;
      hi95: number | null;
    }>;
    weekly: Array<{
      week: string;
      label: string;
      is_forecast: boolean;
      actual: number | null;
      forecast: number | null;
      lo80: number | null;
      hi80: number | null;
      lo95: number | null;
      hi95: number | null;
    }>;
  };
  daily_trend: Array<{
    date: string;
    week: number;
    day_orders: number;
    night_orders: number;
    total_orders: number;
    gmv: number;
    net_gmv: number;
  }>;
  daily_cube: DailyCubeRow[];
  cube: CubeRow[];
  hourly_cube: HourlyCubeRow[];
}

export interface AggregatedMetrics {
  orders: number;
  onTime: number;
  onTimePct: number;
  avgMinutes: number;
  gmv: number;
  netGmv: number;
  refunds: number;
  refundRatePct: number;
  refundCount: number;
  discounts: number;
  deliveryFees: number;
  netRevenue: number;
  riderCost: number;
  pkgCost: number;
  storeNightCost: number;
  cm: number;
  cmPerOrder: number;
  cmMarginPct: number;
  aov: number;
  cmRefundAdj: number;
  cmRefundAdjPerOrder: number;
}
