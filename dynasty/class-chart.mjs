import { scoutIndex } from './age-series.mjs';
// A shared scale for the whole position. The selected line stays legible in
// a crowd. Single-player cards and the grid use these same paths and bands.
const fixed = (v) => (Number.isFinite(v) ? v.toFixed(2) : '—');
const swatch = (i) =>
  i < 6 ? 'var(--track' + i + ')' : 'hsl(' + ((137 * i + 44) % 360) + ', 75%, var(--track-lightness))';
// Age and rank use the same grid, middle half, median and top-decile line.
// Reference rows are [x, sample size, p25, p50, p75, p90].
function referencePlot(w, x, y, ref) {
  const path = (rows) => rows.map(([a, v]) => x(a).toFixed(1) + ',' + y(v).toFixed(1)).join(' ');
  const points = (k) => ref.map((r) => [r[0], r[k]]);
  const trace = (rows, color, sw, dash = '') =>
    `<polyline fill="none" stroke="${color}" stroke-width="${sw}" stroke-dasharray="${dash}" points="${path(rows)}"/>`;
  let svg = y
    .ticks(5)
    .map(
      (n) =>
        `<line x1="35" x2="${w - 10}" y1="${y(n)}" y2="${y(n)}" stroke="${n === 0 ? 'var(--control)' : 'var(--line)'}"/>
     <text x="30" y="${y(n) + 4}" text-anchor="end">${+n.toFixed(2)}</text>`,
    )
    .join('');
  if (ref.length)
    svg +=
      `<polygon fill="var(--sub)" fill-opacity=".14" points="${path([...points(2), ...points(4).reverse()])}"/>` +
      trace(points(3), 'var(--sub)', 1.3) +
      trace(points(5), 'var(--sub)', 1, '4 4');
  return { grid: svg, trace };
}

