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

// At a $25 opening quote, retain each position's intercept and age slope.
// The shared slopes use current full price and first-year allocation.
// BEGIN fit_resale.py --lower
const lowAnchors = {
  '1qb': { // 1246 player-seasons
    shared: [0.159532992, -0.06034423],
    QB: [26.154518483, -7.661494705],
    RB: [15.138136817, -2.73711044],
    TE: [21.965192828, -7.345670712],
    WR: [21.396716689, -8.477591644],
  },
  'sf': { // 1275 player-seasons
    shared: [0.057588464, 0.335274891],
    QB: [16.44460066, -2.105486311],
    RB: [10.22369232, -2.255838212],
    TE: [20.741062146, -7.76861935],
    WR: [18.258491138, -6.432444153],
  },
};
// END fit_resale.py --lower

// A monotone rational quadratic between two values, 25 dollars apart.
// Matching the endpoint slopes avoids price jumps and kinks at $25 and $50.
function segment(t, start, end, left, right) {
  const height = end - start;
  if (height <= 0) return start;
  const slope = height / 25, mix = t * (1 - t);
  return start + height * (slope * t * t + left * mix) /
    (slope * (t * t + (1 - t) ** 2) + (left + right) * mix);
}

function lowExit(fit, pos, market, age, price, year, cap, slope) {
  if (cap <= 0) return 0;
  const [base, years] = fit[pos];
  const [full, first] = fit.shared;
  const local = Math.max(0, base + years * age + full * price + first * year);
  // Split the $25 estimate between carrying the quote and the low-price fit.
  // A smooth minimum keeps it below the $50 forecast even for thin markets.
  const target = (25 + local) / 2;
  // Leave room for a smooth final slope when the $50 estimate is tiny.
  const ceiling = cap * .95;
  const lo = Math.min(target, ceiling), hi = Math.max(target, ceiling);
  const mid = lo / (1 + (lo / hi) ** 4) ** .25;
  const middleSlope = 2 * mid / 25 * (1 - mid / cap); // harmonic mean of both secants
  return market <= 25 ? segment(market / 25, 0, mid, 1, middleSlope)
    : segment((market - 25) / 25, mid, cap, middleSlope, Math.max(0, slope));
}

// Nominal dollars at sale. The trade evaluator discounts once. Market is
// priceCheck(pool, asset).nfl. The regular fit is unchanged at $50 and above.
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
  const value = Math.max(50, market);
  const regular = base + quote * value + years * age + interaction * age * value +
    full * price + first * asset.t[0] * 37;
  const estimate = market >= 50 ? regular : lowExit(lowAnchors[league], asset.p, market,
    age, price, asset.t[0] * 37, regular, quote + interaction * age);
  return Number.isFinite(estimate) ? Math.max(0, estimate) : null;
}

// Mean absolute error on a price-matched pair’s discounted resale difference,
// averaged over 2022–24 entry years. This is a scale for context, not a bound.
export function spreadError(league, a, b) {
  const errors = fits[league]?.errors;
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== 2 || b.length !== 2) return null;
  return errors?.[a < b ? a + b : b + a] ?? null;
}
