import { playerSheet } from './player-sheet.mjs';
import { mountAnnual, seasonNote, evidence as seasonEvidence } from './annual.mjs';
// On-demand player research. One dialog, one history entry per player, no offer in the URL.
import { ageSeries, scoutIndex } from './age-series.mjs';
import { catalog, historicalRank, scoutingRanks } from './class-data.mjs';
import { college, pin, chart } from './production.mjs';
import { loadSplits, splits, scoringDetail } from './season-splits.mjs';
import { breakdown, nflBreakdown, pickChart, pickValues } from './breakdown.mjs';
import { profileCheck } from './gap-check.mjs';
import { versus, callOf, past } from './versus.mjs';
import { note as timing } from './timing.mjs';
const css = document.createElement('link');
css.rel = 'stylesheet';
css.href = new URL('profiles.css' + new URL(import.meta.url).search, import.meta.url);
document.head.append(css);

const root = '../nfl-prospect-model/profiles/';
const basis = (k) => read('../ktc-redux/basis-' + k + '.json');
const path = () => location.hash.split('/profile/')[0] || '#desk';
const tabNames = {
  overview: 'Overview',
  college: 'College',
  projection: 'Projection',
  nfl: 'NFL',
  comps: 'Comps',
  value: 'Price',
};
const pages = ['directory', 'young', 'guide', 'dates'];
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
const stampOK = (t) => t === ticket && office.league === key;
let context, current, stamp, origin, depth, view;
const defaultView = () => ({
  band: 'r1',
  metric: null,
  mode: 'near',
  sort: 'similarity',
  dir: -1,
  groups: [],
  season: null,
  logSort: 'season',
  order: -1,
});
const empty = '—';
const fmtN = (x, d = 1) => (x == null ? empty : Number(x).toFixed(d));
const probability = (x) => (x == null ? empty : fmtN(100 * x) + '%');
const range = (y) => y + '–' + (y + 4);
const slots = (m) =>
  m.round
    ? 'Round ' + m.round + ', NFL pick ' + m.slot
    : m.slot
      ? 'Projected NFL pick ' + m.slot
      : 'NFL pick unknown';
const makeId = (p) => 'b2027-' + p.p.toLowerCase() + '-' + slug(p.n);
const href = (id, tab = 'overview') => path() + '/profile/' + id + '/' + tab;
const jump = (m, label, tab) =>
  `<a href="${href(m.id, tab)}" data-profile="${m.id}" data-tab="${tab || 'overview'}">${label || esc(m.n)}</a>`;
const btn = (doWhat, text, extra = '') =>
  `<button type="button" data-profile-action="${doWhat}" ${extra}>${text}</button>`;
