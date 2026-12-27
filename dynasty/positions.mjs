import { assessment, rule } from './assessment.mjs';
import { mountCurve, positionPrices } from './curves.mjs';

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
    all = doc.months;
  const rows = all.slice(all.findIndex((x) => x.ktc));
  const scoringControl = sf
    ? `<select id="scoring" aria-label="TE scoring for every month">
 <option value="live">Desk · TE 1.00 all years</option><option value="current">What if TE 1.25</option></select>`
    : '<span>1QB · TE 0.50</span>';
  const priced = curves?.assets.some((p) => p.t && p.k > 0 && p.p !== 'PICK');
  root.innerHTML = `
 <figure id="curves"></figure>
 ${priced ? `<details id="shares-now"><summary>Share of value by position</summary>
 <table id="position-shares" aria-label="Position shares and our price minus KTC dollars per team">
 <thead><tr><th scope="col">Pos</th><th scope="col">KTC</th><th scope="col">Ours</th><th scope="col">Gap/team</th></tr></thead>
 <tbody>${positionPrices(curves.assets)
   .map((g) => `<tr><th scope="row"><span class="badge ${g.pos}">${g.name}</span></th><td>${pct(100 * g.ktc)}</td><td>${pct(100 * g.ours)}</td><td class="${g.gap > 0 ? 'up' : 'down'}"><strong>${money(g.gap)}</strong></td></tr>`)
   .join('')}</tbody></table>
 <p class="take">Share of total value on ${shortDate(curves.dates.market)}, including three drafts. We divide the full gap by 12 teams. A positive gap means our estimate is higher, even when a trade would hurt your lineup.</p></details>` : ''}
 <details id="history"><summary>Position history through ${shortDate(doc.asOf)}</summary>
 <p class="take">This archived study uses an earlier model and only the next draft. Dashed KTC lines include estimates. Hindsight combines replayed prizes through ${doc.settlement.through} with an estimate of future earnings.</p>
 <div class="tools">${scoringControl}</div>
 <div id="checks"></div>
 ${figure('shares', 'Share of value', '<span>Shaded = no seasons earned</span>', roles, 'WR')}
 ${figure('relative', 'Price vs WR12', '<span>1× = same price</span>', ranks, 'WR24')}
 <details><summary>How the archive works</summary>
 <p>Each month follows ${doc.players} players and ${doc.slots} generic slots in the next draft. Missing KTC quotes use DynastyProcess data. We estimated KTC’s star premium from archived boards, sometimes using later quotes for missing players. That limits what the charts can tell us about future trades.</p>
 <p>Forecasts cover five seasons plus an adjustment for later years. Each September advances the first forecast season. At the NFL draft, rookies replace picks and we add the following draft.</p>
 <p>Hindsight follows those same assets, discounting prizes and the August 2026 model estimate by 8% a year. Picks keep their rookies’ earnings. We used historical rookie order through 2025 and August DynastyProcess order for 2026. Unpriced players get zero remaining value.</p>
 <p>${sf ? 'The TE option changes forecasts and replayed prizes for every month. Desk uses 1.00 per catch. The 1.25 option is hypothetical. KTC stays on superflex with TE+.' : 'Die Nasty uses half a point per catch and KTC’s 1QB list.'} NFL inputs stop at Week ${doc.week} of 2026.</p>
 </details></details>`;
  mountCurve($('#curves'), curves);
  let scoring = 'live',
    position = 'WR',
    rank = 'WR24';
  function table() {
    $('#checks').innerHTML = scoring === 'live'
      ? '<details class="review"><summary>Forecast errors vs DynastyProcess</summary>' +
        hint('This separate check uses August player prices and April firsts and seconds. We counted five to seven seasons of replayed prizes and no resale. Confidence grades refer to those earlier market prices.') +
        hint(rule) +
        roles.map(p => '<details class="review"><summary>' + role(p) + ' · ' + esc(doc.audit[p].grade) + ' · ' +
          esc(doc.audit[p].verdict) + '</summary>' + assessment(doc.audit[p]) + '</details>').join('') + '</details>'
      : hint('We checked pricing errors only under the Desk’s 1.00 rule.');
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
    const name = position === 'PICK' ? 'Pick' : position;
    const dollars = (v) => '$' + Math.round(v).toLocaleString('en-US');
    function explain(r) {
      const detail = split(r);
      if (!detail) {
        if (!r.ktc) return '';
        return 'Forecast only after August 2026.';
      }
      const { cash, left, fraction } = detail;
      return name + ' value includes ' + dollars(cash) + ' earned (' + pct(100 * fraction) +
        ') and ' + dollars(left) + ' estimated (' + pct(100 * (1 - fraction)) + ').';
    }
    const summary = (r) => {
      if (!r.ktc) return 'No KTC board for this month.';
      const gap = r.ktc[scoring][position] - r.ktc.share[position];
      return month(r.month) + ' ' + name + ' share ' + (Math.abs(gap) < 0.05 ? 'matches KTC to within 0.1 percentage points.' :
        'is ' + Math.abs(gap).toFixed(1) + ' percentage points ' + (gap > 0 ? 'above' : 'below') + ' KTC in our forecast.');
    };
    chart(
      $('#shares'),
      rows,
      [
        ['KTC', (r) => r.ktc?.share[position]],
        ['Our forecast', (r) => r.ktc?.[scoring][position]],
        ['Hindsight', (r) => split(r)?.share],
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
  // The charts measure their width, so draw them once the section is open.
  $('#history').addEventListener('toggle', () => {
    redrawShares();
    redrawRank();
  }, { once: true });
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
