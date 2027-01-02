// Use the verified board for current prices. During the Tuesday roster gap,
// show only the saved simulation and its explicitly labeled historical dollars.
import { seasonData } from './season-data.mjs';
import { slotName } from './draft.mjs';

const rightId = (p) => p.round + '-' + p.origin;
const odds = (x) => x == null ? '—' : x === 1 ? '100%' : x >= .995 ? '&gt;99%' :
  x > 0 && x < .005 ? '&lt;1%' : Math.round(x * 100) + '%';
const change = (x) => x == null ? '—' : Math.abs(x) < .0015 ? '≈0' : sign(x * 100, 2) + ' pp';
const column = (model) => model.paired ? 'Draft $' : 'Run $';
const switchLink = (id, label, on) =>
  '<a href="#draft/odds/' + id + '"' + (on ? ' aria-current="page"' : '') + '>' + label + '</a>';

function priced(rows, model) {
  return rows.map(r => {
    if (!model.paired) return { ...r, dollars: r.model_title == null ? null : r.model_title * 3700, index: -1 };
    const i = model.rook.findIndex(p => p.n === r.player && p.p === r.pos);
    return { ...r, dollars: model.rook[i]?.value, index: i };
  }).sort((a, b) => (b.dollars ?? -1) - (a.dollars ?? -1));
}
function player(r) {
  const text = esc(r.player);
  return (r.index < 0 ? text : action(text, 'rookie:' + r.index, 'text')) + '<small>' + esc(r.pos) + '</small>';
}
function fit(model) {
  const f = model.forecast?.for_me;
  if (!f?.rows?.length) return hint('Rookie effects are unavailable for this run. ' + link('league/about', 'Run details'));
  const rows = priced(f.rows, model);
  // MaxPF tools/publish.py caps rookie_adds at 2,000 matched seasons.
  const simulations = Math.min(model.snapshot.sims, 2000);
  return head('One rookie on your roster', link('league', 'Team odds')) +
    hint('With no rookies in the league, your team projects to ' + pct(f.title0) + ' title odds and ' +
      val(f.maxpf0, 1) + ' MaxPF. Each row adds just that player for ' + (model.snapshot.season + 1) + '.') +
    hint('Each comparison uses the same ' + num(simulations) + ' simulated seasons. A 0.30 percentage point change ' +
      'is just ' + num(.003 * simulations) + ' titles and may be noise. Changes under 0.15 pp show as ≈0. ' +
      'Players at the same position and NFL pick range can tie.') +
    '<div class="gridRoll" role="region" tabindex="0" aria-label="Rookie effects on my roster">' +
    table(['Player', column(model), 'Title Δ', 'MaxPF Δ', 'Consensus', 'NFL pick'],
      rows.map(r => row([player(r), price(r.dollars), change(r.title), r.maxpf == null ? '—' : sign(r.maxpf),
        r.board ?? '—', r.nfl_pick == null ? '—' : Math.round(r.nfl_pick)])), 'roster-fit') +
    '</div>' + hint('Consensus and projected NFL picks are from the simulation. A dash means no estimate.');
}
function tradeBack(p) {
  // The unconditional simulation (fav_later) answers a different question.
  const steps = [2, 4].filter(d => p.fav_if_available?.[d]?.n > 0 && Number.isFinite(p.fav_if_available[d].p));
  if (!steps.length) return '';
  return head('If you trade back') +
    hint('When ' + esc(p.fav) + ' reaches your pick, how often is he still available after other teams pick?') +
    '<div class="trade-back">' + steps.map(d => {
      const { p: probability, n } = p.fav_if_available[d];
      return '<div><strong>' + odds(probability) + '</strong> after ' + d + ' picks' +
        '<small>Based on ' + num(n) + ' drafts</small></div>';
    }).join('') + '</div>' +
    hint('Earlier picks stay fixed. The manager taking your pick and those picking next follow public rankings with some variation.');
}
function atPick(model, id) {
  const board = model.snapshot.now.board;
  const rights = model.season.picks;
  if (!rights.length) return hint('You have no picks in this draft. ' + link('draft/practice', 'Practice any slot'));
  const picks = board?.picks;
  if (model.snapshot.now.board_error || board?.season !== model.season.season + 1 ||
      !board.n || !Array.isArray(picks) || picks.length !== rights.length ||
      !rights.every(r => r.from === model.snapshot.teams[r.origin] &&
        picks.filter(p => p.round === r.round && p.from === r.from).length === 1))
    return hint('Pick simulations are unavailable for these rights. ' + link('league/order', 'Check draft order'));
  const chosen = rights.find(r => rightId(r) === id) || rights[0];
  const moved = /^\d+-\d+$/.test(id) && id !== rightId(chosen);
  const p = picks.find(p => p.round === chosen.round && p.from === chosen.from);
  if (!p?.rows?.length) return hint('No candidates in this simulation.');
  const label = r => slotName(Math.round((r.round - 1) * model.snapshot.teams.length + r.exp)) + (r.fixed ? '' : '*');
  const slot = Math.round((chosen.round - 1) * model.snapshot.teams.length + chosen.exp);
  const rows = priced(p.rows, model);
  const reach = r => '<span class="reach">' + odds(r.avail) +
    '<i style="width:' + Math.round(100 * r.avail) + '%"></i></span>';
  return head('Who reaches my pick?', model.paired ? link('draft/practice/' + slot, 'Practice ' + slotName(slot)) : '') +
    (moved ? hint('That pick is no longer yours. Showing your first pick.') : '') +
    '<div class="odds-rights">' + rights.map(r => switchLink(rightId(r), label(r), r === chosen)).join('') + '</div>' +
    hint((chosen.own ? 'Your own pick' : 'From ' + esc(chosen.from)) +
      (chosen.fixed ? ' · Fixed' : ' · * Projected · Middle 80% from ' + esc(p.range[0]) + ' to ' + esc(p.range[1]))) +
    '<p class="odds-lead"><b>' + esc(p.fav) + '</b> was your pick in <b>' + odds(p.fav_share) +
      '</b> of ' + num(board.n) + ' simulated drafts.</p>' +
    table(['Player', column(model), 'Available', 'Selected'], rows.map(r =>
      row([player(r), price(r.dollars), reach(r), odds(r.took)])), 'at-pick') +
    hint('Available means still on the board. Selected means your team drafted him, across all simulations. ' +
      'Your team took the highest price available at the time of the run. The list shows up to eight candidates who reached this pick at least 5% of the time.') +
    tradeBack(p) +
    '<details><summary>Draft ranges and rankings at the run</summary>' +
    hint('Model ranks cover only players in the consensus. If everyone follows public rankings with some variation, Usually is the median pick. The last column is the latest pick with about an 80% chance he is still available.') +
    '<div class="gridRoll" tabindex="0" role="region" aria-label="Draft ranges">' +
    table(['Player', 'Model rank', 'Consensus', 'Usually', '80% by'], rows.map(r =>
      row([player(r), r.model_rank ?? '—', r.consensus, esc(r.goes), esc(r.sure)]))) + '</div></details>';
}

