// Expected first-December KTC in nominal dollars. Each round has three bands of
// four preseason rookie ranks over 2021–25. No rookie points or discount here.
// Rebuild from reviewed aggregates with tools/fit_resale_picks.py.
const tiers = {
  "1qb": [445.196806, 292.383502, 224.148949, 139.733252, 129.821596, 94.296329, 83.548917, 83.548917, 79.493183, 41.262858, 41.262858, 29.777512, 16.064836, 15.454237, 8.449853],
  "sf": [478.892942, 376.295753, 241.276031, 220.388837, 126.455313, 102.470501, 70.045714, 70.045714, 70.045714, 37.666421, 28.2772, 28.2772, 28.2772, 14.035824, 14.035824],
};

export function pickExit(league, asset, season) {
  if ((league !== 'sf' && league !== '1qb') || asset?.p !== 'PICK' || asset.generic ||
      !Number.isInteger(season) || asset.season !== season || typeof asset.x !== 'string') return null;
  const slot = /^([1-5])\.(0[1-9]|1[0-2])$/.exec(asset.x);
  if (!slot || Number(slot[1]) !== asset.rd) return null;
  return tiers[league][(asset.rd - 1) * 3 + Math.floor((Number(slot[2]) - 1) / 4)];
}
