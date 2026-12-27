import plays, { season as forecastSeason } from './resale-play-data.mjs';

// t[0] includes a share of later production. A sale replaces that production.
// Require the entire published price path to match before using this estimate.
export function annualPlay(league, asset, evidence, season) {
  if (season !== forecastSeason || !asset || !evidence || !Object.hasOwn(plays, league) ||
      asset.p !== evidence.p || asset.o !== evidence.o || asset.n !== evidence.n ||
      !Array.isArray(asset.t) || asset.t.length !== 5) return null;
  const row = plays[league][asset.p + ' ' + asset.n];
  if (!row || !row[0].every((n, i) => Number.isFinite(asset.t[i]) && n === Math.round(asset.t[i] * 100))) return null;
  return Number.isFinite(row[1]) && row[1] >= 0 ? row[1] : null;
}