export function comparison(list, s, chart, band, unit, order = s.order) {
  const metric = +s.metric;
  const available = list
    .map((player) => {
      const pts = (chart.series[player.id] || [])
        .filter((a) => Number.isFinite(a[0]) && Number.isFinite(a[1 + metric]))
        .map((a) => ({ age: a[0], value: a[1 + metric], ok: a.at(-1) }))
        .sort((a, b) => a.age - b.age);
      return { player, pts };
    })
    .filter((t) => t.pts.length);
  if (!available.length) return hint('No dated seasons for this group.');
  const identity = [s.year, s.pos, order, s.count || 6].join('/');
  if (s.groupKey !== identity) {
    s.groupKey = identity;
    s.customTracks = false;
    s.tracks = available.slice(0, s.count || 6).map((t) => t.player.id);
    if (s.focusPlayer && available.some((t) => t.player.id === s.focusPlayer)) {
      if (!s.tracks.includes(s.focusPlayer)) {
        s.tracks.push(s.focusPlayer);
        s.customTracks = true;
      }
      s.chosen = s.focusPlayer;
    } else s.chosen = '';
    delete s.focusPlayer;
  } else if (!s.customTracks) {
    // Availability can change when a metric excludes uncounted seasons.
    s.tracks = available.slice(0, s.count || 6).map((t) => t.player.id);
  }
  // A player added by hand or from a card belongs in the same order as the class.
  const tracked = new Set(s.tracks);
  const shown = available.filter((t) => tracked.has(t.player.id));
  if (!shown.length) shown.push(available[0]);
  const opts = available
    .filter((t) => !shown.includes(t))
    .map((t) => t.player)
    .sort((a, b) => a.n.localeCompare(b.n))
    .map((p) => [p.id, p.n]);
  const sections = s.ranked ? '' :
    '<div class="roomTools trackControls">' +
    select(
      'trackCount',
      'Players on one chart',
      [
        [6, 'Top 6'],
        [12, 'Top 12'],
        [99, 'All players'],
      ],
      s.count || 6,
    ) +
    (opts.length ? select('addTrack', 'Add player', [['', 'Add player…'], ...opts], '') : '') +
    '<button type="button" data-reset-tracks>Reset</button></div>';
  const legend = shown
    .map(
      ({ player: p }, i) =>
        `<div class="trackKey" style="--ink:${swatch(i)}">
      <button type="button" data-track="${i}" aria-pressed="false"><i></i>${s.ranked ? p.p + p.rank + ' ' : order === 'slot' && Number.isFinite(p.slot) ? '#' + p.slot + ' ' : ''}${esc(p.n)}</button>
      ${!s.ranked && shown.length > 1 ? `<button type="button" data-remove-track="${p.id}" aria-label="Remove ${esc(p.n)}">×</button>` : ''}
    </div>`,
    )
    .join('');
  const index = Math.max(
    0,
    shown.findIndex((t) => t.player.id === s.chosen),
  );
  const offset = 2 + metric * 4;
  const ref = band.map((b) => [b[0], b[1], ...b.slice(offset, offset + 4)]);
  const data = { shown: shown.map(({ player: p, pts }) => [p.id, p.n, pts]), ref, index, unit };
  return (
    '<section class="ageCompare" aria-label="Class production by age">' +
    '<div class="trackHeading"><strong>' +
    esc(unit) +
    '</strong><small>' +
    shown.length +
    ' of ' +
    (s.ranked ? list.length : available.length) +
    ' ' +
    s.pos +
    's</small></div>' +
    sections +
    '<div class="trackLayout"><div><div class="trackCanvas" tabindex="0" role="group" aria-label="Production by age. Left and right change season, up and down change player." data-chart="' +
    esc(JSON.stringify(data)) +
    '"></div><div class="trackNote" aria-live="polite"></div></div>' +
    '<div class="trackKeys">' +
    legend +
    '</div></div>' +
    hint(
      (s.ranked && available.length < list.length ? 'No qualifying seasons for ' +
        list.filter(p => !available.some(t => t.player.id === p.id)).map(p => esc(p.n)).join(', ') + '. ' : '') +
      (s.ranked ? 'The top grades exclude draft capital. Lines show qualifying seasons against ' +
        (s.pos === 'TE' ? 'first- and second-round' : 'first-round') + ' picks. ' : '') +
      'Tap a point or name to highlight a player. The line in the shaded middle half is the median. Dashes mark the top 10%.' +
      (s.ranked ? '' : ' Open dots are excluded seasons.'),
    ) +
    '</section>'
  );
}