export async function prepare(k, model) {
  const latest = await read('../maxpf/data/latest.json').catch(() => null);
  const snapshot = seasonData(k, latest, model, model.season);
  function html() {
    const s = model.season;
    const freshRun = s && snapshot && !model.retained && snapshot.updated === latest.generated &&
      s.run === snapshot.updated && s.owner === snapshot.me && s.season === snapshot.season;
    const betweenUpdates = freshRun && Date.parse(model.run) < Date.parse(snapshot.updated);
    if (!freshRun || snapshot.board_unit !== 'payout37' || (!model.paired && !betweenUpdates))
      return hint('Waiting for a matching simulation and roster. ' + link('league/about', 'Check the MaxPF run') +
        ' · ' + fullLink('season', 'Original MaxPF report'));
    const id = location.hash.split('/')[2];
    const roster = id === 'fit';
    return '<nav class="study-switch" aria-label="Rookie simulations">' +
      switchLink('picks', 'Availability', !roster) + switchLink('fit', 'Roster impact', roster) + '</nav>' +
      hint(model.paired
        ? 'Odds from ' + shortDate(snapshot.updated) + ' · Prices from ' + date + '. Odds stay fixed until the next simulation.'
        : 'Simulation from ' + shortDate(snapshot.updated) + '. Run $ shows its saved prices. Current prices and player links will return after the trade refresh.') +
      (roster ? fit(model) : atPick(model, id));
  }
  return { html, mount() {} };
}
