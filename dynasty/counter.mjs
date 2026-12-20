// One working comparison per league, kept in this tab only. Array indices are
// valid only inside the exact roster release and with matching asset identities.
const storage = () => 'desk.counter.' + key;
const identity = (p) => [p.id, p.o, p.p, p.n, p.season, p.rd, p.frm, p.value, p.k];
const version = () => [key, data.run, data.built, data.market, data.rosters];
function snapshot() {
  return { version: version(), partner, items: [...selected].map((id) => identity(assets[id])) };
}
function valid(d) {
  return (
    d &&
    JSON.stringify(d.version) === JSON.stringify(version()) &&
    (d.partner === -1 || (Number.isInteger(d.partner) && data.teams[d.partner] && d.partner !== me)) &&
    Array.isArray(d.items) &&
    d.items.every((item) => {
      const a = assets[item?.[0]];
      return a && [me, d.partner].includes(a.o) && JSON.stringify(item) === JSON.stringify(identity(a));
    })
  );
}
function apply(d) {
  selected = new Set(d.items.map((item) => item[0]));
  partner = d.partner;
  state.example = false;
}
function stored() {
  try {
    return JSON.parse(sessionStorage.getItem(storage()));
  } catch {
    return null;
  }
}
function save(d) {
  state.counter = d;
  try {
    if (d) sessionStorage.setItem(storage(), JSON.stringify(d));
    else sessionStorage.removeItem(storage());
  } catch {
    /* In-memory state remains usable without browser storage. */
  }
}
const paired = (d) => valid(d?.base) && valid(d.edit) && d.base.partner === d.edit.partner;
function stale() {
  save(null);
  state.editing = false;
  state.outdated = true;
  selected.clear();
  partner = -1;
}
export function restore() {
  const record = history.state?.offer;
  const draft = state.counter || stored();
  const explicit = state.newOffer;
  state.newOffer = false;
  state.outdated = false;
  if (draft && !paired(draft)) {
    save(null);
    state.editing = false;
    state.outdated = true;
  } else state.counter = draft;
  if (explicit) {
    state.editing = false;
    return;
  }
  if (record?.current?.version?.[0] === key) {
    if (
      !valid(record.current) ||
      (record.original && !paired({ base: record.original, edit: record.current }))
    )
      return stale();
    apply(record.current);
    state.example = record.example;
    state.editing = !!record.original;
    if (state.editing) save({ base: record.original, edit: record.current });
  } else if (!selected.size && draft && paired(draft)) {
    apply(draft.edit);
    state.editing = true;
  }
}
function remember() {
  const current = snapshot();
  const original = state.editing ? state.counter?.base : null;
  if (state.editing) save({ base: original, edit: current });
  // The old profile origin must never override newer edits to this calculator entry.
  if (!location.hash.includes('/profile/')) {
    const { desk, ...rest } = history.state || {};
    history.replaceState({ ...rest, offer: { current, original, example: state.example } }, '');
  }
}
export function offerView() {
  if (state.editing && !paired(state.counter)) stale();
  remember();
  if (!state.editing) return '';
  const base = state.counter.base.items.map((item) => assets[item[0]]);
  const original = compare(
    base.filter((a) => a.o === me),
    base.filter((a) => a.o !== me),
    partner,
  );
  const edit = compare();
  return summary(original, edit);
}
export function controls(priced) {
  const warning = state.outdated
    ? hint('The saved offer no longer matches these prices or rosters. Choose the assets again.')
    : '';
  if (state.counter)
    return (
      warning +
      '<div class="section">' +
      action('Resume counter', 'resume', 'primary') +
      action('Discard saved counter', 'discard', 'text') +
      '</div>'
    );
  return (
    warning +
    (priced
      ? '<div class="section">' +
        action('Try a counter', 'counter', 'primary') +
        '<small>Keep this offer for comparison</small></div>'
      : '')
  );
}
export function change(cmd) {
  if (cmd === 'counter') {
    const base = snapshot();
    save({ base, edit: base });
    state.editing = true;
    state.example = false;
  } else if (cmd === 'resume') {
    if (!paired(state.counter)) return stale();
    apply(state.counter.edit);
    state.editing = true;
  } else {
    if (cmd === 'original') apply(state.counter.base);
    state.editing = false;
    save(null);
  }
}
const signed = (n) => (n == null ? '—' : (n < 0 ? '−' : n > 0 ? '+' : '') + usd(Math.abs(n)));
const full = (c) => c.left.length && c.right.length && [...c.left, ...c.right].every((a) => a.t);
function summary(base, edit) {
  const pieces = (list, side, working) =>
    list
      .map((a) => {
        const fresh = working && !base[side].includes(a);
        const value = a.value == null ? null : a.value * (side === 'left' ? -1 : 1);

        return `<div>${playerLink(a)}${a.p === 'PICK' ? '<small>From ' + name(a.frm) + '</small>' : ''}
 <small>${fresh ? 'Added ' + signed(value) : price(a.value)}</small>
 ${working ? `<button class="text" data-do="remove:${a.id}" aria-label="Remove ${label(a)}">Remove</button>` : ''}</div>`;
      })
      .join('') || '—';
  const items = (side, title, owner) =>
    row([
      title + '<br>' + action('Add', 'add:' + owner, 'text'),
      pieces(base[side], side, false),
      pieces(edit[side], side, true),
    ]);
  const line = (t, f) => row([t, ...[base, edit].map((c) => (full(c) ? f(c) : '—'))]);
  const market = (t, f) => line(t, (c) => (c.ktc ? f(c.ktc) : '—'));
  const floor = (m) => Math.round(m.t2 * (1 - data.haircut));
  const section = (t) => `<tr class="group"><th colspan="3">${t}</th></tr>`;
  // Subtract cents first, then display the signed cost. A $55.50 add-on
  // should read as $56 in either direction, even after floating point subtraction.
  const cents = c => Math.round((c.r - c.g) * 100);
  const priceDelta = (cents(edit) - cents(base)) / 100;
  const note = full(edit)
    ? `<strong>${signed(priceDelta)}</strong> vs. the original in payout value. ` +
      (!edit.ktc
        ? 'A KTC quote is missing.'
        : edit.ktc.t1 < floor(edit.ktc)
          ? 'The counter falls below your market minimum.'
          : 'The counter meets your market minimum.')
    : 'Choose priced assets on both sides to check the counter.';
  return `<div class="counter">${head('Trade with ' + name(partner), action('Keep original', 'original', 'text'))}
 ${hint(note)}
 ${table(
   ['Offer', 'Original', 'Counter'],
   [
     items('left', 'Send', me),
     items('right', 'Receive', partner),
     line('Net payout value', (c) => signed(Math.round(c.r - c.g))),
     section('Lineup change in points'),
     line('You in 2027', (c) => dif(lineupPoints(c.ownSeasons[0]), 2)),
     line('You, 2027–31', (c) => dif(lineupPoints(c.mine), 2)),
     line('Partner in 2027', (c) => dif(lineupPoints(c.otherSeasons[0]), 2)),
     line('Partner, 2027–31', (c) => dif(lineupPoints(c.theirs), 2)),
     section('Adjusted KTC points'),
     market('You send', (m) => fmt(m.t2)),
     market('You receive', (m) => fmt(m.t1)),
     market('Minimum (−' + num(data.haircut * 100) + '%)', (m) => fmt(floor(m))),
     market('Gap to minimum', (m) => gap(m.t1 - floor(m))),
   ],
 )}
 <div class="section">${action('Keep original', 'original', 'text')}${action('Use counter', 'accept', 'primary')}</div>
 ${hint('Added amounts show the cost or gain to you. Package adjustments are recalculated for each offer. Lineup totals include four backups at 25%. Check roles and availability before acting.')}
 </div>`;
}
