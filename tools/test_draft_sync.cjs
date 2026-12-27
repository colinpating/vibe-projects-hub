// No browser or private input required. Exercise the shipped runtime check with stale copies.
const assert = require('node:assert/strict');
(async () => {
  const { verifyDraft } = await import('../dynasty/draft-sync.mjs');
  for (const league of ['sf', '1qb']) {
    const board = require('../nfl-prospect-model/board-' + league + '.json');
    const prices = require('../ktc-redux/values-' + league + '.json');
    await verifyDraft(board, prices);
    const reversed = structuredClone(board);
    reversed.rankings.reverse();
    await verifyDraft(reversed, prices);
    for (const damage of [
      b => b.rankings[0].nfl++,
      b => b.rankings.at(-1).value += 0.01,
      b => b.rankings.pop(),
      b => b.board.reverse(),
      b => b.season++,
      (_, p) => p.slots[1] += 0.01,
      (_, p) => delete p.draftSync,
      (_, p) => p.league = 'other',
    ]) {
      const a = structuredClone(board), b = structuredClone(prices);
      damage(a,b);
      await assert.rejects(verifyDraft(a,b), /draft release|different releases/);
    }
  }
  console.log('Both boards match. Rejected 16 stale or incomplete draft releases.');
})().catch(e => { console.error(e); process.exit(1); });
