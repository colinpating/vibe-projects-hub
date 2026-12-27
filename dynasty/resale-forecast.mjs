// Resale only. December 2020–24 opening boards, next December KTC in player-only
// dollars through 2025. Keep this estimate out of model prices and lineup scores.
// Rows by position are intercept, market slope and age slope. Shared slopes are
// market × age, lifetime price and first-year allocation. All inputs are dollars.
// BEGIN fit_resale.py
const fits = {
  '1qb': { // 802 player-seasons
    shared: [-0.18430041543, 0.19483130885, 0.31928226117],
    rows: {
      QB: [12.10034209769, 0.50755349309, -6.24775459174],
      RB: [12.3023989402, 0.32052611466, -16.44735049233],
      TE: [-0.65249153097, 0.48918366518, 25.50103752784],
      WR: [11.11644280045, 0.5037637814, -8.46863749794],
    },
    errors: {"QBQB": 95.8, "QBRB": 83.92, "QBTE": 77.19, "QBWR": 78.17, "RBRB": 72.89, "RBTE": 78.96, "RBWR": 73.56, "TETE": 54.79, "TEWR": 63.42, "WRWR": 69.47},
  },
  'sf': { // 886 player-seasons
    shared: [-0.17790351016, 0.25619793616, 0.13969160616],
    rows: {
      QB: [3.53747177695, 0.62258870646, -3.74072117426],
      RB: [5.5557086333, 0.34498538119, -20.86375125152],
      TE: [-9.38706872635, 0.48400378034, 23.79186763482],
      WR: [-6.91963589846, 0.56244052773, -9.80495242336],
    },
    errors: {"QBQB": 141.75, "QBRB": 107.36, "QBTE": 92.13, "QBWR": 117.59, "RBRB": 90.05, "RBTE": 79.3, "RBWR": 82.54, "TETE": 72.02, "TEWR": 69.32, "WRWR": 76.57},
  },
};
// END fit_resale.py

// Nominal dollars at sale. The trade evaluator discounts once. Market is
// priceCheck(pool, asset).nfl. Values below $50 extrapolate beyond the fit.
export function forecastExit(league, asset, market) {
  const fit = fits[league];
  const row = fit?.rows?.[asset?.p];
  if (!Array.isArray(row) || !Number.isFinite(market) || market <= 0 ||
      !Number.isFinite(asset.age) || asset.age <= 0 || asset.extra ||
      !Array.isArray(asset.t) || asset.t.length !== 5 || !asset.t.every(Number.isFinite)) return null;
  // Desk reports age in December. The historical panel uses age in September.
  const age = Math.min(2.5, Math.max(-1.5, (asset.age - 0.25 - 25) / 5));
  const price = Math.round(asset.t.reduce((s, v) => s + v, 0) * 3700) / 100;
  const [base, quote, years] = row;
  const [interaction, full, first] = fit.shared;
  const estimate = base + quote * market + years * age + interaction * age * market +
    full * price + first * asset.t[0] * 37;
  return Number.isFinite(estimate) ? Math.max(0, estimate) : null;
}

// Mean absolute error on a price-matched pair’s discounted resale difference,
// averaged over 2022–24 entry years. This is a scale for context, not a bound.
export function spreadError(league, a, b) {
  const errors = fits[league]?.errors;
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== 2 || b.length !== 2) return null;
  return errors?.[a < b ? a + b : b + a] ?? null;
}