const stack = (rows) =>
  '<dl class="metrics">' +
  rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v ?? empty}</dd></div>`).join('') +
  '</dl>';
function position() {
  try {
    return localStorage.getItem('desk.position.' + key) || 'All';
  } catch {
    return 'All';
  }
}
function remember(pos) {
  try {
    localStorage.setItem('desk.position.' + key, pos);
  } catch {}
}
async function directory(k, model) {
  const [index, b, needs, earned, replay] = await Promise.all([
    read(root + 'index.json'),
    model.assets ? basis(k) : null,
    model.assets ? read('../ktc-redux/needs-' + k + '.json') : null,
    model.assets ? read('earned-' + k + '.json').catch(() => null) : null,
    model.season?.season === 2026 ? read('../maxpf/data/season-' + k + '.json').catch(() => null) : null,
  ]);
  if (
    index.schema !== 1 ||
    (b &&
      (b.run !== model.run ||
        b.review !== model.review ||
        b.schema !== 1 ||
        b.league !== k ||
        b.market !== model.market ||
        b.built !== model.built ||
        needs.league !== k ||
        needs.run !== b.run ||
        needs.market !== b.market ||
        needs.built !== b.built ||
        needs.week !== b.week))
  )
    throw Error('Unpaired release');
  const players = Object.entries(index.index).map(([id, [n, p, year, school, slot, round]]) => ({
    id,
    n,
    p,
    year,
    school,
    slot,
    round,
  }));
  const byId = new Map(players.map((p) => [p.id, p]));
  for (const m of players) {
    const id = m.id.slice(1);
    if (earned?.basis === 'typical' && earned.league === k) {
      m.past = earned.rows[m.id];
      m.production = earned.points?.[m.id];
    }
    m.blend = needs?.blends[id];
    m.flag = needs && !needs.hiddenRB.includes(id) ? index.flags[k][id] : null;
  }
  const roster = new Map();
  const keys = new Map((model.assets || []).filter((a) => a.p !== 'PICK').map((a) => [assetRef(a), a]));
  const rights = new Map(
    (model.assets || [])
      .filter((a) => a.p === 'PICK')
      .map((a) => [k + '-' + a.season + '-' + a.rd + '-' + a.frm, a]),
  );
  // Display only. A missing/stale MaxPF run must never become a zero.
  const freshReplay = replay?.schema === 2 && replay.displayOnly === true && replay.failed === false &&
    replay.league === k && replay.season === 2026 && replay.run === model.season?.run &&
    replay.through === model.season.week && replay.sims === model.season.sims &&
    (replay.live === null || (Number.isInteger(replay.live) && replay.live === replay.through + 1));
  const ids = new Map(),
    owners = new Map();
  for (const [uid, x] of Object.entries(b?.rows || {})) {
    const a = x.p === 'PICK' ? rights.get(uid) : keys.get(assetRef(x));
    if (!a || a.o !== x.o || ids.has(a.id)) throw Error('Ownership changed');
    ids.set(a.id, uid);
    owners.set(uid, a);
    if (x.p === 'PICK') continue;
    let m = byId.get('d' + x.cls + '-' + x.pick);
    if (!m && x.entry) {
      const candidates = players.filter((s) => s.year === x.entry && s.p === x.p && slug(s.n) === slug(x.n));
      if (candidates.length === 1) m = candidates[0];
    }
    // Preserve a two-way link even where the college and NFL positions differ.
    if (!m) m = { id: uid, n: a.n, p: a.p };
    if (m.active) throw Error('Ambiguous identity');
    if (m.blend != null && (a.value == null || Math.abs(m.blend * 37 - a.value) > 0.01))
      throw Error('Conflicting prices');
    Object.assign(m, { active: a, x, uid, past: earned?.basis === 'typical' && earned.league === k && !x.r ? earned.rows[uid] ?? m.past : null });

    const pair = freshReplay && replay.rows?.[uid];
    if (Array.isArray(pair) && pair.length === 2 && pair.every(Number.isFinite)) {
      m.currentPoints = replay.points[uid];
      m.currentGames = replay.games[uid];
      m.split = { played: pair[0], projected: pair[1], run: replay.asOf, through: replay.through,
        live: replay.live, swing: replay.ownerSwing?.[uid] };
    }
    byId.set(uid, m);
    roster.set(a.id, m);
  }
  if (model.assets && ids.size !== model.assets.length) throw Error('Incomplete identity index');
  return { players, byId, roster, index, b, ids, owners };
}
async function chunk(name) {
  const item = await read(root + name + '.json');
  if (item.schema !== 1 || item.rev !== context.index.rev) throw Error('Mixed profile builds');
  return item;
}
const gradeCatalogs = new WeakMap();
async function scoutingGrade(m, league, index) {
  if (m.year > 2027) return null;
  const doc = await read('../nfl-prospect-model/classes-' + league + '.json');
  if (doc.league !== league || doc.rev !== index.rev) throw Error('Unpaired scouting grades');
  if (!gradeCatalogs.has(doc)) gradeCatalogs.set(doc, catalog(doc, index));
  const db = gradeCatalogs.get(doc);
  const grade = scoutingRanks(db.pool(m.year, m.p)).find((row) => row.id === m.id);
  return grade ? { ...grade, history: historicalRank(db, grade) } : null;
}
async function record(m) {
  const c = await chunk(m.p.toLowerCase() + '-' + m.year);
  if (!c.rows[m.id]) throw Error('Profile missing');
  return c.rows[m.id];
}
function save(extra = {}) {
  history.replaceState(
    { ...history.state, ...extra, desk: origin, depth, view, offset: sheet.scrollTop },
    '',
  );
}
function push(id, tab = 'overview') {
  depth++;
  history.pushState({ duel: history.state?.duel, desk: origin, depth, view }, '', href(id, tab));
  routed = location.href;
}
function safeError(t) {
  if (!stampOK(t)) return;
  if (!sheet.open) openSheet('Player research', '');
  sheet.insertAdjacentHTML(
    'beforeend',
    hint('These files don’t match or could not load. Reload for the latest release.'),
  );
}
function snapshot(ctx) {
  return {
    league: key,
    run: data.run,
    partner,
    scroll: scrollY,
    state: { ...state },
    focus: focusRef(document.activeElement),
    built: data.built,
    pieces: data.assets ? [...selected].map((i) => [ctx.ids.get(i), assets[i].o]) : [],
  };
}
export async function open(t, p, kind, trigger, tab = 'overview') {
  const ctx = await directory(key, data);
  if (!stampOK(t) || !sheet.open) return;
  stamp = t;
  origin = { ...snapshot(ctx), focus: trigger };
  depth = 0;
  context = ctx;
  view = defaultView();
  const id = p ? (kind === 'rookie' ? makeId(p) : ctx.roster.get(p.id).id) : kind;
  history.replaceState({ ...history.state, desk: origin }, '');
  push(id, tab);
  await show(t, id, tab, p);
}
export async function restore(t, route) {
  const s = history.state || {};
  let ctx;
  if (route || data.assets) {
    try {
      ctx = await directory(key, data);
    } catch {
      if (stampOK(t)) {
        render();
        body.insertAdjacentHTML(
          'afterbegin',
          hint('Research and roster releases do not match. Reload before checking an offer.'),
        );
      }
      return;
    }
    if (!stampOK(t)) return;
  }
  origin = s.desk;
  if (origin?.league === key && data.assets && origin.run) {
    const match = origin.pieces.map(([uid, o]) => {
      const asset = ctx.owners.get(uid);
      return asset?.o === o ? asset : null;
    });
    if (origin.run === data.run && origin.built === data.built && match.every(Boolean)) {
      Object.assign(state, origin.state);
      partner = origin.partner;
      selected = new Set(match.map((a) => a.id));
    } else {
      selected.clear();
      state.example = false;
      origin = null;
    }
  }
  render();
  if (!origin && s.desk) body.insertAdjacentHTML('afterbegin', hint('Rosters changed. Select a new offer.'));
  if (!route) {
    const trigger = [...body.querySelectorAll('[data-do]')].find((el) => focusRef(el) === origin?.focus);
    trigger?.focus({ preventScroll: true });
    window.scrollTo(0, origin?.scroll || 0);
    return;
  }
  origin = origin?.league === key ? origin : snapshot(ctx);
  stamp = t;
  depth = s.depth || 0;
  view = s.view || defaultView();
  const [id, tab] = route.split('/');
  openSheet('Player research', hint('Loading…'));
  try {
    context = ctx;
    await show(t, id, tab);
    if (stampOK(t)) sheet.scrollTop = s.offset || 0;
  } catch {
    safeError(t);
  }
}
function leave() {
  if (depth) history.go(-depth);
  else {
    history.replaceState({ desk: origin }, '', path());
    navigate();
  }
}
// Escape can arrive between closing the old league and loading the new sheet.
document.addEventListener('keydown', (event) => {
  if (
    event.key !== 'Escape' ||
    body.ariaBusy !== 'true' ||
    sheet.open ||
    !location.hash.includes('/profile/')
  )
    return;
  event.preventDefault();
  if (history.state?.depth) history.go(-history.state.depth);
  else {
    history.replaceState(null, '', path());
    navigate();
  }
});
sheet.addEventListener('cancel', (e) => {
  if (stampOK(stamp) && depth && location.hash.includes('/profile/')) {
    e.preventDefault();
    leave();
  }
});
sheet.addEventListener('close', () => {
  if (!sheet.open && stampOK(stamp) && location.hash.includes('/profile/')) leave();
});
function top(m, tab) {
  const nav = Object.entries(tabNames)
    .filter(([id]) => m.year || ['overview', 'value'].includes(id))
    .map(
      ([id, label]) =>
        `<a data-pane="${id}" href="${href(m.id, id)}" ${id === tab ? 'aria-current="page"' : ''}>${label}</a>`,
    )
    .join('');
  return `<nav class="panes" aria-label="Player views">${nav}</nav>`;
}
function controls(m) {
  return `<div class="switcher">${btn('switch', 'Switch player')}${m?.active ? action('Compare', 'duel:' + m.active.id, 'text') : ''}${select(
    'format',
    'League for player',
    [
      ['sf', 'Super Dynasty'],
      ['1qb', 'Die Nasty'],
    ],
    key,
  )}</div>`;
}
function summary(m) {
  const p = m.r.p;
  return (
    (m.active && m.active.p !== m.p ? 'College ' + m.p + ', rostered at ' + m.active.p + '. ' : '') +
    esc(m.school || 'School unknown') +
    ' / ' +
    m.year +
    ' / ' +
    slots(m) +
    (p.draft_age != null
      ? ' / Draft age ' + (p.birth_date_estimated ? 'about ' : '') + fmtN(p.draft_age, 2)
      : ' / Draft age unknown')
  );
}
async function show(t, id, tab, initial) {
  if (pages.includes(id)) return pageView(id);
  const m = context.byId.get(id);
  if (!m) return openSheet('Player unavailable', hint('No matching record in this release.') + controls());
  if (!Object.hasOwn(tabNames, tab) || (!m.year && !['value', 'overview'].includes(tab))) tab = 'overview';
  if (m.year) {
    const r = await record(m);
    if (!stampOK(t) || !sheet.open) return;
    m.r = r;
    if (tab === 'college') {
      const league = (m.p === 'QB' ? view.qb : m.p === 'TE' ? view.te : null) || key;
      const [series, stats, grade, quotes] = await Promise.all([
        ageSeries(m.p, chunk),
        loadSplits(m, tab, context.index.weeks),
        scoutingGrade(m, league, context.index).catch(() => null),
        pickValues(m, league, context.index.rev),
      ]);
      if (!stampOK(t) || !sheet.open) return;
      Object.assign(m, { chart: series, collegeStats: stats, scouting: grade, scoutingLeague: league, pickValues: quotes });
      if (view.metric == null)
        view.metric = series.scout?.series[m.id]?.some(Number.isFinite) ? scoutIndex(m.p) : 0;
      if (view.metric >= m.chart.metrics.length) view.metric = 0;
    }
    if (tab === 'value') m.pickValues = await pickValues(m, key, context.index.rev);
    if (tab === 'nfl') m.proStats = await loadSplits(m, tab, context.index.weeks);
    if (tab === 'comps')
      await Promise.all(
        (r.comps?.[view.mode] || []).map(async ([i]) => {
          const other = context.byId.get(i);
          other.r = await record(other);
        }),
      );
    // Both tabs draw his price, and the last step names his ranking.
    if (m.year === 2027 && ['overview', 'value'].includes(tab)) {
      const board = await read('../nfl-prospect-model/board-' + key + '.json');
      if (board.snapshot !== context.index.snapshot || board.league !== key)
        throw Error('Class build mismatch');
      m.class = board.rankings
        .slice()
        .sort((a, b) => b.value - a.value || (a.cons ?? Infinity) - (b.cons ?? Infinity));
      m.rook = m.class.find((p) => makeId(p) === m.id);
    }
  }
  const calls = m.active && tab === 'overview' ? await versus(key).catch(() => null) : null;
  if (!stampOK(t) || !sheet.open) return;
  current = { m, tab };
  const active = m.active;
  const overview = tab === 'overview';
  const oldTop = initial ? sheet.scrollTop : 0;
  if (overview && (active || m.rook)) {
    if (!initial) active ? playerSheet(active) : rookieSheet(m.rook);
    sheet.querySelector('.sheetTitle').insertAdjacentHTML('afterend', top(m, tab) + controls(m));
    if (active?.reviewed && !active.check && m.x?.context) {
      sheet.querySelector('.facts').insertAdjacentHTML('afterend', hint('<b>Why prices may differ</b> · ' + esc(m.x.context)));
    }
    if (m.year) {
      const details = active ? hint(summary(m)) : practice(m);
      sheet.querySelector('.facts').insertAdjacentHTML('afterend', details);
    } else
      sheet
        .querySelector('.facts')
        .insertAdjacentHTML('afterend', hint('No matching college record. See Price for the NFL evidence.'));
    sheet.scrollTop = oldTop;
  } else {
    const content = {
      overview: () => overviewBody(m),
      college: () => college(m, view) +
        (firstFive(m).length ? '<details class="fold"><summary>First five NFL seasons</summary>' +
          seasonTable(m, firstFive(m)) + '</details>' : ''),
      nfl: () => results(m),
      projection: () => projection(m),
      comps: () => comps(m),
      value: () => value(m),
    }[tab]();
    openSheet(pos(m.p) + esc(m.n), top(m, tab) + controls(m) + (m.year ? hint(summary(m)) : '') + content);
  }
  // Keep the tabs and close button together, even when a long name wraps.
  const header = document.createElement('div');
  header.className = 'profileNav';
  header.append(sheet.querySelector('.sheetTitle'), sheet.querySelector('.panes'), sheet.querySelector('.switcher'));
  sheet.prepend(header);
  sheet.classList.add('playerResearch');
  const built = sheet.querySelector('.built');
  if (built) {
    const call = callOf(calls, active, m.x), when = timing(calls, active, m.x);
    built.innerHTML = (calls ? profileCheck(active) : '') + (call ? hint(past(call)) : '') + (when ? hint(when) : '') + nflBreakdown(active, m.x);
  }
  if (active && (overview || tab === 'value')) {
    mountAnnual(active, m.past, m.x, m.split);
    const host = sheet.querySelector('.history-placeholder');
    if (host) host.innerHTML = priceHistory(active);
  }
  if (tab === 'college') chart(m, view);
  if (!initial) sheet.querySelector('[aria-current]')?.focus({ preventScroll: true });
}
function overviewBody(m) {
  return pricePair(m) + (m.flag ? hint(flagText(m) + '. ' + studyNote()) : '') + projection(m);
}
function brief(m) {
  const p = m.r.p,
    d = grade(m);
  if (!m.r.college.length) return hint('No college seasons recorded.');
  const gain =
    d.delta == null || m.r.steps
      ? ''
      : ' College production ' +
        (d.delta >= 0 ? 'added ' : 'cost ') +
        num(Math.abs(d.delta)) +
        ' prospect-model points versus pick and age alone.';
  return hint(
    (d.hit != null
      ? (m.round ? 'Using draft inputs, the model gives him a ' : 'Assuming this draft slot, he has a ') +
        probability(d.hit) +
        ' chance of a top-' +
        d.cut +
        ' season in his first five years. '
      : '') +
      (m.p === 'TE' ? 'His grade and odds use the draft pick alone.' : gain) +
      (p.beyond_range ? ' His production exceeded the training range. The projection is capped.' : ''),
  );
}
function practice(m) {
  if (!m.rook) return '';
  const posList = m.class.filter((a) => a.p === m.p);
  const rank = (a) => 1 + a.indexOf(m.rook);
  const picks = data.picks.map((i) => assets[i]).sort((a, b) => a.x.localeCompare(b.x));
  let out =
    hint(
      `${m.p}${rank(posList)} of ${posList.length} and ${rank(m.class)} of ${m.class.length} by projected prize money. ${slots(m)} is an assumption.`,
    ) + brief(m) + breakdown({ ...m.rook, nfl: m.slot }, m.rook.value);
  if (!picks.length) return out + hint('No confirmed draft rights to try.');
  const pick = picks.find((p) => assetRef(p) === view.pick) || picks[0];
  const slot = (pick.rd - 1) * 12 + Number(pick.x.split('.')[1]);
  const choices = m.class.filter((p) => p.cons >= slot && makeId(p) !== m.id).slice(0, 3);
  return (
    out +
    '<div class="trial">' +
    head(
      'At your pick',
      select(
        'trial',
        'Owned pick',
        picks.map((p) => [assetRef(p), p.x + (p.fixed ? '' : ' projected') + ' / ' + data.teams[p.frm]]),
        assetRef(pick),
      ),
    ) +
    hint(
      (!view.taken
        ? (m.rook.cons == null
            ? 'If available, his model price is '
            : m.rook.cons < slot
              ? 'Consensus has him gone. If he slips, his price is '
              : 'If he’s available, his model price is ') +
          price(m.rook.value) +
          ' against ' +
          price(pick.value) +
          ' for the pick.'
        : 'Next three priced names still on the consensus board at this slot.') +
        ' This assumes consensus order, not availability odds.',
    ) +
    btn('taken', view.taken ? 'Put him back' : 'Mark him taken') +
    hint(link('draft/practice/' + slot, 'Edit the full practice board at ' + pick.x)) +
    (view.taken
      ? choices
          .map((p) => '<p>' + jump({ id: makeId(p) }, esc(p.n)) + ' ' + price(p.value) + '</p>')
          .join('') || hint('No more ranked names.')
      : '') +
    '</div>'
  );
}

function grade(m) {
  const p = m.r.p,
    qb = m.p === 'QB',
    te = m.p === 'TE';
  const sf = (view.qb || key) === 'sf',
    premium = (view.te || key) === 'sf';
  const f = sf ? 'superflex' : '1qb';
  const projected = qb ? p['value_' + f] : te && premium ? p.value_tep : p.capcar_value3;
  const base = qb ? p['cap_value_' + f] : te ? null : p.cap_value3;
  const actual = qb
    ? p['nfl_' + f]
    : te
      ? premium
        ? p.nfl_tep
        : p.nfl_value
      : (p.nfl_value3 ?? (p.nfl_seasons ? p.nfl_value_so_far : null));
  return {
    projected,
    base,
    actual,
    delta: base == null || projected == null ? null : projected - base,
    hit: qb ? p['hit_' + f] : te ? p.hit : p.capcar_hit,
    cut: te || (qb && !sf) ? 12 : 24,
    best: p.nfl_tier_any ?? p.nfl_tier ?? p.nfl_tier_so_far,
    partial: qb || te ? p.so_far : p.nfl_value3 == null && p.nfl_seasons > 0,
  };
}
function settings(position) {
  const qb = position === 'QB';
  if (!qb && position !== 'TE') return '';
  const pick = (qb ? view.qb : view.te) || key;
  const options = qb ? [['sf', 'Superflex'], ['1qb', '1QB']] : [['sf', '1.00'], ['1qb', '0.50']];
  const label = qb ? 'Quarterbacks' : 'Points per TE catch';
  return (
    (pick !== key ? hint('Prospect grade only. NFL points and Season $ stay in your league.') : '') +
    '<details class="fold"><summary>Prospect grade settings</summary>' +
    '<p>This affects the grade' + (qb ? ' and college comparison group' : '') + ' only.</p>' +
    '<label>' + label + ' ' + select(qb ? 'oldQB' : 'oldTE', label, options, pick) + '</label></details>'
  );
}
function projection(m) {
  const p = m.r.p,
    d = grade(m),
    te = m.p === 'TE',
    qb = m.p === 'QB';
  return (
    head('First five NFL seasons') +
    seasonTable(m, firstFive(m)) +
    (firstFive(m).length ? head('How the prospect grade was built') : '') +
    brief(m) +
    hint(
      'Prospect-model points measure production above the original model’s replacement level. They explain the draft grade only. ' +
        (p.cap_source === 'held out'
          ? 'The model left his class out of training.'
          : p.cap_source
            ? 'This is a fitted estimate, not an independent test.'
            : ''),
    ) +
    stack([
      ['Prospect forecast', gradePoints(d.projected)],
      ...(te
        ? []
        : [
            ['Pick and age alone', gradePoints(d.base)],
            ['Production gain', d.delta == null ? empty : sign(d.delta, 2) + ' model pts'],
            [
              'With production / baseline',
              d.base >= 1 && d.projected != null ? fmtN(d.projected / d.base, 2) + '×' : empty,
            ],
          ]),
      ['Top ' + d.cut + ' at least once', probability(d.hit)],
      ...(qb || te ? [] : [['Top 12 at least once', probability(p.capcar_hit12)]]),
      ...(qb
        ? [
            ['College score', fmtN(p.college_score, 3)],
            ['Passing score', fmtN(p.career, 3)],
            ['Rushing score', fmtN(p.rush, 3)],
          ]
        : [['College career score', fmtN(p.career, 3)]]),
      ...(m.p === 'RB'
        ? [
            ['Receiving score', fmtN(p.rec_score, 3)],
            ['Receiving bonus', fmtN(p.rec_bonus, 3)],
          ]
        : []),
      [d.partial ? 'Prospect outcome so far' : 'Prospect outcome', gradePoints(d.actual)],
      ['Best finish', d.best],
      ['Half-PPR per game', fmtN(p.nfl_ppg ?? p.nfl_ppg3 ?? p.nfl_ppg_so_far, 2)],
      ['Games played', p.nfl_played ?? p.nfl_played3 ?? p.nfl_played_so_far],
    ]) +
    hint(
      'Half-PPR per game is a scoring average for the grade. ' +
        (bar(m) != null ? 'The current league bar is ' + fmtN(bar(m), 2) + ' per game' +
          (te && key === 'sf' ? ' with a full point per TE catch, so the two aren’t directly comparable. ' : '. ') : '') +
      (te
        ? 'Top-12 odds use half-PPR finishes. '
        : p.beyond_range
          ? 'Production exceeded the training range, so the model caps its effect. '
          : '') +
        (m.year > 2027
          ? 'No projection yet. '
          : m.round
            ? 'Measured draft slot. '
            : 'NFL draft position is assumed. ') +
        'The chance is for one qualifying season by points per game. It says nothing about weekly consistency.',
    ) +
    settings(m.p) +
    linkModel(m)
  );
}
function linkModel(m) {
  const anchor = (m.p === 'WR' ? '' : m.p.toLowerCase() + '-') + 'model-notes';
  return hint(`<a href="${office.link('prospects')}#${anchor}">${m.p} model and validation</a>`);
}
const gradePoints = (n) => n == null ? empty : fmtN(n, 2) + ' model pts';
const prize = (v) => v == null ? empty : (v < 0 ? '−' : '') + cash(Math.abs(v));
const firstFive = (m) => m.r.nfl.filter((r) => r.season >= m.year && r.season < m.year + 5);
const bar = (m) => context.b?.levels[m.active?.p || m.p];

// Display only. Use the same player object as the annual chart. No residual,
// remaining games, title conversion, discount or prospect points enter here.
function amounts(m, r) {
  const dollars = r.season === 2026 ? m.split?.played : m.past?.[r.season];
  const raw = r.season === 2026 ? m.currentPoints : m.production?.[r.season];
  const games = r.season === 2026 ? m.currentGames ?? r.played : r.played;
  const fallback = !(key === 'sf' && m.p === 'TE') && r.ppg != null && r.played > 0;
  const total = raw ?? (fallback ? r.ppg * r.played : null);
  const gap = total == null || !games || bar(m) == null ? null : total - bar(m) * games;
  return { dollars, total, games, gap, estimated: raw == null && gap != null };
}
function barNote(m) {
  return '± pts is the gap above or below ' + fmtN(bar(m), 2) + ' fantasy points per game played at ' +
    (m.active?.p || m.p) + '. ' + (key === 'sf' && (m.active?.p || m.p) === 'TE' ? 'Each catch earns 1 point. ' : '') +
    seasonNote;
}
function seasonTable(m, list, full = false) {
  if (!list.length) return '';
  const hasPartial = list.some((r) => r.partial || r.season === 2026);
  const values = list.map((r) => amounts(m, r));
  return (
    hint(barNote(m)) +
    table(
      ['Season', 'Games', 'Pts/g', '± pts', 'Season $', ...(full ? ['Finish'] : [])],
      list.map((r, i) => {
        const { gap, dollars, total, games, estimated } = values[i];
        return row([
          r.season + (r.partial || r.season === 2026 ? '*' : ''),
          games ?? empty,
          fmtN(total != null && games ? total / games : null),
          gap == null ? empty : (estimated ? '~' : '') + sign(gap),
          prize(dollars),
          ...(full ? [r.tier === 'None' || !r.tier ? empty : esc(r.tier)] : []),
        ]);
      }),
      'nflLog',
    ) +
    (full && Number.isFinite(m.split?.swing) ? hint('Your team’s actual prize swing is in Evidence.') : '') +
    (hasPartial && m.split ? hint('* Through Week ' + m.split.through +
      (m.split.live ? ' plus completed games in Week ' + m.split.live : '') +
      '. Games left could ' + (m.split.projected < 0 ? 'subtract ' : 'add ') + prize(Math.abs(m.split.projected)) +
      ' (as of ' + shortDate(m.split.run) + ').') : '') +
    hint((hasPartial && !m.split ? '* Partial through Week ' + context.index.weeks.nfl_through_week + '. ' : '') +
      'Pts/g is fantasy points per game. A season at or below the bar is worth $0. ' +
      (values.some((v) => v.estimated) ? '~ uses rounded points per game. ' : '') +
      (values.some((v) => v.dollars == null || v.gap == null) ? 'A dash means unavailable. ' : '') +
      (full ? 'Finish is the half-PPR tier by points per game. It takes eight games, or ' +
        context.index.weeks.nfl_min_games + ' this year.' : ''))
  );
}
function results(m) {
  const rows = m.r.nfl;
  if (!rows.length) return head('NFL seasons') + hint('No NFL seasons recorded.');
  return (
    head('NFL seasons') +
    seasonTable(m, rows, true) +
    splits(m, rows, view, amounts) +
    seasonEvidence(m.split) +
    rows.map((r) => {
      const { gap, dollars, total, games, estimated } = amounts(m, r);
      const stats = m.proStats[r.season];
      return `<details class="fold"><summary>${r.season} workload${r.partial || r.season === 2026 ? ' (partial)' : ''}</summary>` +
        stack([
          ['NFL year', r.nfl_year],
          ['Team games', r.team_games],
          ['Played', games],
          ['Out (injury or suspension)', r.out],
          ...(stats ? [
            ...(stats.att || m.p === 'QB' ? [['Completions / attempts', stats.cmp + '/' + stats.att]] : []),
            ['Carries', stats.rush_att], ['Targets', stats.targets],
          ] : m.p === 'QB' ? [] : [[m.p === 'RB' ? 'Rushing yards' : 'Receiving yards', r.rush_yds ?? r.rec_yds]]),
          ['Fantasy points', (estimated ? '~' : '') + fmtN(total, 2)],
          ['Replacement per game', fmtN(bar(m), 2) + ' pts'],
          ['Above replacement', gap == null ? empty : (estimated ? '~' : '') + sign(gap, 1) + ' pts'],
          [r.season === 2026 ? 'Season $ so far' : 'Season $', prize(dollars)],
        ]) + scoringDetail(m, stats, total, true) + '</details>';
    }).join('') +
    hint('Missed games add no points and carry no replacement charge. We count each week’s score from zero, then subtract the bar for each game played.')
  );
}
function pricePair(m) {
  const p = m.r?.p,
    b = context.b,
    f = key === 'sf' ? 'superflex' : '1qb';
  const draft = p?.[m.p === 'TE' && key === 'sf' ? 'title_tep_superflex' : 'title_' + f];
  const dp = draft == null ? null : draft * 100;
  const a = m.active;
  const amount = a?.value ?? (m.blend != null ? m.blend * 37 : null);
  const pair = (label, x, y) => row([label, x ?? empty, y ?? empty]);
  return (
    head('Draft and current prices') +
    modelCheck(a) +
    table(
      ['Basis', 'Draft estimate', m.blend != null ? 'NFL blend' : 'NFL today'],
      [
        pair('Price', price(dp == null ? null : dp * 37), price(amount)),
        pair('Forecast', dp == null ? null : range(m.year), amount != null ? range(b.years[0]) : null),
        pair(
          'Updated',
          dp == null
            ? null
            : new Date(context.index.snapshot).toLocaleDateString('en-US', {
                month: 'short',
                day: 'numeric',
                year: 'numeric',
              }),
          amount != null ? shortDate(b.built) : null,
        ),
      ],
      'pair',
    ) +
    hint(
      (dp == null
        ? 'No draft price available. '
        : 'Current model applied to draft inputs. This is not a saved quote. Trade PAR ' +
          fmtN(p['par_' + f], 3) +
          '. ') +
        (amount != null
          ? 'NFL through Week ' +
            b.week +
            '. Different seasons make the price change a poor measure of forecast error.'
          : 'No current price in this league.'),
    )
  );
}
function drafted(m) {
  const p = m.r?.p;
  if (!m.r?.steps) return '';
  const total = p[m.p === 'TE' && key === 'sf' ? 'title_tep_superflex' : key === 'sf' ? 'title_superflex' : 'title_1qb'] * 3700;
  return breakdown({ p: m.p, age: p.draft_age, steps: m.r.steps, nfl: m.slot, drafted: !!m.round, cons: m.rook?.cons }, total);
}
function value(m) {
  const a = m.active,
    x = m.x,
    b = context.b;
  return (
    pricePair(m) +
    pickChart(m) +
    drafted(m) +
    (a
      ? head('What drives today’s price') +
        stack([
          ['NFL evidence through', 'Week ' + b.week],
          ['Games in ' + (b.season - 1) + '–' + b.season, x.g],
          ['Career games with stats', x.career],
          ['Rookie', x.r ? 'Yes' : 'No'],
          ['Draft weight', a.t ? probability(x.weight ?? 0) : empty],
          ['Status', esc(a.s || 'No listing')],
        ]) +
        hint(
          (x.p === 'TE' && x.src === 'blend' && b.season - x.cls <= 2
            ? 'Provisional through January 2027. Offensive snaps can lower draft weight, with targets and carries as a fallback. Blocking counts too. Check whether a breakout will last. '
            : x.f === 'none'
            ? 'No recent games with stats. '
            : x.f
              ? 'Too few games to price. '
              : x.src === 'blend'
                ? 'The draft estimate carries less weight as games with stats accumulate. These can differ from games played. '
                : 'Based on NFL production. ') +
            'Volume can change with opportunity or health. Future roles and injury recovery are unknown. No study bonus is added.',
        ) +
        '<div class="annual"></div>' + priceHistory(a)
      : '') +
    guide() +
    (m.year ? linkModel(m) : '')
  );
}
function guide() {
  const b = context.b;
  if (!b) return hint('Open Players for the current price guide.');
  return (
    head('Replacement per game') +
    table(['QB', 'RB', 'WR', 'TE'], [row(['QB', 'RB', 'WR', 'TE'].map((k) => fmtN(b.levels[k], 2)))]) +
    hint(
      (key === 'sf' ? 'Superflex, TE catches worth 1.00.' : 'One QB, TE catches worth 0.50.') +
        ' Trade PAR measures fantasy points above replacement. A missed game adds no surplus. For pricing, a bad week offsets a good one. Only the season surplus has a zero floor. Every point uses one dollar rate. Rookie projections are first raised 10%. Backs taken around round 4 are cut up to 30%. Early receivers move by up to 30% for whether their last college season was their best, and a sudden jump at an older age is cut by up to 40%. Tight end forecasts count the average of their best and last college seasons, where other positions average every season. Quarterback prices leave out college passing and back prices leave out draft age. Neither improved them.',
    ) +
    hint(
      'The first year counts in full. Later years are discounted 8% annually. The model estimates years 6–10 from year five, age and survival, then applies 75% of the adjustment on the original price scale. The five forecasts include that adjustment. With other inputs fixed, age alone can reduce the career multiplier by at most 5% per year. The calculator’s 3% allowance applies only to a quick sale.',
    ) +
    hint(
      'NFL Week ' +
        b.week +
        ' / ' +
        shortDate(b.built) +
        ' / ' +
        fullLink('prospects', 'Full prospect methods'),
    )
  );
}
function comps(m) {
  const c = m.r.comps,
    pool = c?.[view.mode] || [];
  const controls = select(
    'compMode',
    'Match draft position',
    [
      ['near', 'Near his pick'],
      ['any', 'Any pick'],
    ],
    view.mode,
  );
  const start =
    head('Comparable paths', controls) +
    hint(
      'Last four qualifying seasons, matched within half a year. ' +
        (view.mode === 'near'
          ? 'NFL picks from ' +
            Math.max(1, Math.ceil(m.slot / 2.5)) +
            ' to ' +
            Math.max(12, Math.floor(m.slot * 2.5)) +
            '. '
          : '') +
        'Up to six players drafted through 2021. A similar path doesn’t guarantee the same result.',
    );
  if (!pool.length) return start + hint('No qualifying paths with this filter.');
  const heading = (k, label) =>
    sortHeader(label, view.sort === k && view.dir, `data-profile-action="comp-sort" data-key="${k}"`);
  const list = pool.map(([id, similarity, cells]) => {
    const other = context.byId.get(id);
    const outcomes = firstFive(other).map((r) => amounts(other, r));
    const sum = (field) => outcomes.length && outcomes.every((o) => o[field] != null)
      ? add(outcomes, (o) => o[field]) : null;
    return {
      gap: sum('gap'),
      dollars: sum('dollars'),
      m: other,
      cells,
      similarity,
      age: other.r.p.draft_age,
      pick: other.slot,
      name: other.n,
      best: grade(other).best,
    };
  });
  const k = view.sort;
  list.sort((a, b) =>
    a[k] == null || b[k] == null
      ? Number(a[k] == null) - Number(b[k] == null)
      : view.dir * (k === 'name' ? a[k].localeCompare(b[k]) : a[k] - b[k]),
  );
  const measure = (s) =>
    s == null
      ? empty
      : m.p === 'QB'
        ? fmtN(s.aya_adj, 2) + ' / ' + fmtN(s.rush_ypg)
        : fmtN(s.fpp_gp_adj ?? s.yptpa_gpf_adj ?? s.yptpa_adj, m.p === 'RB' ? 1 : 2);
  const target = c.ages.map((i) => m.r.college[i]);
  const compact = (o) =>
    row([
      jump(o.m),
      o.similarity + '%',
      (o.age != null && o.m.r.p.birth_date_estimated ? '~' : '') + fmtN(o.age),
      o.pick ?? empty,
      o.gap == null ? empty : sign(o.gap, 0),
      prize(o.dollars),
    ]);
  return (
    start +
    table(
      [
        heading('name', 'Player'),
        heading('similarity', 'Match'),
        heading('age', 'Age'),
        heading('pick', 'Pick'),
        heading('gap', '± pts'),
        heading('dollars', 'Season $'),
      ],
      list.map(compact),
      'matches comps',
    ) +
    hint(
      'Age and pick are at the NFL draft. ' +
        (list.some((o) => o.m.r.p.birth_date_estimated) ? 'Ages marked ~ are estimates. ' : '') +
        'Season $ adds the recorded seasons in years 1–5. Missing coverage leaves a dash. ' +
        barNote(m) + ' Match uses ' +
        (m.p === 'QB'
          ? 'adjusted passing and rush yards per game'
          : m.p === 'RB'
            ? 'adjusted points per 100 plays'
            : 'adjusted yards per team attempt') +
        '.',
    ) +
    list
      .map(
        (o) =>
          `<details class="fold aligned" data-comp="${esc(o.m.id)}"><summary>${esc(o.name)} / ${o.m.year} #${o.pick} / ${esc(o.best || empty)}</summary>` +
          hint(
            'Draft age ' +
              (o.m.r.p.birth_date_estimated ? 'about ' : '') +
              fmtN(o.age, 2) +
              '. ' +
              jump(o.m, 'Open profile'),
          ) +
          seasonTable(o.m, firstFive(o.m)) +
          table(
            ['Age', 'Selected', 'Match age', 'Matched'],
            target.map((s, i) => {
              const r = o.m.r.college[o.cells[i]];
              return row([fmtN(s.age ?? s.age_sep1), measure(s), fmtN(r?.age ?? r?.age_sep1), measure(r)]);
            }),
          ) +
          '</details>',
      )
      .join('')
  );
}

