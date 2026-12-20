import { mountCurve } from './curves.mjs';

// Aggregate snapshots only. One scoring scenario for the whole line and its payout windows.
const roles = ['QB', 'RB', 'WR', 'TE', 'PICK'];
const role = (p) => (p === 'PICK' ? 'Picks' : p);
const ranks = ['QB12', 'RB12', 'WR24', 'TE6'];
const pct = (x) => x.toFixed(1) + '%';
const ratio = (x) => x.toFixed(2) + '×';
const money = (x) => (x < 0 ? '−' : x > 0 ? '+' : '') + '$' + Math.round(Math.abs(x));
const month = (m) =>
  new Date(m + '-01T12:00Z').toLocaleDateString('en-US', {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
const buttons = (items, active) =>
  items
    .map((p) => `<button type="button" data-key="${p}" aria-pressed="${active === p}">${role(p)}</button>`)
    .join('');
const figure = (id, title, tools, keys, initial) => `
<figure id="${id}">
 <figcaption><h2>${title}</h2>${tools}</figcaption>
 <div class="choices" role="group" aria-label="${title}">${buttons(keys, initial)}</div>
 <div class="readout"></div>
 <svg aria-hidden="true"></svg>
 <input type="range" aria-label="Month for ${title}" min="0" step="1">
 <p class="settlement"></p>
 <p class="take"></p>
</figure>`;

export function mount(root, doc, curves) {
  const $ = (s) => root.querySelector(s);
  const sf = doc.format === 'sf',
    all = doc.months,
    last = all.at(-1);
  const rows = all.slice(all.findIndex((x) => x.ktc));
  const rule = sf
    ? `<select id="scoring" aria-label="TE scoring for every month">
 <option value="live">Desk · TE 1.00 all years</option><option value="current">What if TE 1.25</option></select>`
    : '<span>1QB · TE 0.50</span>';
  root.innerHTML = `
 <div class="section"><a href="#insights">‹ All insights</a><a href="#players">Players</a></div>
 <figure id="curves"></figure>
 <div class="section"><h2>Position history</h2>${rule}</div>
 <p class="hint">Through ${shortDate(doc.asOf)}. This study uses one draft class of ${doc.slots} generic picks. Gaps compare lifetime model value with KTC’s share per team.</p>
 <table aria-label="Position shares and model minus KTC dollars per team">
 <thead><tr><th scope="col">Pos</th><th scope="col">KTC</th><th scope="col">Model</th><th scope="col">Gap/team</th><th scope="col">95% range</th></tr></thead>
 <tbody></tbody></table>
 <p class="hint" id="quotecheck"></p>
 <p class="take" id="split"></p>
 <p class="hint">Positive means the model assigns more discounted winnings than KTC’s share of the same budget. Ranges vary the player mix. They don’t predict trade profits. In the history charts, dashes show estimated KTC prices.</p>
 ${figure('shares', 'Share of value', `<select id="window" aria-label="Realized payout window"><option value="1">1 season paid</option><option value="3">3 seasons paid</option><option value="5">5 seasons paid</option></select>`, roles, 'WR')}
 ${figure('relative', 'Price relative to WR12', '<span>1× = same price</span>', ranks, 'WR24')}
 <details><summary>How to read the numbers</summary>
 <p>Each month prices ${doc.players} players across 12 teams and the next draft’s first 48 picks. The model and payout lines follow the same names as KeepTradeCut (KTC). Missing quotes in older archives use earlier DynastyProcess prices. The closing KTC board is complete for these players and picks.</p>
 <p>The model uses today’s method with information available then. It discounts five seasons at 8% a year and adjusts for later years. Kickoff rolls the first forecast season forward. At the NFL draft we replace picks with players and add next year’s picks. Every date uses generic pick slots, so the totals can differ from the draft class and player prices in Redux.</p>

 <p>Paid is each group’s share of simulated extra winnings from actual NFL results over the next full seasons. Only windows ending by 2025 count. A blank means no completed window. The model always shows the career view. Each month follows the first full season still to come, so a pick earns zero before its draft.</p>
 <p>${sf ? 'TE scoring applies to the model and payouts across every month. Redux uses 1.00 per catch. The 1.25 option is hypothetical.' : 'Die Nasty uses half a point per catch throughout.'} Market quotes stay on the standard ${sf ? 'superflex' : '1QB'} board. NFL inputs stop at Week 14 of 2026.</p>
 </details>`;
  mountCurve($('#curves'), curves);
  let scoring = 'live',
    position = 'WR',
    rank = 'WR24',
    horizon = '1';
  function table() {
    const g = doc.today['ktc-' + doc.players][scoring];
    $('tbody').innerHTML = roles
      .map((p) => {
        const v = g.perTeam[p];
        return `<tr><th scope="row"><span class="badge ${p}">${role(p)}</span></th><td>${pct(last.ktc.share[p])}</td><td>${pct(g.share[p])}</td><td class="${v > 0 ? 'up' : 'down'}"><strong>${money(v)}</strong></td><td>${g.composition95[p].map(money).join(' to ')}</td></tr>`;
      })
      .join('');
    const actual = doc.published[scoring].perTeam;
    $('#quotecheck').textContent =
      'Published Week 14 prices with 2027 picks' +
      (scoring === 'current' ? ' adjusted for TE 1.25' : '') +
      ' per team. ' +
      roles.map((p) => role(p) + ' ' + money(actual[p])).join(' · ');
    $('#split').innerHTML =
      `The gap for the 12 most expensive receivers is <strong>${money(g.top12.WR)}</strong> per team. WR13 and below contribute <strong>${money(g.depth.WR)}</strong>. The RB gap also depends on the top 12 (<strong>${money(g.top12.RB)}</strong>), with <strong>${money(g.depth.RB)}</strong> for RB13 and below.`;
  }
  function redrawShares() {
    table();
    const paid = (scoring === 'current' ? 'premiumPaid' : 'paid') + horizon;
    const m = (date) => pct(rows.find((r) => r.month === date).ktc[scoring][position]);
    const completed = rows.findLast((r) => r.ktc?.[paid]);
    $('#shares .settlement').textContent =
      'Last complete window · ' +
      month(completed.month) +
      ' board · ' +
      pct(completed.ktc[paid][position]) +
      ' of payouts';
    const note =
      `${role(position)} model share went from <strong>${m('2025-08')}</strong> in Aug 2025 to <strong>${m('2025-12')}</strong> in Dec 2025. ` +
      (position === 'WR'
        ? 'The forecast advanced a year, reducing the premium on youth. Malik Nabers played only four games and Brian Thomas Jr. scored less per game.'
        : position === 'PICK'
          ? 'At kickoff, next year’s picks move into the first forecast season.'
          : position === 'TE'
            ? 'Other positions lost value. A larger TE share alone doesn’t mean tight ends earned more.'
            : position === 'RB'
              ? sf
                ? 'The current range crosses zero. Check the back’s role before relying on the average.'
                : 'The current gap favors high-priced backs. Check who gets the carries before making an offer.'
              : 'Kickoff moves the forecast to the next full season.');
    chart(
      $('#shares'),
      rows,
      [
        ['KTC', (r) => r.ktc?.share[position]],
        ['Model', (r) => r.ktc?.[scoring][position]],
        ['Paid', (r) => r.ktc?.[paid]?.[position]],
      ],
      pct,
      note, position === 'PICK', doc,
    );
  }
  function redrawRank() {
    chart(
      $('#relative'),
      all,
      [
        ['KTC', (r) => r.ktc?.ratio[rank]],
        ['DynastyProcess', (r) => r.dp?.ratio[rank]],
      ],
      ratio,
      `Each month compares ${rank} with WR12. Names can change.`, false, doc,
    );
  }
  function selectGroup(id, set) {
    const group = $(id + ' .choices');
    group.onclick = (e) => {
      const key = e.target.dataset.key;
      if (!key) return;
      for (const b of group.children) b.setAttribute('aria-pressed', String(b === e.target));
      set(key);
    };
  }
  selectGroup('#shares', (p) => {
    position = p;
    redrawShares();
  });
  selectGroup('#relative', (p) => {
    rank = p;
    redrawRank();
  });
  if (sf)
    $('#scoring').onchange = (e) => {
      scoring = e.target.value;
      redrawShares();
    };
  $('#window').onchange = (e) => {
    horizon = e.target.value;
    redrawShares();
  };
  redrawShares();
  redrawRank();
}

function chart(box, rows, lines, format, note, picks, doc) {
  function coverage(i) {
    const q = rows[i].ktc;
    if (!q) return '';
    const playerCount = q.direct + '/' + doc.players + ' direct KTC players';
    const pickCount = q.pickDirect + '/' + doc.slots + ' direct KTC picks';
    // Even player shares depend on the pick quotes in the total budget.
    const shares = format === pct;
    const partial = q.direct < doc.players || (shares && q.pickDirect < doc.slots);
    const counts = !shares ? playerCount : picks ? pickCount + ', ' + playerCount : playerCount + ', ' + pickCount;
    return (partial ? 'Estimated. ' : '') + counts;
  }
  const slider = box.querySelector('input'),
    svg = box.querySelector('svg');
  const end = rows.length - 1,
    W = box.clientWidth > 520 ? 650 : 344,
    H = 184,
    left = 46,
    right = W - 9,
    bottom = 157;
  const x = d3.scaleLinear([0, end], [left, right]);
  const marker = format === pct ? null : 1;
  const series = lines.map(([name, get]) => ({ name, values: rows.map(get) }));
  const numbers = series.flatMap((l) => l.values.filter(Number.isFinite));
  const y = d3
    .scaleLinear(
      [Math.min(marker ?? Infinity, ...numbers), Math.max(marker ?? -Infinity, ...numbers)],
      [bottom, 10],
    )
    .nice(4);
  const path = d3
    .line()
    .defined(Number.isFinite)
    .x((_, i) => x(i))
    .y(y);
  const axis = y
    .ticks(4)
    .map(
      (
        t,
      ) => `<line x1="${left}" x2="${right}" y1="${y(t)}" y2="${y(t)}" stroke="var(--${t === marker ? 'control' : 'line'})"/>
 <text x="${left - 6}" y="${y(t) + 4}" text-anchor="end">${format === pct ? t + '%' : +t.toFixed(2) + '×'}</text>`,
    )
    .join('');
  const dates = rows
    .map(({ month: m }, i) => {
      const year = Number(m.slice(0, 4));
      if (!m.endsWith('-01') || (W < 500 && year % 2) || i < 3) return '';
      return `<text x="${x(i)}" y="178" text-anchor="middle">Jan ’${year % 100}</text>`;
    })
    .join('');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.innerHTML =
    axis +
    dates +
    series
      .map(({ values }, i) => {
        const j = values.findLastIndex(Number.isFinite);
        let segments = '';
        if (i === 0) {
          for (let n = 1; n < values.length; n++) {
            if (!Number.isFinite(values[n-1]) || !Number.isFinite(values[n])) continue;
            const inferred = [n-1,n].some(idx => coverage(idx).startsWith('Estimated'));
            segments += `<line class="trace t0" x1="${x(n-1)}" y1="${y(values[n-1])}" x2="${x(n)}" y2="${y(values[n])}" stroke-dasharray="${inferred ? '4 3' : 'none'}"/>`;
          }
        } else segments = `<path class="trace t${i}" d="${path(values)}"/>`;
        return `${segments}<circle class="t${i}" cx="${x(j)}" cy="${y(values[j])}" r="3"/>`;
      })
      .join('') +
    '<g></g>';
  box.querySelector('.take').innerHTML = note;
  const readout = box.querySelector('.readout');
  function show(i) {
    const label = month(rows[i].month);
    readout.innerHTML =
      `<strong>${label}</strong>` +
      series
        .map(
          ({ name, values }, n) =>
            `<span class="t${n}">${name} <b>${Number.isFinite(values[i]) ? format(values[i]) : '—'}</b></span>`,
        )
        .join('') + '<small>' + coverage(i) + '</small>';
    slider.value = i;
    slider.setAttribute('aria-valuetext', [...readout.children].map((el) => el.textContent).join(', '));
    svg.querySelector('g').innerHTML =
      `<line x1="${x(i)}" x2="${x(i)}" y1="8" y2="${bottom}" stroke="var(--control)"/>` +
      series
        .map(({ values }, n) =>
          Number.isFinite(values[i])
            ? `<circle class="t${n}" cx="${x(i)}" cy="${y(values[i])}" r="4" stroke="var(--bg)" stroke-width="1.5"/>`
            : '',
        )
        .join('');
  }
  const initial = slider.hasAttribute('max') ? +slider.value : end;
  slider.max = end;
  slider.oninput = () => show(+slider.value);
  svg.onpointerdown = svg.onpointermove = (e) => {
    if (e.type === 'pointermove' && e.pointerType === 'touch' && !e.buttons) return;
    const rect = svg.getBoundingClientRect();
    show(
      Math.round(
        x
          .copy()
          .clamp(true)
          .invert(((e.clientX - rect.left) * W) / rect.width),
      ),
    );
  };
  show(initial);
}
