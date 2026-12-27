// MaxPF's copy_redux.py seals the exact NFL projections, league prices, rookie order and slot curve.
// A deploy between two fetches can mix releases even after both have passed CI.
export async function verifyDraft(board, prices) {
  if (!board.rankings?.length || !board.board?.length || prices.slots?.length !== 60 ||
      !prices.draftSync || prices.league !== board.league) throw Error('Incomplete draft release');
  const players = board.rankings.map(r => [r.n, r.p, Math.round(r.nfl * 1000), Math.round(r.value * 10000)]);
  const cmp = (a, b) => a < b ? -1 : a > b ? 1 : 0;
  players.sort((a, b) => cmp(a[0], b[0]) || cmp(a[1], b[1]));
  const payload = [board.season, players, board.board.map(r => r.slice(0, 2)), prices.slots.map(v => Math.round(v * 100))];
  const input = new TextEncoder().encode(JSON.stringify(payload));
  const bytes = await crypto.subtle.digest('SHA-256', input);
  const hex = Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('');
  if (hex !== prices.draftSync) throw Error('Draft board and pick prices are from different releases');
}
