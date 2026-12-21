// Keep the pair in this history entry, never in a shared URL.
const css = document.createElement('link');
css.rel = 'stylesheet';
css.href = new URL('compare.css', import.meta.url);
document.head.append(css);

function pair() {
  const d = history.state?.duel;
  if (d?.key !== key || d.run !== data.run || d.built !== data.built) return [];
  // Legacy ids were row numbers. Even equal release dates cannot validate them.
  if (Array.isArray(d.refs) && d.refs.length <= 2) {
    const players = d.refs.map(resolveAsset);
    if (players.every(p => p && p.p !== 'PICK') && new Set(players).size === players.length) return players;
  }
  const { duel, ...rest } = history.state;
  history.replaceState(rest, '');
  return [];
}
function save(ids) {
  history.replaceState({ ...history.state, duel: duelState(ids) }, '');
  render(true);
  $('#compare-search')?.focus({ preventScroll: true });
}
function suggestions(pin, q = '', limit = 50) {
  const sorted = ranked.filter((p) => p !== pin && normalized(p.n).includes(normalized(q)));
  if (pin && !q) {
    const priority = (p) => 2 * Number(p.p === pin.p) + Number(p.o === me);
    sorted.sort((a, b) => priority(b) - priority(a));
  }
  return (
    sorted
      .slice(0, limit)
      .map(
        (p) =>
          `<button data-pair="${p.id}" class="option"><span>${pos(p.p)}${label(p)}<small>${esc(blurb(p))} / ${p.o === me ? 'Yours' : name(p.o)}</small></span><b>${price(p.value)}</b></button>`,
      )
      .join('') +
      (sorted.length > limit
        ? `<button class="text" data-more-pairs="${limit}">Show more (${sorted.length - limit} left)</button>`
        : '') || hint('No matching players.')
  );
}
function card(p) {
  return `<div><span class="badge ${p.p}">${p.p}${p.place || ''}</span><small>${p.t ? '#' + p.rank + ' overall' : 'Unpriced'}</small>
 <div>${playerLink(p)}</div><small>${esc(blurb(p))} / ${p.o === me ? 'Yours' : name(p.o)}</small>
 <button class="text" data-change="${p.id}" aria-label="Change ${label(p)}">Change</button></div>`;
}
function annual(a, b) {
  const w = chartWidth(),
    x = point(5, 68, w - 29),
    y = scale(Math.max(...a.t, ...b.t, 0.1) * 37, 134, 10).nice(3);
  let svg = axis(y, 44, w - 5, y.ticks(3), usd) + yearsAt(x, 154);
  const marks = yrs.map((year, i) => {
    const info = [String(year)];
    for (const [index, p] of [a, b].entries()) {
      const value = p.t[i] * 37;
      svg += box(
        x(i) + (index ? 1 : -18),
        y(value),
        17,
        134 - y(value),
        index ? 'var(--sub)' : 'var(--brand)',
      );
      info.push(p.n + ' ' + cash(value));
    }
    return { x: x(i), y: y(Math.max(a.t[i], b.t[i]) * 37), info };
  });
  return frame(
    'headToHead',
    'Model value by season',
    '8% discount',
    '<span class="pair-key">' + label(a) + '</span>',
    '<span class="pair-key">' + label(b) + '</span>',
    w,
    162,
    svg,
    marks,
  );
}
function summary(a, b) {
  const warning = [a,b].filter(p => p.check).map(p => hint(label(p) + ' ' + modelCheck(p))).join('');
  if (!a.t || !b.t) return warning + hint('A model price is missing. No swap estimate.');
  const [send, get] = a.o === me ? [a, b] : [b, a];
  const gap = Math.round(Math.abs(a.value - b.value));
  const note = warning ? 'Review the forecast before acting.' : gap
    ? `${label(a.value > b.value ? a : b)} is worth ${usd(gap)} more in the model.`
    : 'The model prices are tied to the nearest dollar.';
  if (send.o !== me || get.o === me)
    return warning + hint(note + ' To see a swap, choose one player from your roster and one from another team.');
  if (!data.matched || !data.teams[get.o])
    return warning + hint(note + ' Verify ownership when the roster updates match.');
  const c = compare([send], [get], get.o);
  return (
    warning + hint(
      `<strong>${note}</strong> Sending ${label(send)} for ${label(get)} changes your discounted lineup value by ${lineCash(c.ownSeasons[0])} in 2027 and ${lineCash(c.mine)} over 2027–31.`,
    ) +
    `<div class="section">${action(warning ? 'Compare manually' : 'Check this swap', 'offer:' + send.id + ':' + get.id, 'primary')}${link('insights/positions' + (a.p === b.p ? '/' + a.p : ''), 'Value curves')}</div>`
  );
}

export function comparison() {
  const [a, b] = pair();
  const top =
    title('Compare players', shortDate(data.built)) +
    `<div class="section">${link('players', 'Player values')}<small>KTC ${shortDate(data.market)}</small></div>`;
  if (!b)
    return (
      top +
      (a
        ? head(pos(a.p) + label(a), '<button class="text" data-change="' + a.id + '">Change</button>')
        : '') +
      `<div class="tools">${search('compare-search', a ? 'Find a second player' : 'Find the first player', '')}</div><div id="compare-options">${suggestions(a)}</div>`
    );
  const line = (title, fn) => row([title, fn(a), fn(b)]);
  const j = data.history.findLastIndex(
    (d, i) => d < data.market && a.history?.[i] != null && b.history?.[i] != null,
  );
  const change = (p) => marketCash(p.k - p.history[j], true);
  return (
    top +
    `<div class="duel"><div class="paired">${card(a)}${card(b)}</div>` +
    table(
      ['Price', label(a), label(b)],
      [
        line('Model value', (p) => price(p.value)),
        line('KTC quote', (p) => marketCash(p.k)),
        line('Usual KTC¹', (p) => (p.gap == null || p.k == null ? '—' : marketCash(p.k - p.gap))),
        ...(j >= 0 && a.k != null && b.k != null
          ? [line('KTC change<small>Since ' + shortDate(data.history[j]) + '</small>', change)]
          : []),
      ],
    ) +
    summary(a, b) +
    (a.t && b.t ? annual(a, b) : '') +
    hint(
      '¹ Typical KTC quote for a veteran with the same model value. KTC quotes and changes use the current board’s dollar scale. Model dollars estimate discounted lifetime winnings.',
    ) +
    '</div>'
  );
}
body.addEventListener('input', (e) => {
  if (e.target.id === 'compare-search')
    $('#compare-options').innerHTML = suggestions(pair()[0], e.target.value);
});
body.addEventListener('click', (e) => {
  const more = e.target.closest('[data-more-pairs]');
  if (more) {
    const n = Number(more.dataset.morePairs);
    const host = $('#compare-options');
    host.innerHTML = suggestions(pair()[0], $('#compare-search').value, n + 50);
    host.children[n]?.focus({ preventScroll: true });
    return;
  }
  const button = e.target.closest('[data-pair],[data-change]');
  if (!button || page !== 'players' || sub !== 'compare') return;
  const ids = pair().map((p) => p.id);
  if (button.dataset.change) save(ids.filter((id) => id !== +button.dataset.change));
  else save([...ids, +button.dataset.pair]);
});