let observer;
export function mountComparison(root, s, save, redraw, playerLink) {
  const panel = root.querySelector('.ageCompare');
  observer?.disconnect();
  if (!panel) return;
  const holder = panel.querySelector('.trackCanvas');
  const { shown, ref, index, unit } = JSON.parse(holder.dataset.chart);
  let focus = index,
    season = shown[index][2].length - 1;
  function choose(i, j = shown[i][2].length - 1) {
    focus = i;
    season = j;
    s.chosen = shown[i][0];
    save();
    draw();
  }
  function edit(where) {
    save();
    redraw(where);
  }
  panel.onchange = (e) => {
    e.stopPropagation();
    if (e.target.id === 'trackCount') {
      s.count = +e.target.value;
      delete s.groupKey;
      edit('#trackCount');
    } else if (e.target.id === 'addTrack' && e.target.value) {
      s.customTracks = true;
      s.chosen = e.target.value;
      s.tracks = [s.chosen, ...shown.map((t) => t[0])];
      edit('#addTrack');
    }
  };
  panel.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const { track, removeTrack, resetTracks } = b.dataset;
    if (track != null) choose(+track);
    if (removeTrack) {
      s.customTracks = true;
      s.tracks = shown.map((t) => t[0]).filter((id) => id !== removeTrack);
      edit('[data-track="0"]');
    }
    if (resetTracks != null) {
      s.count = 6;
      delete s.groupKey;
      edit('[data-reset-tracks]');
    }
  };
  holder.onkeydown = (e) => {
    if (e.key === 'ArrowLeft') choose(focus, Math.max(0, season - 1));
    else if (e.key === 'ArrowRight') choose(focus, Math.min(shown[focus][2].length - 1, season + 1));
    else if (e.key === 'ArrowUp') choose((focus + shown.length - 1) % shown.length);
    else if (e.key === 'ArrowDown') choose((focus + 1) % shown.length);
    else return;
    e.preventDefault();
  };
  function draw() {
    if (!holder.isConnected || !holder.clientWidth) return;
    const w = holder.clientWidth,
      h = Math.max(234, Math.min(338, w * 0.66)),
      plotBottom = h - 43,
      pts = shown.flatMap((t) => t[2]);
    const x = d3.scaleLinear(
      [
        Math.floor(Math.min(...pts.map((t) => t.age), ...ref.map((r) => r[0])) * 2) / 2 - 0.2,
        Math.ceil(Math.max(...pts.map((t) => t.age), ...ref.map((r) => r[0])) * 2) / 2 + 0.2,
      ],
      [38, w - 16],
    );
    const values = [...pts.map((t) => t.value), ...ref.flatMap((r) => r.slice(2))];
    const y = d3.scaleLinear([Math.min(0, ...values), Math.max(1, ...values)], [plotBottom, 14]).nice(5);
    const { grid, trace } = referencePlot(w, x, y, ref);
    let svg = grid;
    for (const n of x.ticks(Math.floor(w / 45))) svg += `<text x="${x(n)}" y="${h - 24}">${n}</text>`;
    svg += `<text x="${w / 2}" y="${h - 6}">Age on Sept 1</text>`;
    const targets = [];
    for (const i of [...shown.keys()].filter((i) => i !== focus).concat(focus)) {
      const [, name, seasons] = shown[i],
        active = i === focus,
        ink = swatch(i);
      svg += `<g data-path="${i}" opacity="${active ? 1 : shown.length > 6 ? 0.34 : 0.7}"><title>${esc(name)}</title>`;
      let prev;
      seasons.forEach((q, j) => {
        if (prev?.ok && q.ok && q.age - prev.age <= 1.5)
          svg += trace(
            [
              [prev.age, prev.value],
              [q.age, q.value],
            ],
            ink,
            active ? 3 : 1.7,
          );
        prev = q;
        targets.push([x(q.age), y(q.value), i, j]);
      });
      for (const q of seasons)
        svg += `<circle cx="${x(q.age)}" cy="${y(q.value)}" r="${active ? 4.3 : 2.8}" stroke="${ink}" fill="${q.ok ? ink : 'var(--bg)'}"/>`;
      svg += '</g>';
    }
    const [id, name, seasons] = shown[focus],
      q = seasons[season];
    svg += `<circle cx="${x(q.age)}" cy="${y(q.value)}" r="8" stroke="var(--text)" fill="none" stroke-width="1.5"/>`;
    holder.innerHTML = `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(unit)} by age for ${shown.length} players">${svg}</svg>`;
    const b = ref.find((r) => r[0] === Math.round(q.age * 2) / 2);
    panel.querySelector('.trackNote').innerHTML =
      playerLink(id, name) +
      ' · age ' +
      q.age.toFixed(2) +
      ' · <b>' +
      (+s.metric === scoutIndex(s.pos) && q.value > 0 ? '+' : '') +
      fixed(q.value) +
      '</b>' +
      (q.ok ? '' : ' (excluded)') +
      (b
        ? '<br>Age ' +
          b[0] +
          ' median ' +
          b[3] +
          ' · middle half ' +
          b[2] +
          ' to ' +
          b[4] +
          ' · ' +
          b[1] +
          ' seasons'
        : '<br>No reference band at this age.');
    panel
      .querySelectorAll('[data-track]')
      .forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.track === focus)));
    holder.onclick = (e) => {
      const r = holder.querySelector('svg').getBoundingClientRect();
      let best = 22,
        pick;
      for (const [cx, cy, i, j] of targets) {
        const dist = Math.hypot(
          ((e.clientX - r.left) * w) / r.width - cx,
          ((e.clientY - r.top) * h) / r.height - cy,
        );
        if (dist <= best) {
          best = dist;
          pick = [i, j];
        }
      }
      if (pick) choose(...pick);
    };
  }
  observer = new ResizeObserver(draw);
  observer.observe(holder);
  draw();
}

