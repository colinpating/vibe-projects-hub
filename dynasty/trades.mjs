import { offerView, controls } from './counter.mjs';
export { restore, change } from './counter.mjs';
export function calc() {
  const counter = offerView();
  if (counter) return counter;
  const { left, right, g, r, mine: gain, theirs, ktc, ownSeasons, otherSeasons } = compare();
  const valid = left.length && right.length,
    priced = [...left, ...right].every((p) => p.t),
    side = (labelSide, list, o, total) =>
      '<div class="side"><div class="party"><h2>' +
      labelSide +
      '</h2>' +
      action('Add', 'add:' + o, 'text') +
      '</div><div class="pieces">' +
      list
        .map(
          (p) =>
            '<div class="offerPart"><button class="piece" data-do="player:' +
            p.id +
            '"><span>' +
            pos(p.p) +
            label(p) +
            '</span><span><small>' +
            (p.p === 'PICK' ? name(p.frm) : esc(blurb(p))) +
            '</small><b>' +
            price(p.value) +
            '</b></span></button>' +
            action('Remove', 'remove:' + p.id, 'remove') +
            '</div>',
        )
        .join('') +
      (list.length ? '' : action('Find player or pick', 'add:' + o, 'asset-search text')) +
      '</div><div class="subtotal">Total <b>' +
      price(list.every((p) => p.t) ? total : null) +
      '</b></div></div>';
  const amount = Math.round(r - g),
    floor = ktc ? Math.round(ktc.t2 * (1 - data.haircut)) : 0;
  const verdict = !valid
    ? 'Choose both sides'
    : !priced
      ? 'One player has no model price'
      : amount === 0
        ? 'Even on projected payouts'
        : (amount < 0 ? 'You send ' : 'You receive ') + usd(Math.abs(amount)) + ' more in value';
  const market = ktc
    ? hint(
        'Allowing 3% for a quick sale, your minimum is ' +
          num(floor) +
          ' KTC. ' +
          (ktc.t1 < floor
            ? 'This falls short by ' + num(floor - ktc.t1) + '.'
            : 'This clears it by ' + num(ktc.t1 - floor) + '. Your minimum only checks your side.'),
      )
    : hint('No market comparison for this package.');
  return (
    '<div class="twocol calc"><div><div class="partner"><label for="partner">' +
    (state.example ? 'Example trade / ' : '') +
    'Trade with</label>' +
    select(
      'partner',
      'Trade partner',
      [[-1, 'Choose by player or pick'], ...data.teams.map((t, i) => [i, t]).filter((a) => a[0] !== me)],
      partner,
    ) +
    action('Clear', 'clear', 'text') +
    '</div>' +
    '<div class="split">' +
    side('Send', left, me, g) +
    side('Receive', right, partner, r) +
    '</div>' +
    controls(valid && priced) +
    (partner >= 0
      ? '<div class="section">' + action('Search all other rosters', 'add:-1', 'text') + '</div>'
      : '') +
    ([...left, ...right].some((p) => p.s) ? hint(statusNote()) : '') +
    ([...left, ...right].some((p) => p.extra != null)
      ? hint('Prices include 2032 for 2028 picks. Charts and lineup stop in 2031.')
      : '') +
    '<div class="verdict ' +
    (valid && priced ? (amount < 0 ? 'down' : amount > 0 ? 'up' : '') : '') +
    '">' +
    verdict +
    '</div>' +
    (valid && priced
      ? table(
          ['Comparison', 'You', 'Partner'],
          [
            row([
              'Lineup pts, 2027–31',
              dif(lineupPoints(gain), 2),
              dif(lineupPoints(theirs), 2),
            ]),
            row(['2027 alone', dif(lineupPoints(ownSeasons[0]), 2), dif(lineupPoints(otherSeasons[0]), 2)]),
            row(['Adjusted KTC received', fmt(ktc?.t1), fmt(ktc?.t2)]),
          ],
        ) + market
      : '') +
    '<div class="count">' +
    action('Load example', 'example', 'text') +
    action('Compare players', 'duel', 'text') +
    action('How prices work', 'method', 'text') +
    '</div></div>' +
    '<div>' +
    (valid && priced
      ? tradePlots(left, right, ownSeasons, otherSeasons)
      : hint('The charts appear when both sides have a price.')) +
    '</div></div>'
  );
}
const css = document.createElement('link');
css.rel = 'stylesheet';
css.href = new URL('trades.css', import.meta.url);
document.head.append(css);

export function addSheet(o, q = '') {
  openSheet(
    o === me ? 'Send from my roster' : o < 0 ? 'Receive from any roster' : 'Receive from ' + name(o),
    '<div class="tools asset-tools">' +
      search('picksearch', 'Search players and picks', q) +
      '<div class="filters">' +
      ['All', 'Players', 'Picks']
        .map((t, i) => `<button data-kind="${i}" aria-pressed="${!i}">${t}</button>`)
        .join('') +
      '</div></div>' +
      `<div id="options" data-owner="${o}"></div>`,
  );
  $('.asset-tools .filters').onclick = (e) => {
    const b = e.target.closest('[data-kind]');
    if (!b) return;
    for (const c of b.parentElement.children) c.setAttribute('aria-pressed', String(c === b));
    addOptions(o, $('#picksearch').value);
    sheet.scrollTop = 0;
  };
  addOptions(o, q);
  $('#picksearch').focus();
}

