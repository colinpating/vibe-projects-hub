import { badge, offerCard, prizeCheck, prizeReady } from './resale-view.mjs';
import { check, current } from './resale.mjs';
import { offerView, controls, change as updateCounter } from './counter.mjs';
export { restore, change } from './counter.mjs';
import {openPackage, statusMatch, statusFilter} from './packages.mjs';
export {packages} from './packages.mjs';
export {recent} from './recent.mjs';
export function example() {
  const names =
    key === 'sf'
      ? ['Ashton Jeanty', 'Chris Olave', 'Puka Nacua']
      : ['Tetairoa McMillan', 'Cam Skattebo', "Ja'Marr Chase"];
  partner = me === 0 ? 1 : 0;
  selected = new Set();
  const parts = names.map((n) => assets.find((p) => p.n === n));
  if (parts[0]?.o === me && parts[1]?.o === me && parts[2] && parts[2].o !== me) loadDeal(names);
  else if (data.roles) partner = assets.find((p) => p.o !== me).o;
  state.example = selected.size > 0;
}
export function loadDeal(names) {
  state.example = false;
  const all = names.map((n) => assets.find((p) => p.n === n));
  partner = all.find((p) => p.o !== me)?.o ?? -1;
  selected = new Set(all.map((a) => a.id));
}
export function calc() {
  const counter = offerView();
  if (counter) return counter;
  const swap = compare();
  const { left, right, g, r, mine: gain, theirs, ktc, ownSeasons, otherSeasons } = swap;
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
            label(p) + modelCheck(p) +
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
  const assetsNote = !valid
    ? 'Choose both sides'
    : !priced
      ? 'One player has no model price'
      : amount === 0
        ? 'Even on projected payouts'
        : (amount < 0 ? 'You send ' : 'You receive ') + usd(Math.abs(amount)) + ' more in lifetime value';
  const market = ktc
    ? hint(
        'Allowing 3% for a quick sale, your minimum is ' +
          ktcPoints(floor) +
          ' KTC points. ' +
          (ktc.t1 < floor
            ? 'This falls short by ' + ktcPoints(floor - ktc.t1) + '.'
            : 'This clears it by ' + ktcPoints(ktc.t1 - floor) + '.') +
        (ktc.t2 < Math.round(ktc.t1 * (1 - data.haircut)) ? ' Below their KTC limit.' : ' Their side clears its limit.'),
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
      ? hint([...left, ...right].some(p => p.generic)
        ? '2029 picks use a generic class. Prices count five seasons from entry, through 2033. Lineups stop in 2031.'
        : 'Prices include 2032 for 2028 picks. Charts and lineup stop in 2031.')
      : '') +
    '<div class="verdict ' +
    (valid && priced ? (gain * 37 <= -1 ? 'down' : gain * 37 >= 1 ? 'up' : '') : '') +
    '">' +
    (valid && priced ? 'Your lineup ' + lineCash(gain) + ' in discounted winnings' : assetsNote) +
    '</div>' +
    (valid && priced
      ? table(
          ['Comparison', 'You', 'Partner'],
          [
            row([
              'Lineup $, 2027–31',
              lineCash(gain),
              lineCash(theirs),
            ]),
            row(['2027 alone', lineCash(ownSeasons[0]), lineCash(otherSeasons[0])]),
            row(['KTC points received', ktcPoints(ktc?.t1), ktcPoints(ktc?.t2)]),
          ],
        ) + hint(assetsNote + ' at average roster prices. ' +
          (data.comparable ? gapNote(fitForTrade(left, right)) + ' over five years.' : '')) +
          offerCard(left, right, swap) + market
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
css.href = new URL('trades.css' + new URL(import.meta.url).search, import.meta.url);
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
    if (pick && matchesAsset(p, q)) return true;
    return normalized(text.filter(Boolean).join(' ')).includes(normalized(q));
  });
  $('#options').innerHTML =
    pool
      .map((p) =>
        action(
          '<span>' +
            pos(p.p) +
            label(p) + modelCheck(p) +
            '<small>' +
            (p.p === 'PICK'
              ? 'From ' +
                name(p.frm) +
                (p.generic ? ' / Round average' : p.fixed ? ' / Fixed' : p.lo ? ' / ' + esc(p.lo) + '–' + esc(p.hi) : ' / Projected')
              : esc(blurb(p))) +
            (o < 0 ? '<br>Held by ' + name(p.o) : '') +
            '</small></span><b>' +
            (p.t ? price(p.value) : 'Unpriced') +
            '<small>KTC ' +
            marketCash(p.k) +
            '</small></b>',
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
// Finder records carry names. Only resolve an unambiguous match on the
// specified side and roster; never infer a package from the first name hit.
function sides(r) {
  const send = assets.filter((p) => p.o === me && p.n === r.send);
  const receive = assets.filter(
    (p) => p.o !== me && p.n === r.receive && p.p === r.pos && data.teams[p.o] === r.partner,
  );
  return send.length === 1 && receive.length === 1 ? [send[0], receive[0]] : [];
}
export function openDeal(id) {
  const [a, b] = sides(data.finder[id]);
  if (!a || !b) return;
  state.newOffer = true;
  history.replaceState({ ...history.state, finderScroll: scrollY }, '');
  partner = b.o;
  state.example = false;
  selected = new Set([a.id, b.id]);
  go('trades');
}

function setReserve(value) {
  state.reserve = value;
  state.trades = 0;
  const all = sub === 'packages' && value === 'ir' && state.packagePrefs?.test === 'all';
  history.replaceState(history.state, '', '#trades/' + sub + (value ? '/' + value : '') + (all ? '/all' : ''));
}
export function restoreFinder() {
  const status = location.hash.split('/')[2];
  state.reserve = ['ir','no-ir'].includes(status) ? status : '';
  const f = history.state?.finder;
  if (f && f.key === key && f.run === data.run) {
    Object.assign(state, f.filters);
  } else {
    state.trades = 0;
    if (sub === 'finder' && state.reserve === 'ir') state.both = false;
    if (sub === 'packages' && location.hash.split('/')[3] === 'all')
      state.packagePrefs = {shape:'',team:'',test:'all',sort:'lineup'};
  }
}
function pickFilter(id) {
  state.target = assetRef(assets[id]);
  state.trades = 0;
  state.tradePos = 'All';
  sheet.close();
  render(true);
}
export function findPlayer() {
  openSheet(
    'Filter by player or pick',
    '<div class="tools">' + search('target', 'Search players and picks') + '</div><div id="matches"></div>',
  );
  const field = $('#target');
  field.oninput = () => {
    const list = assets.filter((a) => matchesAsset(a, field.value));
    $('#matches').innerHTML =
      list
        .map(
          (a) =>
            `<button class="option" data-pin="${a.id}"><span>${pos(a.p)}${label(a)}${a.p === 'PICK' ? '<small>From ' + name(a.frm) + ' / Held by ' + name(a.o) + '</small>' : ''}${modelCheck(a)}</span><b>${a.check && !a.tradeIR ? 'Review' : a.o === me ? 'Send' : 'Receive'}</b></button>`,
        )
        .join('') || hint('No matching players or picks.');
  };
  $('#matches').onclick = (e) => {
    const b = e.target.closest('[data-pin]');
    if (b) pickFilter(+b.dataset.pin);
  };
  field.oninput();
  field.focus();
}
export function finder() {
  if (!data.comparable)
    return hint('Check both rosters before pricing a deal. ' + link('trades', 'Use the dated calculator'));
  const target = resolveAsset(state.target);
  if (!target && state.target != null) {
    state.target = null;
    state.trades = 0;
  }
  const { tradePos, both, near, byPoints, trades } = state;
  const sale = !!state.sale && current(data);
  const scores = (r) => (near ? r.first : [r.mine, r.other]);
  const prices = new Map();
  const eligible = data.finder.filter(r => {
    const [a,b] = sides(r);
    if (!finderAsset(a) || !finderAsset(b)) return false;
    const q = finderPrice([a], [b], data.top, data.haircut);
    if (!q || q.t1 !== r.get || q.t2 !== r.give || q.floor !== r.floor) return false;
    prices.set(r, q);
    return true;
  });
  const net = new Map(eligible.map((r) => {
    const [give, get] = sides(r);
    return [r, Math.round(100 * (get.value - give.value)) / 100];
  }));
  const related = eligible.filter((r) => !target || sides(r).includes(target));
  const byStatus = related.filter(r => statusMatch(sides(r)));
  const pool = byStatus.filter((r) => tradePos === 'All' || r.pos === tradePos);
  const swaps = new Map();
  function calculation(r) {
    if (!swaps.has(r)) {
      const [a,b] = sides(r);
      swaps.set(r, compare([a], [b], b.o));
    }
    return swaps.get(r);
  }
  const canSimulate = eligible.length && eligible.every(r => {
    if (!prizeReady(r.prize)) return false;
    const swap = calculation(r);
    return swap.ktc?.t1 === r.get && swap.ktc.t2 === r.give &&
      Math.abs(r.mine - swap.mine) <= .00501 && Math.abs(r.other - swap.theirs) <= .00501;
  });
  const simulated = !!state.simulated && !!canSimulate;
  const recommended = !simulated && !sale && !byPoints && state.recommended !== false && current(data);
  const cases = new Map();
  function estimate(r) {
    if (!cases.has(r)) {
      const [a,b] = sides(r);
      cases.set(r, check([a], [b], calculation(r)));
    }
    return cases.get(r);
  }
  const improves = r => simulated ? r.prize.us >= 1 && r.prize.them >= 1 : sale ? estimate(r).us >= 1 && estimate(r).them >= 1 :
    recommended ? estimate(r).hold >= 1 && estimate(r).otherHold >= 1 : scores(r).every(x => x > 0);
  const rankings = new Map();
  function ranking(r) {
    if (!rankings.has(r)) {
      const [a, b] = sides(r), v = estimate(r);
      const rank = finderRank([a,b], prices.get(r).priceOK, simulated ? r.prize.us : v.hold,
        simulated ? r.prize.them : v.otherHold, net.get(r));
      rankings.set(r, { ...rank, ...fitForTrade([a], [b]) });
    }
    return rankings.get(r);
  }
  const order = (a, b) => finderOrder(ranking(a), ranking(b));
  const list = pool.filter((r) => !both || improves(r)).sort((a, b) =>
    sale ? (estimate(b).us ?? -Infinity) - (estimate(a).us ?? -Infinity) :
      (recommended || simulated ? order(a,b) : 0) || (byPoints ? 0 : net.get(b) - net.get(a)) || scores(b)[0] - scores(a)[0]);
  history.replaceState(
    {
      ...history.state,
      ...(location.hash.includes('/profile/') ? {} : { desk: null }),
      finder: { key, run: data.run, filters: { target: state.target, tradePos, both, near, byPoints, sale, simulated, recommended, trades } },
    },
    '',
  );
  const period = simulated ? 'Prize test' : sale ? 'Sell 2027' : near ? '2027' : '2027–31';
  const choice = target
    ? `<div class="finder-player"><span>${target.check && !target.tradeIR ? 'Review' : target.o === me ? 'Send' : 'Receive'} ${playerLink(target)}${irTag(target)}</span>${action(target.p === 'PICK' ? 'Clear pick' : 'Clear player', 'unpin', 'text')}</div>`
    : '';
  const mutual = pool.filter(improves).length;
  const info = `${list.length} of ${pool.length} matching swaps. Both teams gain in ${mutual} ${mutual === 1 ? 'swap' : 'swaps'} ${simulated ? 'in the simulation' : sale ? 'after resale' : 'in ' + period}.`;
  const expand =
    both && list.length < pool.length
      ? action('Show all ' + pool.length + ' matches', 'show-all', 'text')
      : '';
  const manual = target
    ? action('Build manually', 'start:' + target.id, 'text')
    : link('trades', 'Calculator');
  return (
    `<div class="tools finder-tools">
 <div class="finder-player">${action(target ? (target.p === 'PICK' ? 'Change pick' : 'Change player') : 'Find player or pick', 'target', 'primary')}${manual}</div>
 ${choice}
 ${target?.check && !target.tradeIR ? hint(modelCheck(target) + ' Suggestions paused. You can still compare manually.') : ''}
 ${statusFilter()}
 <div class="recv">Receive position</div>${filters('tradePos')}
 <div class="finder-player"><label class="check"><input id="both" type="checkbox" ${both ? 'checked' : ''}>${simulated ? 'Both gain in test' : sale ? 'Both gain after resale' : 'Both lineups gain'}</label>
 ${select(
   'horizon',
   'Sort trades by',
   [
     ...(current(data) ? [['recommended', 'Projected winnings']] : []),
     ...(canSimulate ? [['prize', 'Prize test ($)']] : []),
     ['life', 'Asset gain ($)'],
     ...(current(data) ? [['sale', '2027 + resale ($)']] : []),
     [0, '2027–31 lineup $'],
     [1, '2027 lineup $'],
   ],
   recommended ? 'recommended' : simulated ? 'prize' : sale ? 'sale' : byPoints ? Number(!!near) : 'life',
 )}</div></div>` +
    hint(info + (simulated ? ' Experimental. Top figures show discounted prize changes. The usual lineup estimates are below. Both KTC limits and $1 gains for each team come first.' +
      (list.some(r => ranking(r).tier === 0) ? '' : ' No clear two-sided fit.') :
      recommended ? ' We rank by your discounted lineup gain. First come trades meeting both KTC limits with a gain of at least $1 each. Resale is separate.' +
      (list.some(r => ranking(r).tier === 0) ? '' : ' No clear two-sided fit.') :
      sale ? ' Top numbers include one season of play plus discounted resale. Five-year lineup gains are below.' :
      ' The label compares your five-year lineup gain with selling after 2027. Lifetime gain appears beside the return.') + ' ' + expand) +
    (recommended && data.plan?.packages?.length ? hint(link('insights/team', 'See your team’s trade plan')) : '') +
    (canSimulate ? prizeCheck(batch(list).map(r => {
      const [send, receive] = sides(r);
      const title = p => label(p) + (p.p === 'PICK' ? ' from ' + name(p.frm) : '');
      return { title: title(send) + ' → ' + title(receive) + ' · ' + esc(r.partner), prize: r.prize };
    })) : '') +
    pager(list.length) +
    table(
      ['Send / receive', 'Period', 'You ($)', 'Partner ($)'],
      batch(list).map((r) => {
        // Finder snapshots round to hundredths of a unit. Reuse the calculator
        // before converting visible rows so a tap never changes the dollar figure.
        const [send, receive] = sides(r);
        const swap = calculation(r);
        const exit = estimate(r);
        const first = [swap.ownSeasons[0], swap.otherSeasons[0]];
        const five = [swap.mine, swap.theirs];
        return row([
          action(
            '<small>Send ' +
              (send.generic ? label(send) + ' from ' + name(send.frm) : esc(r.send)) +
              (irTag(send) || (send.s ? ' (' + esc(send.s) + ')' : '')) +
              '</small>' +
              pos(r.pos) +
              (receive.generic ? label(receive) + ' from ' + name(receive.frm) : esc(r.receive)) + ' <b>' + lifeCash(net.get(r)) + '</b>' +
              (irTag(receive) || (receive.s ? ' (' + esc(receive.s) + ')' : '')) +
              '<small>' +
              esc(r.partner) +
              (recommended || simulated ? '</small><small>' + gapNote(ranking(r)) +
                (ranking(r).reason ? ' · ' + ranking(r).reason : '') : '') +
              '</small>' +
              '<small>' + badge(exit) + (exit.reason ? '' : ' ' + edgeCash(exit.us) + ' after 2027') + '</small>' +
              (!sale && !simulated && Math.abs(scores(r)[0]) < 0.1 ? '<small>Near tie. Check the role.</small>' : ''),
            'deal:' + data.finder.indexOf(r),
            'deal',
          ),
          period + '<small>' + (sale || simulated || near ? '2027–31' : '2027') + '</small>' +
            (send.p === 'PICK' || receive.p === 'PICK'
              ? action('Price', 'deal:' + data.finder.indexOf(r), 'text')
              : action('Compare', 'duel:' + [send.id, receive.id].join(':'), 'text')),
          ...(sale || simulated ? (simulated ? [r.prize.us, r.prize.them] : [exit.us, exit.them]).map((v,i) =>
            edgeCash(v) + '<small>' + lineCash(five[i]) + '</small>') : (near ? first : five).map(
            (v, i) => lineCash(v) + '<small>' + lineCash((near ? five : first)[i]) + '</small>',
          )),
        ]);
      }),
      'deals',
    ) +
    (list.length
      ? pager(list.length, true)
      : hint(
          !related.length
            ? !target
              ? 'No saved swaps are available. Try the calculator.'
              : target.check && !target.tradeIR
                ? 'No automatic offers while under review.'
                : 'No saved swap at this price. Try a manual offer.'
            : !byStatus.length
              ? 'Try another roster status.'
              : !pool.length
              ? 'Try another receive position.'
              : 'No match improves both sides over this period.',
        )) +
    hint(
      `${eligible.length} saved swaps meet your 3% market limit. Sorted by ${simulated ? 'two-sided fit, then your simulated winnings' : recommended ? 'two-sided fit, then your discounted lineup gain' : sale ? '2027 gain including resale' : byPoints ? period + ' lineup gain in dollars' : 'lifetime asset gain'}. Four backups count at 25%. The lineup estimate uses career weights through 2031 and omits later pick seasons. ${statusNote()}`,
    )
  );
}

function tradePlots(left, right, a, b) {
  const send = yrs.map((_, i) => add(left, (p) => p.t[i]) * 37),
    get = yrs.map((_, i) => add(right, (p) => p.t[i]) * 37);
  const w = chartWidth(),
    base = 155,
    x = point(5, 49, w - 67),
    max = Math.max(10, ...send, ...get),
    y = scale(max, base, 22).nice(4);
  let svg = axis(y, 43, w - 61, y.ticks(4), usd) + yearsAt(x, base + 20);
  svg += path(send, x, y) + path(get, x, y, 'muteline', '5 3');
  const marks = yrs.map((yr, i) => {
    svg +=
      dot(x(i), y(send[i]), 4, 'var(--text)') +
      box(x(i) - 3.5, y(get[i]) - 3.5, 7, 7, 'var(--bg)', 'stroke="var(--sub)" stroke-width="2"');
    return {
      x: x(i),
      y: y(send[i]),
      info: [
        yr + ' discounted value',
        'Send  ' + cash(send[i]),
        'Receive  ' + cash(get[i]),
        'Difference  ' + d3.format('+$,.2f')(get[i] - send[i]),
      ],
    };
  });
  let sy = y(send[4]),
    ry = y(get[4]);
  if (Math.abs(sy - ry) < 18) {
    const mid = Math.max(14, Math.min(base - 7, (sy + ry) / 2)),
      n = sy <= ry ? 1 : -1;
    sy = mid - 9 * n;
    ry = mid + 9 * n;
  }
  svg += txt(w - 55, sy + 4, 'Send', 'start', 'exact') + txt(w - 55, ry + 4, 'Receive', 'start');
  for (const [values, isSend] of [
    [send, true],
    [get, false],
  ]) {
    const yy = y(values[0]),
      top = send[0] >= get[0] === isSend;
    if (top || yy < base - 19)
      svg += txt(x(0) + 5, top ? yy - 10 : yy + 20, usd(values[0]), 'start', 'exact halo');
  }
  const upper = frame(
    'prices',
    'Trade value by season',
    '2027–31',
    'Discounted dollars ($)',
    '8% annual discount',
    w,
    182,
    svg,
    marks,
    [...left, ...right].some(p => p.extra != null)
      ? 'Beyond 2031, totals include 2032 for 2028 picks and 2032–33 for 2029 picks. Send ' + cash(add(left, p => p.extra || 0) * 37) +
        ', receive ' + cash(add(right, p => p.extra || 0) * 37) + '.'
      : '',
  );
  const x2 = point(5, 72, w - 31),
    maxabs = Math.max(0.1, ...a.map(Math.abs), ...b.map(Math.abs)) * 37;
  const yc = scale(maxabs, 163, 24, -maxabs).nice(4),
    bottom = yc.range()[0];
  let plot =
    axis(
      yc,
      40,
      w,
      yc.ticks(4).filter((t) => Math.abs(t) <= maxabs),
      (n) => n < 0 ? '−' + Math.abs(n) : n,
    ) + yearsAt(x2, bottom + 28);
  // Keep the two readouts on separate baselines even when both bars are zero.
  plot += txt(1, bottom + 48, 'You', 'start', 'strong') +
    txt(1, bottom + 66, 'Them', 'start', 'strong');
  const bars = yrs.map((yr, i) => {
    for (const [v, k] of [
      [a[i], 0],
      [b[i], 1],
    ]) {
      const px = x2(i) + (k ? 14 : -14),
        py = yc(37 * v),
        col = v < 0 ? 'var(--bad)' : v > 0 ? 'var(--good)' : 'var(--sub)';
      const h = Math.abs(yc(0) - py);
      plot += box(
        px - 9,
        Math.min(py, yc(0)),
        18,
        h,
        k && h > 3 ? 'var(--bg)' : col,
        k && h > 3 ? 'stroke="' + col + '" stroke-width="2"' : '',
      );
      const change = Math.round(Math.abs(v) * 37);
      plot += txt(x2(i), bottom + 48 + 18 * k,
        change ? (v < 0 ? '−' : '+') + usd(change) : '$0',
        'middle', 'exact ' + (v < 0 ? 'down' : v > 0 ? 'up' : ''));
    }
    return {
      x: x2(i),
      y: yc(37 * a[i]),
      info: [
        yr + ' lineup change',
        'You  ' + lineCash(a[i]),
        data.teams[partner] + '  ' + lineCash(b[i]),
      ],
    };
  });
  return (
    upper +
    frame(
      'change',
      'Lineup change',
      'Discounted dollars',
      '<i class="keymark filled"></i>You',
      '<i class="keymark open"></i>' + esc(data.teams[partner]),
      w,
      bottom + 73,
      plot,
      bars,
      'Both teams refill their lineups. Four backups count at 25%. Expected draft slots stay fixed. Each lineup includes expected rookies from future drafts.',
    )
  );
}

export function tradeInput(el) {
  if (el.id === 'reserve') {
    setReserve(el.value);
    return render();
  }
  if (el.id.startsWith('package-')) {
    state.packagePrefs[el.id.slice(8)] = el.value;
    if (el.id === 'package-test' && state.reserve === 'ir') setReserve('ir');
    state.trades = 0;
    return render();
  }
  if (el.id === 'partner') {
    const next = +el.value;
    el.value = partner;
    return changePartner(next);
  } else if (el.id === 'horizon') {
    state.near = el.value === '1';
    state.sale = el.value === 'sale';
    state.simulated = el.value === 'prize';
    state.recommended = el.value === 'recommended';
    state.byPoints = state.near || el.value === '0';
    state.trades = 0;
  } else if (el.id === 'both') {
    state.both = el.checked;
    state.trades = 0;
  } else return;
  render();
}

// Return false for the shared actions handled by the rest of the Desk.
export function tradeAction(k, id, el) {
  if (k === 'remove' || k === 'clear') state.example = false;
  switch (k) {
    case 'include':
      choose(id);
      return true;
    case 'replace':
      changePartner(id, +el.dataset.do.split(':')[2], true);
      return true;
    case 'counter':
    case 'resume':
    case 'discard':
    case 'original':
    case 'accept':
      updateCounter(k);
      render(true);
      return true;
    case 'remove':
      selected.delete(id);
      break;
    case 'clear':
      partner = -1;
      selected.clear();
      break;
    case 'example':
      example();
      break;
    case 'add':
      addSheet(id);
      return true;
    case 'target':
      findPlayer();
      return true;
    case 'show-all':
      state.both = false;
      state.trades = 0;
      break;
    case 'package':
      openPackage(id);
      return true;
    case 'reset-packages':
      setReserve('');
      Object.assign(state, {packagePrefs:null,target:null,tradePos:'All',trades:0});
      break;
    case 'my-trades':
      state.myTrades = !state.myTrades;
      break;
    case 'deal':
      openDeal(id);
      return true;
    default:
      return false;
  }
  render();
  return true;
}
