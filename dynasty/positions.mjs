import { assessment, rule } from './assessment.mjs';
import { mountCurve } from './curves.mjs';

// Aggregate snapshots only. One scoring scenario for the whole line and its lifetime settlement.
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
  const scoringControl = sf
    ? `<select id="scoring" aria-label="TE scoring for every month">
 <option value="live">Desk · TE 1.00 all years</option><option value="current">What if TE 1.25</option></select>`
    : '<span>1QB · TE 0.50</span>';
  root.innerHTML = `
 <div class="section"><a href="#insights">‹ All insights</a><a href="#players">Players</a></div>
 <figure id="curves"></figure>
 <div class="section"><h2>Position history</h2>${scoringControl}</div>
 <p class="hint">Through ${shortDate(doc.asOf)}. This study uses one draft class of ${doc.slots} generic picks. Gaps compare lifetime model value with KTC’s share per team. It uses raw KTC scores without the star premium in the curves above, so the gaps aren’t comparable.</p>
 <table id="position-shares" aria-label="Position shares and model minus KTC dollars per team">
 <thead><tr><th scope="col">Pos</th><th scope="col">KTC</th><th scope="col">Model</th><th scope="col">Gap/team</th><th scope="col">95% range</th></tr></thead>
 <tbody></tbody></table>
 <p class="hint" id="quotecheck"></p>
 <p class="take" id="split"></p>
 <p class="hint">Positive means the model assigns more discounted winnings than KTC’s share of the same budget. Ranges vary the player mix. They don’t predict trade profits. In the history charts, dashes show estimated KTC prices.</p>
 <div id="checks"></div>
 ${figure('shares', 'Share of value', '<span>Shaded = all estimated</span>', roles, 'WR')}
 ${figure('relative', 'Price relative to WR12', '<span>1× = same price</span>', ranks, 'WR24')}
 <details><summary>How to read the numbers</summary>
 <p>Each month prices ${doc.players} players across 12 teams and the next draft’s first 48 picks. The model and payout lines follow the same names as KeepTradeCut (KTC). Missing quotes in older archives use earlier DynastyProcess prices. The closing KTC board is complete for these players and picks.</p>
 <p>The model uses today’s method with information available then. It discounts five seasons at 8% a year and adjusts for later years. Kickoff rolls the first forecast season forward. At the NFL draft we replace picks with players and add next year’s picks. Every date uses generic pick slots, so the totals can differ from the draft class and player prices in Redux.</p>

 <p>Lifetime follows the original assets. We add extra prizes from replaying completed full seasons through 2025 to our August 2026 estimate of what remains. Each amount is discounted to the board at 8% a year. Each position’s share uses all five groups’ combined lifetime dollars as the denominator. In shaded months this group has no completed seasons. The lifetime line ends in August, before the 2026 season.</p>
 <p>A pick keeps its rookie’s earnings and remaining value in the picks group. We use the historical rookie order through 2025 and August DynastyProcess rookie order for 2026. The 2027 slots still have a year to wait. An unpriced player adds zero remaining value.</p>
 <p>${sf ? 'TE scoring applies to the model and payouts across every month. Redux uses 1.00 per catch. The 1.25 option is hypothetical.' : 'Die Nasty uses half a point per catch throughout.'} Market quotes stay on the standard ${sf ? 'superflex' : '1QB'} board. NFL inputs stop at Week 14 of 2026.</p>
 </details>`;
  mountCurve($('#curves'), curves);
  let scoring = 'live',
    position = 'WR',
    rank = 'WR24';
  function table() {
    const g = doc.today['ktc-' + doc.players][scoring];
    $('#position-shares tbody').innerHTML = roles
      .map((p) => {
        const v = g.perTeam[p];
        return `<tr><th scope="row"><span class="badge ${p}">${role(p)}</span></th><td>${pct(last.ktc.share[p])}</td><td>${pct(g.share[p])}</td><td class="${v > 0 ? 'up' : 'down'}"><strong>${money(v)}</strong></td><td>${g.composition95[p].map(money).join(' to ')}</td></tr>`;
      })
      .join('');
    $('#checks').innerHTML = scoring === 'live'
      ? '<details class="review"><summary>Who priced each position better?</summary>' +
        hint('The checks use DynastyProcess prices in older August comparisons and April firsts and seconds for picks. They test the direction of the gap, not today’s exact KTC price. We grade against five to seven full seasons of prizes, with no closing estimate.') +
        hint(rule) +
        roles.map(p => '<details class="review"><summary>' + role(p) + ' · ' + esc(doc.audit[p].grade) + ' · ' +
          esc(doc.audit[p].verdict) + '</summary>' + assessment(doc.audit[p]) + '</details>').join('') + '</details>'
      : hint('We checked pricing errors only under the Desk’s 1.00 rule.');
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
    const key = scoring === 'current' ? 'premiumLifetime' : 'lifetime';
    function split(r) {
      const book = r.ktc?.[key];
      if (!book) return null;
      const [cash, left] = book[position];
      const total = Object.values(book).reduce((sum, [a, b]) => sum + a + b, 0);
      return { cash, left, share: 100 * (cash + left) / total, fraction: cash / (cash + left) };
    }
    const paid = rows.findLast((r) => split(r)?.cash > 0);
    const name = position === 'PICK' ? 'Pick' : position;
    const dollars = (v) => '$' + Math.round(v).toLocaleString('en-US');
    function explain(r) {
      const detail = split(r);
      if (!detail) {
        if (!r.ktc) return '';
        const prior = split(paid);
        return 'Forecast only after August 2026. Last board with ' + name + ' earnings (' + month(paid.month) +
          ') had ' + pct(prior.share) + ' lifetime share, ' + pct(100 * prior.fraction) + ' earned and ' +
          pct(100 * (1 - prior.fraction)) + ' estimated.';
      }
      const { cash, left, fraction } = detail;
      return name + ' value includes ' + dollars(cash) + ' earned (' + pct(100 * fraction) +
        ') and ' + dollars(left) + ' estimated (' + pct(100 * (1 - fraction)) + ').';
    }
    const summary = (r) => {
      if (!r.ktc) return 'No KTC board for this month.';
      const market = r.ktc.share[position], model = r.ktc[scoring][position];
      return month(r.month) + ' ' + name + ' share is <strong>' + pct(model) + '</strong> in our model vs <strong>' +
        pct(market) + '</strong> on KTC. Recent boards track our model because we estimate most of the value left.';
    };
    chart(
      $('#shares'),
      rows,
      [
        ['KTC', (r) => r.ktc?.share[position]],
        ['Model', (r) => r.ktc?.[scoring][position]],
        ['Lifetime', (r) => split(r)?.share],
      ],
      pct, summary, position === 'PICK', doc, explain,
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
  redrawShares();
  redrawRank();
}

function chart(box, rows, lines, format, note, picks, doc, explain) {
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
  const firstEstimate = rows.findIndex((r) => (picks ? r.draft : r.first) > doc.settlement.through);
  const shade = explain && firstEstimate > 0
    ? `<rect x="${x(firstEstimate)}" y="8" width="${right - x(firstEstimate)}" height="${bottom-8}" fill="var(--brand)" opacity=".14"/>`
    : '';
  svg.innerHTML =
    shade + axis +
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
  const take = box.querySelector('.take'), settlement = box.querySelector('.settlement');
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
    take.innerHTML = explain ? note(rows[i]) : note;
    settlement.textContent = explain ? explain(rows[i]) : '';
    slider.value = i;
    slider.setAttribute('aria-valuetext', [...readout.children].map((el) => el.textContent).concat(settlement.textContent || []).join(', '));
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