function directoryRows() {
  const filter = view.filter || 'All';
  const results = context.players
    .filter(
      (m) =>
        (filter === 'All' || filter === m.p) &&
        (!view.year || m.year === +view.year) &&
        slug(m.n).includes(slug(view.query || '')),
    )
    .sort((a, b) => b.year - a.year || (a.slot ?? 999) - (b.slot ?? 999) || a.n.localeCompare(b.n));
  return (
    hint(results.length + ' matches') +
    table(
      ['Player', 'Class', 'School'],
      results
        .slice(0, view.limit || 12)
        .map((m) => row([pos(m.p) + jump(m), m.year, esc(m.school || empty)])),
      'matches',
    ) +
    (results.length > (view.limit || 12) ? btn('more', 'Show more') : '')
  );
}
function studyNote() {
  return (
    'These are forecast errors, not market discounts. Early picks earned about ' +
    (key === 'sf' ? '$87' : '$85') +
    ' more than forecast. Strong late picks earned ' +
    (key === 'sf'
      ? '$64 less across 11 backs, with a range that includes zero'
      : '$149 less across seven backs') +
    '. We hide the early-round note when the usual KTC price for the model value is at least 20% above market. ' +
    '<a href="https://github.com/colinpating/MaxPF/blob/ca41e5889898aacb2b92e93885afd8014dc7fb24/fit/rb_retention/RESULTS4.md#what-is-mispriced">2016–23 study</a>'
  );
}
function pageView(id) {
  current = { tab: id };
  if (id === 'dates') {
    const b = context.b;
    const list = [
      ['Prospects', context.index.snapshot],
      ['College through', 'Week ' + context.index.weeks.college_through_week],
    ];
    if (data.curves) {
      const { built, market } = data.curves.dates;
      list.unshift(['Price gaps', shortDate(built)], ['KTC', shortDate(market)]);
    }
    if (b)
      list.unshift(
        ['Model', shortDate(b.built)],
        ['KTC', shortDate(b.market)],
        ['Rosters', shortDate(data.rosters)],
        ['MaxPF', data.season ? shortDate(data.season.run) : 'Unavailable'],
        [
          'Trade deadline',
          b.deadline ? 'Week ' + b.deadline + (b.scored >= b.deadline ? ' reached' : '') : 'Unknown',
        ],
      );
    const studyDate = data.priceStudy ? shortDate(data.priceStudy.asOf) : data.research?.asof || date;
    openSheet(
      'Data dates',
      stack(list) +
        hint(
          'Check recent moves and injury news. Model prices and KTC comparisons are estimates. The calculator cannot confirm trade eligibility.',
        ) +
        (data.study || data.research || data.priceStudy
          ? hint((data.research ? 'Career study dated ' : 'Study dated ') + esc(studyDate) + '. Each study lists its own seasons.')
          : sourceNote()),
    );
  } else if (id === 'directory') {
    view.filter ??= position();
    const years = [...new Set(context.players.map((m) => m.year))].sort((a, b) => b - a);
    openSheet(
      'All prospects',
      '<div class="switcher">' +
        search('prospect', 'Player name', view.query) +
        select(
          'filter',
          'Position',
          ['All', 'QB', 'RB', 'WR', 'TE'].map((p) => [p, p]),
          view.filter,
        ) +
        select('classYear', 'Draft class', [['', 'All years'], ...years.map((y) => [y, y])], view.year) +
        '</div>' +
        hint(link('draft/explorer', 'Explore classes, rounds and NFL results')) +
        '<div id="suggestions">' +
        directoryRows() +
        '</div>',
    );
    $('#prospect').focus();
  } else if (id === 'young') {
    const now = context.b.season;
    const backs = context.players
      .filter((m) => m.p === 'RB' && [now, now - 1].includes(m.year) && m.flag)
      .sort((a, b) => (b.blend ?? -1) - (a.blend ?? -1));
    openSheet(
      'Young backs',
      hint('Flagged backs entering year two or three, including free agents. No extra premium is added.') +
        table(
          ['Player', 'Year', 'Current'],
          backs.map((m) =>
            row([
              jump(m) + '<br>' + flagText(m),
              now + 2 - m.year,
              price(m.blend == null ? null : m.blend * 37),
            ]),
          ),
          'matches',
        ) +
        hint(studyNote()),
    );
  } else openSheet('Price guide', guide());
  // Keep the tabs and close button together, even when a long name wraps.
  const header = document.createElement('div');
  header.className = 'profileNav';
  header.append(sheet.querySelector('.sheetTitle'), sheet.querySelector('.panes'), sheet.querySelector('.switcher'));
  sheet.prepend(header);
  sheet.classList.add('playerResearch');
}
function rerender(focus, reset = false) {
  const { m, tab } = current;
  const y = reset ? 0 : sheet.scrollTop;
  // Sorting also moves the detailed breakdowns. Keep the same season or player open.
  const foldKey = (d, i) => d.dataset.year ?? d.dataset.comp ?? i;
  const folds = new Map([...sheet.querySelectorAll('details')].map((d, i) => [foldKey(d, i), d.open]));
  const t = (stamp = ++ticket);
  save();
  return show(t, m?.id || tab, tab)
    .then(() => {
      if (!stampOK(t)) return;
      if (!reset) sheet.querySelectorAll('details').forEach((d, i) => (d.open = !!folds.get(foldKey(d, i))));
      sheet.scrollTop = y;
      if (focus) sheet.querySelector(focus)?.focus({ preventScroll: true });
    })
    .catch(() => safeError(t));
}
function follow(id, tab = 'overview') {
  save();
  view = { ...defaultView(), qb: view.qb, te: view.te };
  push(id, tab);
  const t = (stamp = ++ticket);
  show(t, id, tab).catch(() => safeError(t));
}
function pane(tab) {
  current.tab = tab;
  history.replaceState({ ...history.state, offset: 0 }, '', href(current.m.id, tab));
  routed = location.href;
  rerender(null, true);
}
sheet.addEventListener('click', (e) => {
  const a = e.target.closest('[data-profile],[data-pane],[data-profile-action]');
  if (!a) return;
  // The document handler closes the dialog for links leaving the sheet.
  // Profile links and pane switches already manage their own history here.
  e.stopPropagation();
  if (e.ctrlKey || e.metaKey) return;
  e.preventDefault();
  const { profile, pane: tab, profileAction: act } = a.dataset;
  if (profile) return follow(profile, a.dataset.tab || 'overview');
  if (tab) return pane(tab);
  if (act === 'switch') {
    if (current.m) remember(current.m.p);
    return follow('directory');
  }
  if (act === 'more') view.limit = (view.limit || 12) + 24;
  if (act === 'comp-sort' || act === 'log-sort') {
    const k = a.dataset.key;
    const [field, dir] = act === 'comp-sort' ? ['sort', 'dir'] : ['logSort', 'order'];
    view[dir] = view[field] === k ? -view[dir] : ['name', 'age', 'pick'].includes(k) ? 1 : -1;
    view[field] = k;
    return rerender(`[data-profile-action="${act}"][data-key="${k}"]`);
  }
  if (act === 'taken') view.taken = !view.taken;
  rerender('[data-profile-action="' + act + '"]');
});
function refreshNames() {
  view.limit = 12;
  $('#suggestions').innerHTML = directoryRows();
}
sheet.addEventListener('input', (e) => {
  if (e.target.id === 'prospect') {
    view.query = e.target.value;
    refreshNames();
  }
});
sheet.addEventListener('keydown', (e) => {
  const tabs = [...sheet.querySelectorAll('[data-pane]')];
  if (tabs.includes(e.target) && ['ArrowLeft', 'ArrowRight'].includes(e.key)) {
    e.preventDefault();
    return pane(
      tabs[(tabs.indexOf(e.target) + (e.key === 'ArrowLeft' ? -1 : 1) + tabs.length) % tabs.length].dataset
        .pane,
    );
  }
  if (!$('#suggestions')) return;
  const list = [$('#prospect'), ...sheet.querySelectorAll('#suggestions a')];
  const i = list.indexOf(e.target);
  if (i < 0) return;
  if (i === 0 && e.key === 'Enter') {
    e.preventDefault();
    list[1]?.click();
  }
  if (['ArrowUp', 'ArrowDown'].includes(e.key)) {
    e.preventDefault();
    list[(i + (e.key === 'ArrowUp' ? -1 : 1) + list.length) % list.length].focus();
  }
});
sheet.addEventListener('change', (e) => {
  const { id, value: v } = e.target;
  if (id === 'showMain') {
    view.hideMain = !e.target.checked;
    return chart(current.m, view);
  }
  if (id === 'format') {
    view.qb = view.te = null;
    delete view.pick;
    save();
    office.sync(v, true);
    return navigate();
  }
  if (id === 'filter') {
    view.filter = v;
    remember(v);
    return refreshNames();
  }
  if (id === 'classYear') {
    view.year = v;
    return refreshNames();
  }
  if (id === 'seasonPin') return pin(current.m, view, +v);
  if (e.target.dataset.layer) {
    view.groups = [...sheet.querySelectorAll('[data-layer]:checked')].map((el) => el.dataset.layer);
    return chart(current.m, view);
  }
  const prop = {
    oldQB: 'qb',
    oldTE: 'te',
    trial: 'pick',
    compMode: 'mode',
    metric: 'metric',
    collegeUnit: 'collegeUnit',
    proUnit: 'proUnit',
    band: 'band',
    overlay: 'overlay',
  }[id];
  if (!prop) return;
  view[prop] = prop === 'metric' ? +v : v;
  rerender('#' + id);
});
export function comparisonIndex() {
  return context.players;
}
export function gradeFormat() {
  return settings('QB');
}
export function compareTo(m) {
  return jump(m, esc(m.n), 'college');
}
export function lookup(id) {
  return context.byId.get(id);
}
export { fmtN, stack, btn };
function priceHistory(p) {
  return (
    head('Price history') +
    table(
      ['Date', 'KTC', 'Model $'],
      [
        row([shortDate(data.market), marketCash(p.k), price(p.value)]),
        ...p.history
          .map((v, j) =>
            v
              ? row([
                  new Date(data.history[j] + 'T12:00Z').toLocaleDateString('en-US', {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                    timeZone: 'UTC',
                  }),
                  marketCash(v),
                  '—',
                ])
              : '',
          )
          .reverse(),
      ],
    ) +
    hint('All quotes use the current KTC dollar scale. Earlier model prices used different prize assumptions and are omitted.')
  );
}