// On the Board a point is one player. Selecting anywhere in its column
// works even when two grades are nearly identical on a narrow screen.
export function mountGradePlot(panel, s, save, playerLink) {
  observer?.disconnect();
  const holder = panel.querySelector('.gradePlot');
  const { players, ref } = JSON.parse(holder.dataset.chart);
  const note = panel.querySelector('.trackNote');
  const last = players.length - 1;
  let focus = Math.max(0, players.findIndex(r => r.id === (s.scoutPlayer || s.focusPlayer)));
  function select(i) {
    const next = Math.min(last, Math.max(0, i));
    if (next === focus && (!s.focusPlayer || s.scoutPlayer)) return;
    focus = next;
    s.scoutPlayer = players[focus].id;
    save();
    draw();
  }
  function draw() {
    if (!holder.isConnected || !holder.clientWidth) return;
    const w = holder.clientWidth, h = Math.max(206, Math.min(308, w * .6)), base = h - 38;
    const x = d3.scalePoint(players.map((_, i) => i + 1), [40, w - 16]);
    const high = Math.max(1, ...players.map(r => r.college), ...ref.map(b => b[5]));
    const y = d3.scaleLinear([0, high], [base, 13]).nice(5);
    const { grid, trace } = referencePlot(w, x, y, ref);
    const ink = 'var(--ink)';
    const curve = players.map((r, i) => [i + 1, r.college]);
    const r = players[focus], place = focus + 1, band = ref[focus];
    const label = s.p === 'All' ? '#' + r.rank + ' · ' + r.p : r.p + r.rank;
    let svg = grid + trace(curve, ink, 3);
    for (const [spot, v] of curve) {
      svg += dot(x(spot), y(v), 4, ink, 'var(--bg)', 1);
      svg += txt(x(spot), base + 17, players[spot - 1].rank);
    }
    svg += dot(x(place), y(r.college), 8, 'none', 'var(--text)', 1.6) +
      txt(w / 2, h - 3, s.p === 'All' ? 'Class rank' : s.p + ' rank');
    holder.innerHTML = `<svg aria-hidden="true" viewBox="0 0 ${w} ${h}">${svg}</svg>`;
    holder.setAttribute('aria-valuenow', place);
    holder.setAttribute('aria-valuetext', label + ', ' + r.n + ', ' + fixed(r.college) +
      ' grade points' + (band ? ', median ' + fixed(band[3]) : ''));
    note.innerHTML = '<div><strong>' + label + '</strong> ' + playerLink(r.id, r.n) +
      '<b>' + fixed(r.college) + ' pts</b></div>' +
      (band ? 'Median ' + fixed(band[3]) + ' · Middle 50% ' + fixed(band[2]) + '–' + fixed(band[4])
        : 'No other class reaches this rank.');
    const selected = s.scoutPlayer || s.focusPlayer || r.id;
    panel.querySelectorAll('button.scoutRow').forEach(b =>
      b.classList.toggle('pickedRow', b.dataset.do === 'college:' + selected));
    const inspect = e => {
      const box = holder.getBoundingClientRect();
      const px = (e.clientX - box.left) * w / box.width;
      select(d3.leastIndex(curve, ([i]) => Math.abs(px - x(i))));
    };
    holder.onclick = inspect;
    holder.onpointermove = e => {
      if (e.pointerType === 'mouse' || e.buttons) inspect(e);
    };
  }
  holder.onkeydown = e => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') select(focus - 1);
    else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') select(focus + 1);
    else if (e.key === 'Home') select(0);
    else if (e.key === 'End') select(last);
    else return;
    e.preventDefault();
  };
  observer = new ResizeObserver(draw);
  observer.observe(holder);
  draw();
}