export function addOptions(o, q) {
  const kind = +$('.asset-tools [aria-pressed=true]').dataset.kind;
  const pool = assets.filter((p) => {
    if (selected.has(p.id) || (o < 0 ? p.o === me : p.o !== o)) return false;
    const pick = p.p === 'PICK';
    if (kind && (kind === 2) !== pick) return false;
    const text = [p.n, p.p, data.teams[p.o], p.nfl];
    if (pick) text.push(`${p.season} ${p.x} ${data.teams[p.frm]}`, `${p.season} round ${p.rd}`);
    return normalized(text.filter(Boolean).join(' ')).includes(normalized(q));
  });
  $('#options').innerHTML =
    pool
      .map((p) =>
        action(
          '<span>' +
            pos(p.p) +
            label(p) +
            '<small>' +
            (p.p === 'PICK'
              ? 'From ' +
                name(p.frm) +
                (p.fixed ? ' / Fixed' : p.lo ? ' / ' + esc(p.lo) + '–' + esc(p.hi) : ' / Projected')
              : esc(blurb(p))) +
            (o < 0 ? '<br>Held by ' + name(p.o) : '') +
            '</small></span><b>' +
            (p.t ? price(p.value) : 'Unpriced') +
            '<small>' +
            fmt(p.k) +
            ' KTC</small></b>',
          'include:' + p.id,
          'option',
        ),
      )
      .join('') ||
    hint(
      o === me
        ? 'No matches available on your roster.'
        : o < 0
          ? 'No matching assets on other rosters.'
          : 'No matching assets on this roster.',
    );
  if (o >= 0 && o !== me && !state.editing) {
    $('#options').insertAdjacentHTML(
      'beforeend',
      '<div class="section"><button class="text" id="other-rosters">Search all other rosters</button></div>',
    );
    $('#other-rosters').onclick = () => addSheet(-1, q);
  }
  sheet.scrollTop = 0;
}

export function choose(id) {
  const p = assets[id];
  changePartner(p.o === me ? partner : p.o, id);
}

export function changePartner(next, id = -1, confirmed = false) {
  const incoming = assets.filter((a) => selected.has(a.id) && a.o !== me);
  if (!confirmed && incoming.length && partner !== next) {
    openSheet(
      'Replace the return?',
      hint(
        'Remove ' +
          incoming.map((p) => label(p) + (p.p === 'PICK' ? ' from ' + name(p.frm) : '')).join(', ') +
          ' from ' +
          name(partner) +
          '? Your send side stays in place.',
      ) +
        hint(
          next < 0
            ? 'Search all rosters for a new return.'
            : 'New partner: ' + name(next) + (id >= 0 ? ' / ' + label(assets[id]) : ''),
        ) +
        '<div class="section">' +
        action('Keep offer', 'close', 'text') +
        action('Replace return', `replace:${next}:${id}`, 'primary') +
        '</div>',
    );
    return;
  }
  state.example = false;
  if (next !== partner) for (const p of incoming) selected.delete(p.id);
  partner = next;
  if (id >= 0) selected.add(id);
  if (sheet.open) sheet.close();
  render();
}

function statusNote() {
  return 'Status on ' + shortDate(data.rosters) + '. Recheck availability for 2027.';
}
export function finder() {
  if (!data.comparable)
    return hint('Check both rosters before pricing a deal. ' + link('trades', 'Use the dated calculator'));
  const list = data.finder
    .filter(
      (r) =>
        r.get >= r.floor &&
        (!state.both || (r.other > 0 && r.mine > 0)) &&
        (state.tradePos === 'All' || state.tradePos === r.pos),
    )
    .sort((a, b) => b.mine - a.mine);
  return (
    '<div class="tools">' +
    filters('tradePos') +
    '<label class="check"><input id="both" type="checkbox" ' +
    (state.both ? 'checked' : '') +
    '> Both lineups improve</label></div>' +
    hint(
      list.length +
        ' of ' +
        data.finder.length +
        ' swaps within your 3% limit match the filters. Totals are discounted 2027–31 lineup points with four backups at 25%. ' +
        statusNote(),
    ) +
    pager(list.length) +
    table(
      ['Send / receive', 'Your total<small>2027</small>', 'Their total<small>2027</small>'],
      batch(list).map((r) =>
        row([
          action(
            '<small>Send ' +
              esc(r.send) +
              (r.status[0] ? ' (' + esc(r.status[0]) + ')' : '') +
              '</small>' +
              pos(r.pos) +
              esc(r.receive) +
              (r.status[1] ? ' (' + esc(r.status[1]) + ')' : '') +
              '<small>' +
              esc(r.partner) +
              '</small>' +
              (Math.abs(r.mine) < 0.1 ? '<small>Near tie. Verify the 2027 role.</small>' : ''),
            'deal:' + data.finder.indexOf(r),
            'deal',
          ),
          ...[r.mine, r.other].map((v, i) => dif(v, 2) + '<small>' + sign(r.first[i], 2) + '</small>'),
        ]),
      ),
      'deals',
    ) +
    (list.length ? pager(list.length, true) : hint('No matching swaps. Try another position.'))
  );
}
