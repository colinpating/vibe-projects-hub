// Loaded only on the board, practice, class and explorer routes.
const css = document.createElement('link');
css.href = new URL('draft.css' + new URL(import.meta.url).search, import.meta.url);
css.rel = 'stylesheet';
document.head.append(css);

export const slotName = (n) => Math.ceil(n / 12) + '.' + String(((n - 1) % 12) + 1).padStart(2, '0');
const cache = new Map();
function restore(id, signature, model, board) {
  let saved = cache.get(id);
  try {
    saved ??= JSON.parse(sessionStorage.getItem(id));
  } catch {}
  if (saved?.signature === signature && saved.slots) return saved;
  // Legacy ranks are safe only with the entire original board in order.
  if (saved?.slots && saved.signature === JSON.stringify([model.run, model.consensus, model.boardDate, model.board])) {
    const slots = {};
    for (const [slot, ranks] of Object.entries(saved.slots))
      if (Array.isArray(ranks) && ranks.every(i => Number.isInteger(i) && board[i - 1]))
        slots[slot] = ranks.map(i => assetRef(board[i - 1]));
    return { signature, slots, active: saved.active };
  }
  return { signature, slots: {}, reset: !!saved };
}
function store(id, record) {
  cache.set(id, record);
  try {
    sessionStorage.setItem(id, JSON.stringify(record));
  } catch {}
}
export function remaining(list, taken) {
  return list
    .filter((p) => !taken.has(p.rank) && p.points != null)
    .sort((a, b) => b.points - a.points || a.rank - b.rank)
    .slice(0, 3);
}
async function practice(k, model) {
  const future = new Map();
  const directory = await read('../nfl-prospect-model/profiles/index.json').catch(() => null);
  if (directory?.snapshot === model.boardDate) {
    for (const [id, [name, p, year]] of Object.entries(directory.index))
      if (year === 2028) future.set(name + '|' + p, id);
  }
  const board = model.board.map(([n, p, points], i) => ({
    n,
    p,
    points,
    rank: i + 1,
    idx: model.rook.findIndex((x) => x.n === n && x.p === p),
  }));
  const rights = model.picks
    .map((id) => model.assets[id])
    .map((a) => ({ a, number: 12 * (a.rd - 1) + Number(a.x.split('.')[1]) }))
    .sort((x, y) => x.number - y.number);
  const id = 'desk.practice.' + k;
  // Slots are draft positions. The players marked taken follow their names
  // and positions, even if a rebuild only changes the order of board rows.
  const byRef = new Map();
  for (const player of board) {
    const ref = assetRef(player);
    byRef.set(ref, byRef.has(ref) ? null : player.rank);
  }
  const content = model.board.map(row => JSON.stringify(row)).sort();
  const signature = JSON.stringify([model.run, model.consensus, model.boardDate, content]);
  const record = restore(id, signature, model, board);
  const param = Number(location.hash.split('/profile/')[0].split('/')[2]);
  const valid = (n) => Number.isInteger(n) && n >= 1 && n <= 60;
  let slot = valid(param) ? param : valid(record.active) ? record.active : rights[0]?.number || 1;
  let taken,
    query = '',
    limit = 18;
  function start(reset = false) {
    const saved = record.slots[slot];
    const ranks = Array.isArray(saved) && saved.map(ref => byRef.get(ref));
    taken = new Set(
      !reset && ranks && ranks.every(Boolean)
        ? ranks
        : board.slice(0, slot - 1).map((a) => a.rank),
    );
    save();
  }
  function save() {
    record.slots[slot] = [...taken].map(rank => assetRef(board[rank - 1]));
    record.active = slot;
    store(id, record);
  }
  start();
  function player(p) {
    if (p.idx >= 0) return action(esc(p.n), 'rookie:' + p.idx, 'text');
    const id = future.get(p.n + '|' + p.p);
    return id ? action(esc(p.n) + ' (2028)', 'record:' + id, 'text') : esc(p.n);
  }
  function progress() {
    const left = slot - 1 - taken.size;
    const lead = remaining(board, taken)[0];
    return (
      slotName(slot) +
      ' / ' +
      (left
        ? left > 0
          ? 'Mark ' + left + ' more'
          : 'Restore ' + -left
        : lead
          ? esc(lead.n)
          : 'No prices left')
    );
  }
  const own = (n) => rights.filter((r) => r.number === n);
  const status = (n) =>
    own(n)
      .map(({ a }) => (a.fixed ? 'Fixed' : 'Projected') + ' from ' + esc(model.teams[a.frm]))
      .join(' / ') || 'Practice only';
  function answer() {
    const diff = slot - 1 - taken.size,
      choices = remaining(board, taken);
    const note = diff
      ? (diff > 0 ? 'Mark ' + diff + ' more as taken' : 'Restore ' + -diff + ' to available') +
        ' for ' +
        slotName(slot) +
        '.'
      : '';
    const first = choices[0];
    const need = starterLead(model)?.[0];
    const w = windows[me];
    const eligible = r => need === 'FLEX' ? ['RB', 'WR', 'TE'].includes(r.p) : r.p === need;
    const fit = remaining(
      board.filter(eligible),
      taken,
    )[0];
    const missing = model.rook.filter((t) => t.cons == null).sort((a, b) => b.value - a.value)[0];
    const outside =
      missing && missing.value > (choices[2]?.points || 0) * 37
        ? hint(
            'Outside the mocks, check whether ' +
              action(esc(missing.n), 'rookie:' + model.rook.indexOf(missing), 'text') +
              ' (' +
              usd(missing.value) +
              ') is available.',
          )
        : '';
    const gap = fit && first ? usd((first.points - fit.points) * 37) : '';
    const fitNote = !fit
      ? ''
      : eligible(first)
        ? 'Your top price also fits your biggest five-year need at ' + starterLabel(need) + '.'
        : 'Your biggest five-year need is ' +
          starterLabel(need) +
          '. ' +
          player(fit) +
          ' leads there at ' +
          usd(fit.points * 37) +
          ', ' +
          gap +
          ' below ' +
          esc(first?.n) +
          '.';
    const scenario =
      first && !diff
        ? hint(
            'With picks included, your lineup ranks ' +
              w[0].rank +
              ' of 12 in ' +
              yrs[0] +
              ' and ' +
              w[2].rank +
              ' in ' +
              yrs[2] +
              '. ' +
              fitNote,
          ) +
          (first.rank > slot + 5
            ? hint(
                'Mocks put ' +
                  esc(first.n) +
                  ' at ' +
                  slotName(first.rank) +
                  '. A rival may pay to move up for a favorite. Only move back if you like the fallback, too.',
              )
            : '') +
          outside
        : '';
    return (
      head('At ' + slotName(slot), taken.size + ' taken') +
      (diff
        ? '<p class="mismatch">' + note + '</p>'
        : choices.length
          ? table(
              ['Best prices left', 'Mock', 'Lifetime $'],
              choices.map((p) =>
                row([pos(p.p) + player(p), slotName(p.rank), usd(p.points * 37)]),
              ),
              'leaders',
            ) + scenario
          : hint('No priced players remain. Restore a player or reset to consensus.')) +
      hint(
        'Mocks through ' +
          shortDate(model.consensus) +
          '. Only priced names in the mocks qualify. NFL picks and roles are still uncertain.',
      ) +
      hint(link('draft/rookies/current', 'Check the full board for players outside consensus'))
    );
  }
  function list() {
    const matches = board.filter((r) => (r.n + ' ' + r.p).toLowerCase().includes(query.toLowerCase()));
    return (
      table(
        ['Mock', 'Player', 'Price', 'Taken'],
        matches
          .slice(0, limit)
          .map((p) =>
            row([
              slotName(p.rank),
              pos(p.p) + player(p),
              price(p.points == null ? null : p.points * 37),
              `<input type="checkbox" aria-label="${esc(p.n)} taken" data-taken="${p.rank}" ${taken.has(p.rank) ? 'checked' : ''}>`,
            ]),
          ),
        'practiceRows',
      ) +
      (matches.length > limit
        ? `<button id="moreDraft" class="flat">Show more (${matches.length - limit} left)</button>`
        : matches.length
          ? ''
          : hint('No matching players.'))
    );
  }
  function html() {
    return (
      '<div class="draftSplit"><section>' +
      head('Practice draft') +
      (location.hash.includes('/from2028') ? hint('Slot rehearsal only. Players and pick ownership below are for 2027. The 2028 board isn’t available.') : '') +
      '<div class="roomTools"><label>Pick ' +
      select(
        'slot',
        'Try a slot',
        Array.from({ length: 60 }, (_, i) => [
          i + 1,
          slotName(i + 1) + (own(i + 1).length ? ' / Yours' : ''),
        ]),
        slot,
      ) +
      '</label>' +
      '<button class="flat" id="consensus">Reset to consensus</button></div>' +
      hint(status(slot) + (model.matched ? '' : '. Ownership unavailable until the roster files match.')) +
      (rights.length
        ? '<div class="rights">' +
          rights
            .map(
              ({ a, number }) =>
                `<button data-slot="${number}" aria-pressed="${slot === number}" title="${esc(model.teams[a.frm])}">${a.x}${a.fixed ? '' : '*'}</button>`,
            )
            .join('') +
          '</div>' +
          hint('Your picks. * Projected. Each slot keeps its own edits. ' +
            link('draft/odds' + (own(slot).length === 1 ? '/' + own(slot)[0].a.rd + '-' + own(slot)[0].a.frm : ''), 'See availability odds'))
        : hint('Choose any slot, even if you own no picks.')) +
      (record.reset ? hint('The source changed. Practice has been reset.') : '') +
      '<div id="answer" aria-live="polite">' +
      answer() +
      '</div></section><section>' +
      head('Edit earlier picks') +
      '<div class="roomTools">' +
      search('practiceSearch', 'Find a player or position', query) +
      '</div>' +
      '<div id="boardStatus"><span aria-live="polite">' +
      progress() +
      '</span><button class="text" id="goAnswer">See choices</button></div><div id="takenList">' +
      list() +
      '</div></section></div>'
    );
  }
  function mount() {
    const choose = (n) => {
      if (!valid(n)) return;
      slot = n;
      query = '';
      limit = 18;
      start();
      history.replaceState(history.state, '', '#draft/practice/' + n);
      routed = location.href;
      render();
      $('#slot').focus({ preventScroll: true });
    };
    $('#slot').onchange = (e) => choose(+e.target.value);
    $('#room')
      .querySelectorAll('[data-slot]')
      .forEach((el) => (el.onclick = () => choose(+el.dataset.slot)));
    $('#consensus').onclick = () => {
      start(true);
      query = '';
      limit = 18;
      render();
      $('#consensus').focus();
    };
    $('#goAnswer').onclick = () => {
      $('#answer').scrollIntoView({ block: 'start' });
      $('#answer').tabIndex = -1;
      $('#answer').focus({ preventScroll: true });
    };
    const listEl = $('#takenList');
    $('#practiceSearch').oninput = (e) => {
      query = e.target.value;
      limit = 18;
      listEl.innerHTML = list();
    };
    listEl.onclick = (e) => {
      if (e.target.id === 'moreDraft') {
        limit += 18;
        listEl.innerHTML = list();
        listEl.querySelectorAll('[data-taken]')[limit - 18]?.focus({ preventScroll: true });
      }
    };
    listEl.onchange = (e) => {
      const i = Number(e.target.dataset.taken);
      if (!board[i - 1]) return;
      const before = e.target.getBoundingClientRect().top;
      if (e.target.checked) taken.add(i);
      else taken.delete(i);
      save();
      $('#answer').innerHTML = answer();
      $('#boardStatus span').innerHTML = progress();
      window.scrollBy(0, e.target.getBoundingClientRect().top - before);
    };
  }
  return { html, mount };
}
export async function prepare(view, k, model) {
  if (view === 'practice') return practice(k, model);
  if (view === 'odds') return (await import('./draft-odds.mjs')).prepare(k, model);
  const ui = await import('./classes.mjs');
  if (view === 'research') {
    const { db } = await ui.context(k, model);
    return (await import('./research.mjs')).prepare(db);
  }
  return ui.prepare(view, k, model);
}
