import { CAP, MIXES, SKILL, model, likelyPrice, stopPrice, priceGap } from './model.mjs';

const $ = selector => document.querySelector(selector);
const main = $('main');
const theme = $('#theme');
const positions = ['QB', 'RB', 'WR', 'TE'];
const groups = positions.slice(0, 3);
const keeperLimit = 3;
const reserve = ['Kicker', 'Defense'];
const least = 0.5; // the smallest salary and bid step
const titles = { plan: 'Plan', prices: 'Prices', draft: 'Draft room', keepers: 'Keepers' };
let data, facts, math, board, team, others, room;

function paint() {
  const light = document.documentElement.dataset.theme === 'light';
  theme.ariaLabel = `Switch to ${light ? 'dark' : 'light'} theme`;
}
paint();
theme.onclick = () => {
  const root = document.documentElement;
  root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
  try { localStorage.setItem('desk.theme', root.dataset.theme); } catch {}
  paint();
};

const cash = n => '$' + (n % 1 ? n.toFixed(2) : n);
const signed = (n, unit = '', digits = 0) => {
  const abs = Math.abs(n).toFixed(digits);
  return (+abs === 0 ? '' : n > 0 ? '+' : '−') + unit + abs;
};
const tone = n => n > 0 ? 'up' : n < 0 ? 'down' : '';
const badge = (pos, label = pos) => `<span class="badge ${pos}">${label}</span>`;
const head = label => `<div class="section"><h2>${label}</h2></div>`;
const note = words => `<p class="hint">${words}</p>`;
const legend = (a, b) => `<span class="key"><i></i>${a}<i></i>${b}</span>`;
const tableHead = labels => `<thead><tr>${labels.map(t => `<th scope="col">${t}</th>`).join('')}</tr></thead>`;
const pct = n => `${100 * n}%`;
const escape = s => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

function planTable() {
  const axis = 50;
  return `<table class="spend" aria-label="Typical spending and plan by slot">
    <thead><tr><th scope="col">Slot</th><th scope="col">Range</th>
    <th scope="col">${legend('Typical', 'Plan')}<span class="scale"><span>$0</span>$${axis}</span></th></tr></thead>
    <tbody>${data.plan.map(({slot, g, v, lo, hi, typical}) => {
      const place = x => pct(x / axis);
      return `<tr><th scope="row">${badge(groups[g], escape(slot))}</th><td>$${lo}–${hi}</td>
        <td><div class="rail" role="img" aria-label="Typical ${typical == null ? 'unfilled' : cash(typical)}, plan $${v}">
        ${typical == null ? '' : `<span style="left:${place(Math.min(v, typical))};width:${place(Math.abs(typical - v))}"></span>
          <i style="left:${place(typical)}"></i>`}
        <i class="${typical === v ? 'same' : ''}" style="left:${place(v)}"></i></div></td></tr>`;
    }).join('')}</tbody></table><p class="special">Kicker and defense $1–2 each.${spare()}</p>`;
}

// Typical spots with no matching slot in the plan
function spare() {
  const seen = [0, 0, 0];
  return data.typical.filter(([g]) => ++seen[g] > data.plan.filter(p => p.g === g).length)
    .map(([g, v]) => ` The typical team's last spot is a $${v} ${['quarterback', 'back', 'receiver'][g]}.`).join('');
}

function bands() {
  function shade(row, pos) {
    if (row.label === '$1' || row.per[pos] == null) return '';
    const ratio = row.per[pos] / facts.par;
    if (ratio >= 1.25) return ratio >= 1.6 ? 'rise deep' : 'rise';
    if (ratio <= 0.75) return ratio <= 0.6 ? 'fall deep' : 'fall';
    return '';
  }
  return `<table class="bands" aria-label="Points a week added by price">
    ${tableHead(['Price', ...positions])}<tbody>${data.bands.map(row =>
      `<tr><th scope="row">${escape(row.label)}</th>${positions.map(p =>
        `<td class="${shade(row, p)}">${row[p]?.toFixed(1) ?? '–'}</td>`).join('')}</tr>`
    ).join('')}</tbody></table>` +
    note(`Points a week added to a typical lineup, ${data.allen[0][0]}–${String(data.allen.at(-1)[0]).slice(-2)}. Shading shows value for the price. Quarterbacks exclude Josh Allen.`);
}

const average = xs => xs.reduce((sum, v) => sum + v, 0) / xs.length;
const chart = (id, title, key = '') => `<div class="chart"><h4>${title}</h4>${key}<div class="graph" id="${id}"></div></div>`;
const lineKey = (names, extra = '') => `<div class="keys">${names.map((name,i) =>
  `<span><svg width="22" height="10" aria-hidden="true"><path class="series s${i}" d="M1 5H21"/></svg>${name}</span>`).join('')}${extra}</div>`;

// Seasons from before the auctions on file rest on estimated prices, so their graphs say so.
const real = year => data.sales.some(row => row[3] === year);
const season = year => real(year) ? year : year + '*';
const estimated = () => note(`* Estimated prices. The auctions on file start in ${Math.min(...data.sales.map(row => row[3]))}.`);

function pairs(title, rows, [first, second, heading], percent = false) {
  const values = rows.flatMap(r => r.slice(1));
  const low = Math.floor(Math.min(-1, ...values)), high = Math.ceil(Math.max(1, ...values));
  const place = v => pct((v-low)/(high-low));
  const format = (v, digits = 1) => signed(v,'',digits) + (percent ? '%' : '');
  return `<div class="chart gains"><h4>${title}</h4>${legend(first, second)}
    <div class="pair"><span></span><div class="scale">${format(low,0)}<span style="left:${place(0)}">0</span>${format(high,0)}</div>${heading}</div>
    ${rows.map(([year, a, b]) => `<div class="pair" role="img" aria-label="${year}. ${first} ${format(a)}, ${second} ${format(b)}">
      <span>${year}</span><div class="rail" style="--zero:${place(0)}">
        <span style="left:${place(Math.min(a,b))};width:${pct(Math.abs(a-b)/(high-low))}"></span>
        <i style="left:${place(a)}"></i><i class="${Math.abs(a-b) < (high-low)*.035 ? 'close' : ''}" style="left:${place(b)}"></i></div>${format(b)}</div>`).join('')}</div>`;
}

function gains() {
  const {years, plan, blind} = data.seasons;
  const rows = years.map((year,i) => [season(year), plan[i], blind[i]]);
  rows.push(['Average', average(plan), facts.gain.blind]);
  return pairs('What the best split gained each season, points a week', rows, ['Looking back', 'Tested blind', 'Blind']) + estimated();
}

function bars(series, {highlight, key = '', format = v => signed(v,'',1), wide = false} = {}) {
  const values = series.flatMap(([, rows]) => rows.map(r => r[1]));
  const min = Math.min(0, ...values), max = Math.max(0, ...values);
  const x = v => pct((v - min) / (max - min || 1));
  return series.map(([label, rows]) => {
    const best = Math.max(...rows.map(r => r[1]));
    const alt = rows.map(([name,v]) => `${escape(name)} ${format(v)}`).join(', ');
    return `<div class="chart bars ${wide || series.length > 1 ? 'long-labels' : ''}" role="img" aria-label="${label}. ${alt}">
      <h4>${label}</h4>${key}${rows.map(([name,value],i) =>
      `<div class="bar-row"><span>${escape(name)}</span><div style="--zero:${x(0)}">
        <span class="${(highlight ? highlight(i) : value === best) ? 'best' : ''}" style="left:${x(Math.min(0, value))};width:${pct(Math.abs(value) / (max-min || 1))}"></span>
        <b class="${value < 0 ? 'negative' : ''}" style="left:${x(value)}">${format(value)}</b>
      </div></div>`).join('')}</div>`;
  }).join('');
}

function tightEnds() {
  const {years, te} = data.seasons;
  const early = years.filter((_,i) => te[i][1]);
  const key = `<div class="keys"><span><i class="swatch"></i>Travis Kelce, ${early[0]}–${String(early.at(-1)).slice(-2)}</span><span><i class="swatch other"></i>Other years</span></div>`;
  return bars([['Top tight end minus the five receivers nearest in price, points a week', years.map((year,i) => [season(year), te[i][0]])]],
    {key, highlight: i => te[i][1]}) + estimated();
}

// The replay against the league's real standings
function reality() {
  return `<table class="bands" aria-label="Average points a week, replayed and real">
    ${tableHead(['Season', 'Replay', 'Real league'])}<tbody>${facts.real.map(([year, replay, real]) =>
      `<tr><th scope="row">${year}</th><td>${replay.toFixed(1)}</td><td>${real.toFixed(1)}</td></tr>`).join('')}</tbody></table>`;
}

function columns(title, rows, key = '') {
  const peak = Math.max(...rows.map(row => row[1]));
  const alt = rows.map(([label,v,other]) => `${label} ${v}${other == null ? '' : ', other top five ' + other}`);
  return `<div class="chart" role="img" aria-label="${title}. ${alt.join('. ')}"><h4>${title}</h4>${key}
    <div class="seasons">${rows.map(([label,v,other]) => `<div>
      <b>${other == null ? v : v.toFixed(1)}</b><span style="height:${96*v/peak}px"></span>
      ${other == null ? '' : `<i style="bottom:${96*other/peak}px"></i>`}
      <small>${label}</small></div>`).join('')}</div></div>`;
}

function seasons() {
  return columns('Points a week, missed games included', data.allen,
    '<div class="keys"><span><i class="swatch"></i>Josh Allen</span><span><i class="tick"></i>Average of the other top-five quarterbacks</span></div>') +
    chart('risk', 'Points a week over this plan by price paid', lineKey(['As he played', 'An off year']));
}

function story(label, claim, copy, figure = '') {
  return `<section class="story">${label ? head(label) : ''}<h3>${claim}</h3><p>${copy}</p>${figure}</section>`;
}

function plan() {
  const { gain, trust, gaps, versus, shapes, flex, te, allenLow, allenHigh, allenStop, dollarsPerPoint, real, wins } = facts;
  const years = data.seasons.years.length;
  const [allenPrice, allenGain] = data.allenGain[1];
  const count = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
  const list = xs => xs.length < 2 ? xs.join('') : `${xs.slice(0,-1).join(', ')} and ${xs.at(-1)}`;
  const lean = gaps.filter(([, points, ahead]) => points >= 0.5 && ahead > years / 2)
    .map(([label, , ahead]) => `${escape(label).replace('–', ' to $')} (ahead in ${ahead} of ${years} seasons)`);
  const backs = flex.filter(([, points]) => points > 0.1).map(([price]) => cash(price));
  const cheap = Math.max(...te.map(([, points]) => Math.abs(points)));
  const firstYear = data.allen[0][0], lastYear = data.allen.at(-1)[0];
  const sales = [...new Set(data.sales.map(row => row[3]))];
  const off = real.map(([, replay, points]) => points - replay);
  return story(`Where the $${CAP} goes`,
    'Prices are close to fair, so no split wins by much.',
    `Looking back, this one beat a typical team by about ${Math.round(average([gain.rank, gain.sales]))} points a week. Rebuilt without the season it was scored on, ${gain.blind > 0.1 ? `it kept ${gain.blind}` : 'the edge was gone'}. The best simple split, picked the same way, ${gain.simple[0] > 0.1 ? `kept ${gain.simple[0]}` : 'did no better'}. Any one price can move within its range for less than a tenth of a point.`,
    planTable() + gains()) +
    story('Back or receiver?', 'Priced about evenly, with a lean to receivers.',
      `Receivers gave more from ${list(lean)}. The other prices were close. Use it as a tiebreaker.`,
      chart('bands-chart', 'Points a week added by price in dollars', lineKey(['Backs', 'Receivers'])) +
      `<details><summary>See the numbers</summary>${bands()}</details>` +
      bars([['Receiver minus back, points a week (seasons ahead)', gaps.map(([label, points, ahead]) => [`${label} (${ahead} of ${years})`, points])]],
        {wide: true, highlight: i => gaps[i][1] >= 0.5})) +
    story('Stars, scrubs or balanced?', 'One star back, not five in the middle.',
      `On the same money he beat five backs at $10 to $19 by ${versus.rb[0]} points a week, ahead in ${versus.rb[1]} of ${years} seasons. A $14 quarterback beat a $3 one by ${versus.qb[0]}, also ahead in ${versus.qb[1]}. No shape stood out for receivers.`,
      bars([['Quarterback, points a week over a typical team', shapes.qb], ['Backs', shapes.rb], ['Receivers', shapes.wr]])) +
    story('Do you need a plan?', 'Not much. Let the prices decide.',
      'These are the points a week you can expect to lose by forcing a split. The real auctions are too few to show that any plan beats another.',
      bars([['Points a week lost by sticking to a split', facts.forced]], {wide:true, format: v => signed(v,'',2)})) +
    story('Who plays flex?', `A receiver, about ${count[Math.round((1 - facts.flexBack) * 5)]} weeks in five.`,
      `At the same price a receiver came out ahead everywhere${backs.length ? ` but ${list(backs)}` : ''}.`,
      bars([['Receiver minus back, points a week', flex.map(([price, points]) => [cash(price), -points])]])) +
    story('Tight ends', 'No steady bargain.',
      `Up to $${te.at(-1)[0]}, a tight end landed within ${cheap} points a week of a receiver at the same price, usually behind. The top one paid off in Travis Kelce's 2020–22. Since then he's been about even with the receivers around his price.`, tightEnds()) +
    story('Josh Allen', 'The one player worth chasing.',
      `He has scored ${allenLow} to ${allenHigh} points a week for ${count[years]} straight seasons. At $${allenPrice} he added ${allenGain} points a week over this plan. In an off year, one fewer point a start and two more missed games, he'd still break even at $${allenStop}.`,
      seasons() + note('Without him, a $14 quarterback did as well as a $20 one on the same budget.')) +
    story('What a point is worth', `About $${dollarsPerPoint} a year for each point a week.`,
      'A division winner collects 15% and skips to the final four, about $900 of a $3,000 pool on average. Second place is worth $375 and a wild card $225.',
      `<div class="graph" id="prize"></div><small>Points a week above or below average</small>`) +
    story('Does this match real life?', `Within ${Math.ceil(Math.max(...off))} points a week of the real league.`,
      `The replay's average team against the average in the real standings, a steady ${Math.round(average(off))} points or so apart. An extra point a week brought ${wins[1]} more wins a season in real life and ${wins[0]} in the replay.`, reality()) +
    `<details><summary>How this works and what it assumes</summary><ul>
      <li>Every season from ${firstYear} to ${lastYear}, scored with the league's rules: 1 point a catch, 3 a passing touchdown, 1 per 20 passing yards.</li>
      <li>Thousands of 23-player teams, 14 from a $${CAP} auction and 9 from the snake. FantasyPros' expert rankings set each week's lineup. Byes and injuries count, and pickups come only after Weeks 4, 8 and 12.</li>
      <li>Prices come from ${count[sales.length]} real auctions, ${Math.min(...sales)} to ${Math.max(...sales)}. Earlier seasons give each rank its usual price. Estimating each real auction from the others that way misses by about $${facts.priceMiss} a player.</li>
      <li>Bids start from a fair market and count ${Math.round(100 * trust)}% of the differences the study found, the weight that best predicted seasons left out.</li>
      <li>Forecasts treat the plan as an average split, because its edge didn't survive the blind test. Only better prices, keepers and Josh Allen move them up.</li>
      <li>The blind test rebuilds everything without one season, prices included, then plays its plan in that season.</li>
      <li>Prize money assumes a $3,000 championship pool and playoff rounds that are coin flips, because rosters are redrafted each week.</li>
      ${data.projected ? `<li>${data.projected} game${data.projected === 1 ? '' : 's'} had no player stats yet when this ran, so projections fill in.</li>` : ''}
      <li>Two AI analysts, Claude and ChatGPT's Codex, worked separately and then checked each other.</li>
    </ul></details>`;
}

function filters(pos) {
  return `<div class="filters" role="group" aria-label="Position">${positions.map(p =>
    `<button type="button" aria-pressed="${p === pos}" data-pos="${p}">${p}</button>`).join('')}</div>`;
}

const displayName = p => p.name || p.pos + p.rank;
const playerLabel = p => `${badge(p.pos, p.pos + p.rank)}${p.name ? `<span class="name">${escape(p.name)}</span>` : ''}`;
const stopLabel = bid => bid ? cash(bid) : 'Pass';
const playerAt = ({pos,rank}) => room.all[pos][rank-1];

function quotedStops(pos) {
  const {max} = budget(team);
  return new Map([...room.stops(pos)].map(([p,bid]) => [p, stopPrice(bid, max)]));
}

function roomNote() {
  const kept = [...team.players, ...others].filter(p => p.keeper).length;
  if (!kept) return "Enter the league's keepers in the Draft room. Until then this assumes an average year.";
  const change = Math.round(100 * room.adjustment);
  const outlook = change ? `about ${Math.abs(change)}% ${change > 0 ? 'above' : 'below'} usual` : 'close to usual';
  return `${kept} keeper${kept === 1 ? '' : 's'} in${room.missing ? ` and ${room.missing} more assumed` : ''}. Expect prices ${outlook}.`;
}

function source() {
  if (!board) return 'Names unavailable. Use position ranks to enter players.';
  const date = new Date(board.asOf).toLocaleDateString('en-US', {month:'short', day:'numeric', year:'numeric', timeZone:'UTC'});
  return `Names and ranks: FantasyPros PPR, ${date}. They stand in until the ${board.season + 1} list arrives in August.`;
}

function targets(pos) {
  const bids = quotedStops(pos);
  const players = room.all[pos].filter(p => !p.taken);
  return note(savedNote() || roomNote()) + (players.length ?
    `<table class="quotes" aria-label="${pos} price targets">${tableHead(['Player', 'Usual', 'Likely', 'Stop at'])}
    <tbody>${players.map((p,i) => `<tr ${i >= 24 ? 'hidden' : ''}>
      <th scope="row"><a href="#draft/${pos}/${p.rank}">${playerLabel(p)}</a></th>
      <td>${cash(p.usual)}</td><td>${cash(likelyPrice(p.likely))}</td><td><strong>${stopLabel(bids.get(p))}</strong></td></tr>`).join('')}</tbody></table>
    ${players.length > 24 ? '<button class="text" id="more">Show all</button>' : ''}` :
    note(`No ${pos} players left.`)) + note(source()) +
    note('Likely uses the overall rank and the money left. Stop at is the most you can pay and still do about as well as passing. Tap a player to open the Draft room.');
}

function prices(pos) {
  const sales = data.sales.filter(([p,,,,kept]) => p === pos && !kept);
  const errors = sales.map(([,rank,paid]) => Math.abs(paid - math.price(pos,rank))).sort((a,b) => a-b);
  const median = (errors[Math.floor((errors.length-1)/2)] + errors[Math.floor(errors.length/2)]) / 2;
  const top = sales.filter(r => r[1] === 1).map(r => r[2]);
  const exception = Math.max(...top) > 2 * Math.min(...top)
    ? ` But ${pos}1 went for ${cash(Math.min(...top))} to ${cash(Math.max(...top))}.` : '';
  const {money, priceGaps, dollar} = facts;
  const {usual, likely} = data.room.miss;
  const gaps = priceGaps.map(([label, points,, buys]) => [`${label} (${buys} buys)`, points]);
  return `<div class="tools">${filters(pos)}</div>${targets(pos)}
    <section class="story"><h3>Rank explains ${facts.fit[pos]}% of what this league pays.</h3>
      <div class="chart">${lineKey(['Usual', 'Stop at'], legend('Kept', 'Bought'))}
        <div class="graph" id="market-chart"></div>
        <small>${pos} rank · Tap a rank or use the arrow keys for sales.</small></div>
    </section>
    <section class="story yearly">
      ${chart('years', 'The same rank costs about the same every year', lineKey(data.priceYears[pos].map(r => r[0])))}
      ${note(`Half of ${pos} sales land within ${cash(median)} of the usual price.${exception} The lines smooth auction prices and leave out keepers.`)}
    </section>` +
    story('What moves a price', 'Keeper money tells you which way prices will run.',
      `Cheap keepers leave more money for everyone else. For players who usually cost $20 or more, the likely price missed by ${cash(likely[1])} on average, against ${cash(usual[1])} for the usual price.`,
      pairs('How far prices ran above or below usual', money.map(([year,a,b]) => [year, 100*a, 100*b]),
        ['Keeper money', 'Room paid', 'Paid'], true)) +
    story('Overpays and discounts', "Don't go $5 over. It lost every season.",
      "Within $5, the room's price was as good as the rankings.",
      bars([['Points a week gained or lost', gaps]], {wide:true, format: v => signed(v,'',2), highlight: i => gaps[i][1] < 0})) +
    story('What an extra dollar buys', 'Only a higher rank adds much.',
      'Paying more for the same rank made little difference. Neither did a better overall ranking.',
      bars([['Points a week per extra dollar', dollar]], {wide:true, format: v => signed(v,'',2)}));
}

// Use CSS pixels for the axes so the type stays legible at every width.
function plot(width, left, right, ceiling, step, ticks, label, floor = 0, dollars = true) {
  const pad = dollars ? 42 : 23;
  const x = value => pad + (width - pad - 20) * (value - left) / (right - left);
  const y = value => 143 - 132 * (value - floor) / (ceiling - floor);
  const line = (rows, i = 0) =>
    `<polyline points="${rows.map(([a,b]) => `${x(a)},${y(b)}`).join(' ')}" class="series s${i}"/>`;
  const dot = (a, b, attr) => `<circle cx="${x(a)}" cy="${y(b)}" ${attr}/>`;
  let axes = '';
  step *= Math.ceil((ceiling - floor) / (8 * step));
  for (let i = Math.ceil(floor / step) * step; i <= ceiling; i += step) {
    axes += `<path class="${i === 0 ? 'axisline' : 'gridline'}" d="M${pad} ${y(i)}H${x(right)}"/><text x="${pad-6}" y="${y(i)+4}" text-anchor="end">${dollars ? cash(i) : String(i).replace('-', '−')}</text>`;
  }
  for (const i of ticks) axes += `<text x="${x(i)}" y="162" text-anchor="middle">${escape(label(i))}</text>`;
  return {x, y, line, dot, svg: contents => `<svg height="169" aria-hidden="true">${axes}${contents}<g></g></svg>`};
}

// A row is [x, category, ...readings]. Share one selection between the two rank charts.
function inspect(node, axis, label, rows, linked, mark = () => '') {
  const marker = node.querySelector('g');
  const popup = node.id === 'market-chart';
  const output = document.createElement('div');
  output.className = popup ? 'tip' : 'reading';
  output.hidden = true;
  node.append(output);
  node.tabIndex = 0;
  node.setAttribute('role', 'slider');
  node.ariaLabel = label;
  node.ariaDescription = rows.map(r => r.slice(1).join(', ')).join('. ');
  node.ariaValueMin = 1;
  node.ariaValueNow ||= 1;
  node.ariaValueMax = rows.length;
  node.ariaValueText = rows[node.ariaValueNow-1].slice(1).join(', ');
  function paint(i) {
    const [value, name, ...readings] = rows[i];
    const at = axis.x(value);
    marker.innerHTML = `<path class="hoverline" d="M${at} 8V143"/>${mark(i)}`;
    output.replaceChildren(...[name,...readings].map((text,j) => {
      const part = document.createElement(j ? 'span' : 'strong');
      part.textContent = text;
      return part;
    }));
    output.hidden = false;
    node.dataset.selected = '';
    if (popup) {
      const left = at + (at > node.clientWidth/2 ? -output.offsetWidth-9 : 9);
      output.style.left = `${Math.max(0, Math.min(node.clientWidth-output.offsetWidth, left))}px`;
    }
    node.ariaValueNow = i+1;
    node.ariaValueText = rows[i].slice(1).join(', ');
  }
  function hide() {
    output.hidden = true;
    delete node.dataset.selected;
    marker.replaceChildren();
  }
  // ResizeObserver replaces the SVG on rotation, but the slider keeps its selection.
  if (node.hasAttribute('data-selected')) paint(node.ariaValueNow-1);
  const charts = linked ?? [];
  charts.push({paint, hide});
  const dismiss = () => charts.forEach(chart => chart.hide());
  function show(index) {
    const i = Math.max(0, Math.min(rows.length-1, index));
    charts.forEach(chart => chart.paint(i));
  }
  const pick = event => {
    const dx = event.clientX - node.getBoundingClientRect().left - axis.x(rows[0][0]);
    show(Math.round(dx / (axis.x(rows[1][0]) - axis.x(rows[0][0]))));
  };
  node.onclick = pick;
  node.onpointermove = e => { if (e.pointerType === 'mouse') pick(e); };
  node.onfocus = () => show(node.ariaValueNow-1);
  node.onblur = dismiss;
  node.onpointerleave = () => { if (document.activeElement !== node) dismiss(); };
  node.onkeydown = event => {
    const i = node.ariaValueNow-1;
    const keys = {ArrowLeft:i-1, ArrowDown:i-1, ArrowRight:i+1, ArrowUp:i+1,
      Home:0, End:rows.length-1, Enter:i, ' ':i};
    if (event.key === 'Escape') return dismiss();
    if (!Object.hasOwn(keys, event.key)) return;
    event.preventDefault();
    show(keys[event.key]);
  };
}

function drawPrize(node) {
  const rows = data.prize;
  const axis = plot(node.clientWidth, rows[0][0], rows.at(-1)[0],
    Math.ceil(rows.at(-1)[1] / 200) * 200, 200, rows.map(r => r[0]).filter(n => n % 4 === 0), n => signed(n));
  const {x, y, line, dot, svg} = axis;
  const avg = math.prize(0);
  node.innerHTML = svg(line(rows) + `<path class="axisline" d="M${x(0)} 143V${y(avg)}"/>
    ${dot(0, avg, 'class="locator" r="5"')}<text class="exact halo" x="${x(0)-4}" y="${y(avg)-15}" text-anchor="end">Average $${avg}</text>`);
  inspect(node, axis, 'Expected prize', rows.map(([edge,prize]) => [edge, signed(edge)+' points a week', cash(prize)]));
}

function drawComparison(node) {
  const risk = node.id === 'risk';
  const rows = risk ? data.allenGain.map(([price,a,b]) => [cash(price),a,b]) :
    data.bands.map(r => [r.label,r.RB,r.WR]);
  const ticks = rows.map((_,i) => i);
  const values = rows.flatMap(r => r.slice(1));
  const axis = plot(node.clientWidth, 0, rows.length-1, Math.ceil(Math.max(...values)), 1, ticks,
    i => risk ? rows[i][0] : rows[i][0].slice(1), Math.floor(Math.min(0,...values)), false);
  const {x, y, line, dot, svg} = axis;
  const focus = 1 + facts.gaps.reduce((best, row, i, all) => row[1] > all[best][1] ? i : best, 0); // widest gap
  const wash = risk ? '' : `<rect x="${x(focus)-18}" y="6" width="36" height="137" fill="var(--brand)" opacity=".12"/>`;
  let marks = '';
  if (risk) {
    const start = data.allenGain[0][0], step = data.allenGain[1][0]-start;
    const zero = (facts.allenStop-start)/step;
    marks = dot(zero,0,'class="locator" r="4"') +
      `<text x="${x(zero)-8}" y="${y(0)+16}" text-anchor="end" class="exact halo">Break-even $${facts.allenStop}</text>`;
  } else {
    marks = [1,2].map(j => {
      const v = rows[focus][j];
      return dot(focus,v,`class="point s${j-1}" r="4"`) +
        `<text class="exact halo" text-anchor="middle" x="${x(focus)}" y="${y(v)+(v === Math.max(...rows[focus].slice(1)) ? -10 : 18)}">${v.toFixed(1)}</text>`;
    }).join('');
  }
  node.innerHTML = svg(wash + [1,2].map(j => line(rows.map((r,i) => [i,r[j]]),j-1)).join('') + marks);
  inspect(node, axis, risk ? 'Josh Allen by price' : 'Points added by price',
    rows.map(([price,a,b],i) => [i, price, risk ? `As he played ${signed(a,'',1)}` : `Back ${a.toFixed(1)}`,
      risk ? `An off year ${signed(b,'',1)}` : `Receiver ${b.toFixed(1)}`]));
}

function drawPrices(node, pos, linked) {
  const sales = data.sales.filter(([p]) => p === pos);
  const curve = data.curves[pos], bids = quotedStops(pos), years = data.priceYears[pos];
  const max = curve.length;
  const step = max <= 30 ? 5 : 10;
  const top = Math.max(...curve, ...bids.values(), ...sales.map(r => r[2]));
  const ranks = curve.map((_,i) => i+1);
  const ticks = ranks.filter(r => r === 1 || r % step === 0);
  const axis = plot(node.clientWidth, 1, max, Math.ceil(top / step) * step, step, ticks, String);
  const {dot, line, svg} = axis;
  if (node.id === 'years') {
    node.innerHTML = svg(years.map(([,prices],i) => line(prices.map((v,j) => [j+1,v]).filter(([,v]) => v !== null),i)).join(''));
    inspect(node, axis, `${pos} smoothed yearly prices by rank`, ranks.map(rank => [rank, pos+rank, ...years.map(([year,prices]) =>
      `${year} ${prices[rank-1] == null ? '–' : '$' + Math.round(prices[rank-1])}`)]), linked);
    return;
  }
  // Break the bid line wherever a player has left the board.
  let marks = '', run = [];
  for (const p of [...room.all[pos], null]) {
    if (p && !p.taken) run.push([p.rank, bids.get(p)]);
    else if (run.length) {
      marks += run.length === 1 ? dot(...run[0], 'class="point s1" r="3"') : line(run,1);
      run = [];
    }
  }
  node.innerHTML = svg(sales.map(([,rank,price,,kept]) => dot(rank, price, kept ?
    'r="3.5" fill="none" stroke="var(--sub)" stroke-width="1.4"' :
    'r="3.5" fill="var(--brand)" opacity=".35"')).join('') +
    line(curve.map((price,i) => [i+1, price])) + marks);
  inspect(node, axis, `${pos} rank`, ranks.map(rank => {
    const p = room.all[pos][rank-1];
    const list = sales.filter(row => row[1] === rank).sort((a,b) => a[3]-b[3])
      .map(([,,price,year,kept]) => `${year} · $${price}${kept ? ' kept' : ''}`);
    return [rank, pos + rank, `Usual $${p.usual}`, p.taken ? 'Off the board' : `Likely ${cash(likelyPrice(p.likely))}`,
      ...(p.taken ? [] : [bids.get(p) ? 'Stop at ' + cash(bids.get(p)) : 'Pass']),
      ...(list.length ? list : ['No sales'])];
  }), linked, i => dot(i+1, curve[i], 'class="locator" r="4"'));
}

// The solver counts only skill players. Keep the two special spots out of
// both arguments, charging their actual salaries as soon as they are known.
const teamKey = 'auction.team.v1';
const othersKey = 'auction.others.v1';
const fresh = () => ({players: [], Kicker: null, Defense: null, season: board?.season});
const integer = (n, max) => Number.isInteger(n) && n >= 1 && n <= max;
const amount = (n, max) => Number.isInteger(n / least) && n >= least && n <= max;
const playerValue = p => [math.group(p.pos), p.allen ? data.top[0] : math.price(p.pos, p.rank)];
function budget(t) {
  const roster = t.players.map(playerValue);
  const spots = SKILL - roster.length;
  const cash = CAP - t.players.reduce((s,p) => s + p.paid, 0) - reserve.reduce((s,k) => s + (t[k] ?? 0), 0);
  const open = reserve.filter(k => t[k] === null).length;
  const hold = cash - open >= spots * least ? 1 : least; // set aside for each open kicker or defense spot
  const left = cash - open * hold;
  const spare = left - spots * least;
  return {roster, left, spots, hold, spare, max: spare + least};
}

const bonus = allen => allen ? facts.allenBonus : 0;

function fits(roster) {
  const count = [0, 0, 0];
  for (const [g] of roster) count[g]++;
  return MIXES.some(mix => mix.every((n, g) => count[g] <= n));
}

const validEntry = p => positions.includes(p?.pos) && integer(p.rank, 999) && typeof p.keeper === 'boolean' &&
  ['string','undefined'].includes(typeof p.name) && (p.order === undefined || integer(p.order, Number.MAX_SAFE_INTEGER));
const validTeam = t => Array.isArray(t?.players) && t.players.length <= SKILL &&
  reserve.every(k => t[k] === null || amount(t[k], CAP)) &&
  t.players.every(p => validEntry(p) && amount(p.paid, CAP) && typeof p.allen === 'boolean' && (!p.allen || p.pos === 'QB')) &&
  t.players.filter(p => p.keeper).length <= keeperLimit && t.players.filter(p => p.allen).length <= 1;
const validOthers = list => Array.isArray(list) && list.length <= data.room.slots - SKILL &&
  list.every(p => validEntry(p) && (amount(p.paid, CAP) || !p.keeper && p.paid === null));

let storageNote = '', seen;
const stored = () => [teamKey, othersKey].map(key => localStorage.getItem(key)).join();
// Saved players outlive a draft, so say when the list has moved on to another season.
const savedNote = () => storageNote || (board && team.season !== board.season && team.players.length + others.length ?
  `Your saved players are from ${team.season}. For a new draft, tap Start over in the Draft room.` : '');

function load(key, valid, empty, what) {
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    if (saved === null) return empty;
    if (valid(saved)) return saved;
  } catch { /* reported below */ }
  storageNote += `Could not read ${what}. `;
  return empty;
}

// A new list moves players, so follow each saved name to his rank today.
function relink() {
  const seats = new Set(), entries = [...team.players, ...others];
  for (const p of entries) if (p.allen) p.name ??= 'Josh Allen';
  for (const p of entries.sort((a,b) => Boolean(b.name) - Boolean(a.name))) {
    const curve = data.curves[p.pos];
    const row = p.name && board?.players.find(([pos,,,name]) => pos === p.pos && name === p.name);
    if (row) p.rank = row[1];
    // Anyone who fell off the list joins the end at $1, without taking a real player's place.
    else if (p.name && board) p.rank = curve.length + 1;
    // Only an entry saved without a name can clash. Move him over, and keep what was paid.
    while (seats.has(p.pos + p.rank)) p.rank++;
    seats.add(p.pos + p.rank);
    while (curve.length < p.rank) board?.players.push([p.pos, curve.push(1), null, p.name]);
  }
}

function restore() {
  storageNote = '';
  team = load(teamKey, validTeam, fresh(), 'your saved team');
  others = load(othersKey, validOthers, [], "the other teams' saved players");
  team.season ??= board?.season;
  relink();
  const {roster, left, spots} = budget(team);
  if (!fits(roster) || left < spots * least) {
    team = fresh();
    storageNote += 'Your saved team no longer fits the rules. ';
  }
  try { seen = stored(); } catch { /* no storage */ }
}

function snapshot(allenRank) {
  return math.market(board, team.players, others, budget(team).left, allenRank);
}

function save() {
  room = snapshot();
  for (const p of [...team.players, ...others]) p.name ??= playerAt(p).name;
  try {
    localStorage.setItem(teamKey, JSON.stringify(team));
    localStorage.setItem(othersKey, JSON.stringify(others));
    seen = stored();
    storageNote = '';
  } catch {
    storageNote = 'Storage is unavailable. Changes may be lost on reload.';
  }
}

const field = (id, value, max, label, step = 1) =>
  `<input id="${id}" type="number" inputmode="${step < 1 ? 'decimal' : 'numeric'}" min="${step}" step="${step}" max="${max}" required value="${value}" aria-label="${label}">`;
const allenBox = `<label class="check" id="allen-row" hidden><input id="allen" type="checkbox">It's Josh Allen</label>`;
function stepper(pos, rank, label) {
  return `<div class="stepper"><label for="rank">${label}</label>
    <button type="button" data-step="-1" aria-label="Decrease rank">−</button>
    ${field('rank', rank, data.curves[pos].length, label)}
    <button type="button" data-step="1" aria-label="Increase rank">+</button></div>`;
}

function rankControls(state, update) {
  const input = $('#rank');
  function change() {
    state.rank = input.valueAsNumber;
    for (const b of main.querySelectorAll('[data-step]')) {
      b.disabled = +b.dataset.step < 0 ? state.rank <= 1 : state.rank >= +input.max;
    }
    update();
  }
  main.querySelectorAll('[data-pos]').forEach(button => button.onclick = () => {
    state.pos = button.dataset.pos;
    for (const b of main.querySelectorAll('[data-pos]')) b.ariaPressed = String(b === button);
    input.max = data.curves[state.pos].length;
    if (input.valueAsNumber > +input.max) input.value = input.max;
    change();
  });
  main.querySelectorAll('[data-step]').forEach(button => button.onclick = () => {
    if (!input.validity.valid) input.value = 1;
    else input.stepUp(+button.dataset.step);
    change();
  });
  input.oninput = change;
  change();
}

function outlook({left}) {
  const result = room.best();
  if (!result) return note("You can't fill every spot at likely prices. Look for discounts or check the players off the board.");
  const edge = result.points - data.average;
  const money = math.prize(edge) - math.prize(0);
  let markup = `<p class="edge"><b class="${tone(edge)}">${signed(edge, '', 1)} points a week</b> and
    <b class="${tone(money)}">${signed(money, '$')}</b> in prize money expected against the league's average team.</p>`;
  if (!team.players.some(p => p.keeper)) markup += note(`That team saves about $${facts.keepers.perTeam} on its keepers. Add yours first.`);
  const named = result.buys.filter(p => !p.filler);
  const fillers = result.buys.length - named.length;
  const unspent = left - result.buys.reduce((s, p) => s + p.cost, 0);
  if (unspent >= 1) markup += note(`These targets leave ${cash(unspent)} unspent.`);
  const cheap = fillers ? note(`${fillers} more at ${cash(least)}`) : '';
  if (!named.length) return markup + cheap;
  return markup + `<table class="targets" aria-label="Players to target">${tableHead(['Player', 'Likely'])}
    <tbody>${named.map(p => `<tr><th scope="row"><a href="#draft/${p.pos}/${p.rank}">${playerLabel(p)}</a></th>
      <td>${cash(p.cost)}</td></tr>`).join('')}</tbody></table>` + cheap;
}

const block = {pos: 'RB', rank: 1, keeper: false};
function nearestRank(pos, target) {
  const curve = data.curves[pos];
  return 1 + curve.reduce((best, v, i) => Math.abs(v-target) < Math.abs(curve[best]-target) ? i : best, 0);
}

function openingRank() {
  const target = data.plan.find(p => p.slot === 'RB1').v;
  return nearestRank('RB', target);
}

function roster(entries, off = false) {
  if (!entries.length) return '';
  return `<table class="roster" aria-label="${off ? 'Off the board' : 'Your team'}">
    ${tableHead(['Player', 'Paid', off ? 'For' : 'Worth', ''])}<tbody>
    ${entries.map(p => {
      const mine = team.players.includes(p);
      const player = playerAt(p);
      const label = {...player, name: p.name ?? player.name ?? (p.allen ? 'Josh Allen' : undefined)};
      return `<tr><th scope="row"><div>${playerLabel(label)}</div>${p.keeper ? '<small>Keeper</small>' : ''}</th>
        <td>${p.paid == null ? `<span title="Estimated price">≈${cash(likelyPrice(player.paid))}</span>` : cash(p.paid)}</td>
        <td>${off ? (mine ? 'You' : 'Other') : cash(playerValue(p)[1])}</td>
        <td><button class="text" aria-label="Remove ${escape(displayName(label))}" data-remove="${p.pos + p.rank}">Remove</button></td></tr>`;
    }).join('')}</tbody></table>`;
}

const namedPlayers = () => Object.values(room.all).flat().filter(p => p.name && !p.taken);

function draft() {
  const {players} = team;
  const {hold, spare} = budget(team);
  if (!integer(block.rank, data.curves[block.pos].length)) block.rank = 1;
  const taken = [...players, ...others].reverse().sort((a,b) => (b.order ?? 0) - (a.order ?? 0));

  const salary = block.keeper ? 'Salary' : 'Price';
  return `<section class="desk-form" id="block">
      <div class="section"><h2 tabindex="-1">${block.keeper ? 'Enter keepers' : 'On the block'}</h2>
        <button class="text" id="keep">${block.keeper ? 'Back to bidding' : 'Enter keepers'}</button></div>
      <form>${filters(block.pos)}
        ${board ? `<input id="find" type="search" list="names" autocomplete="off" aria-label="Find a player" placeholder="Find a player">
          <datalist id="names">${namedPlayers().map(p => `<option value="${escape(p.name)}">${p.pos}${p.rank}</option>`).join('')}</datalist>` : ''}
        ${stepper(block.pos, block.rank, 'Rank')}
        <div id="selection" aria-live="polite"></div>${allenBox}
        <div class="result" id="bid" aria-live="polite" aria-atomic="true"></div>
        <div class="purchase"><label for="paid">${salary} $</label>
          ${field('paid', '', CAP, salary, least)}</div>
        ${block.keeper ? '' : '<small id="missed">Leave it blank if you missed the price.</small>'}
        <p id="gap" aria-live="polite"></p>
        <div class="actions">
          <button class="primary" id="mine" type="submit">${block.keeper ? 'My keeper' : 'I got him'}</button>
          <button id="other" type="submit">${block.keeper ? "Another team's" : 'Someone else did'}</button></div>
      </form></section>
    <section class="team">
      <div class="section"><h2 tabindex="-1">Your team</h2></div>
      <div id="storage" role="status">${savedNote()}</div>
      ${roster(players)}
      <div class="reserve">${reserve.map(k => `<div>
        <label class="check"><input type="checkbox" data-reserve="${k}" ${team[k] ? 'checked' : ''}>${k}</label>
        <label>$${field(k, team[k] ?? hold, spare + (team[k] ?? hold), k + ' price', least)}</label></div>`).join('')}</div>
      <div class="count"><span id="held"></span>
        <button class="text" id="reset">Start over</button></div>
      <div class="section" id="confirm" hidden>Clear all teams and sales?
        <button class="text" id="clear">Yes, start over</button><button class="text" id="back">Cancel</button></div>
      <details id="off"><summary>Off the board (${taken.length})</summary>${roster(taken,true)}</details>
    </section>
    <section>${head('Spend the rest like this')}<div id="outlook"></div></section>`;
}

function bindDraft() {
  const input = $('#paid'), allen = $('#allen'), form = $('#block form');
  function refresh() {
    const state = budget(team);
    $('#balance').textContent = `${cash(state.left)} left · ${state.spots} spot${state.spots === 1 ? '' : 's'} left`;
    $('#outlook').innerHTML = outlook(state);
    $('#storage').textContent = savedNote();
    for (const k of reserve) {
      $('#' + k).disabled = !team[k];
      $('#' + k).max = state.spare + (team[k] ?? state.hold);
      if (!team[k]) $('#' + k).value = state.hold;
    }
    $('#held').textContent = reserve.every(k => team[k]) ? '' : `${cash(state.hold)} reserved for each open spot at kicker and defense.`;
  }
  const find = $('#find'), mine = $('#mine'), other = $('#other');
  const search = namedPlayers();
  input.required = block.keeper;
  if (!block.keeper) input.setAttribute('aria-describedby', 'missed');
  let stop;
  function advice() {
    const {over, aboveStop, under} = priceGap(input.valueAsNumber, playerAt(block)?.usual, stop, allen.checked);
    const words = over ? `${cash(over)} over usual. Overpays like that lost every season.` :
      aboveStop ? `${cash(aboveStop)} over your stop price.` :
      under ? `${cash(under)} under usual. Good price.` : '';
    $('#gap').textContent = block.keeper || !input.validity.valid ? '' : words;
    $('#gap').className = under ? 'up' : 'down';
  }
  function quote() {
    const {pos, rank} = block;
    const {roster, spots, max} = budget(team);
    const p = playerAt(block);
    $('#allen-row').hidden = pos !== 'QB' || Boolean(board);
    allen.disabled = Boolean(p?.name);
    if (p?.name || pos !== 'QB') allen.checked = Boolean(p?.allen);
    $('#selection').innerHTML = p ? playerLabel(p) : '';
    input.placeholder = '';
    let reason;
    if (!p) reason = `Enter a rank from 1 to ${data.curves[pos].length}.`;
    else if (p.taken) reason = p.mine ? 'Already on your team.' : 'Already off the board.';
    else if (find?.value && find.value.toLowerCase() !== p.name?.toLowerCase()) reason = 'Choose a player from the list.';
    if (reason) {
      $('#bid').textContent = reason;
      input.disabled = mine.disabled = other.disabled = true;
      input.value = '';
      advice();
      return;
    }
    if (!spots) reason = 'No spots left.';
    else if (!fits([...roster, playerValue(p)])) reason = `No ${pos} spot available.`;
    else if (allen.checked && team.players.some(a => a.allen)) reason = 'Josh Allen is already on your team.';
    else if (block.keeper && team.players.filter(a => a.keeper).length >= keeperLimit) reason = 'You already have three keepers.';
    mine.disabled = Boolean(reason);
    other.disabled = others.length >= data.room.slots - SKILL;
    input.disabled = mine.disabled && other.disabled;
    const view = allen.checked && !p.allen ? snapshot(rank) : room;
    const bid = stopPrice(view.stops(pos).get(view.all[pos][rank-1]), max);
    stop = reason ? undefined : bid;
    const result = reason ? '' : `<strong>${bid ? 'Stop at ' + cash(bid) : 'Pass'}</strong>`;
    $('#bid').innerHTML = `${result}<span>Likely ${cash(likelyPrice(p.likely))} · usual ${cash(p.usual)}</span>
      ${reason ? `<small>${reason}</small>` : !bid && !room.best() ? '<small>Look for discounts to fill the other spots.</small>' : ''}`;
    if (!block.keeper) input.placeholder = likelyPrice(p.likely);
    advice();
  }
  function redraw(focus, top = false) {
    const open = $('#off').open;
    $('.draft').innerHTML = draft();
    $('#off').open = open;
    bindDraft();
    $(focus)?.focus({preventScroll: true});
    if (top) window.scrollTo(0, 0);
  }
  refresh();
  rankControls(block, () => {
    if (find) find.value = '';
    input.value = '';
    allen.checked = false;
    quote();
  });
  if (find) find.oninput = () => {
    const match = search.find(p => p.name.toLowerCase() === find.value.trim().toLowerCase());
    if (match) {
      $('#rank').value = match.rank;
      $(`[data-pos="${match.pos}"]`).click();
      find.value = match.name;
    } else quote();
  };
  allen.onchange = quote;
  input.oninput = advice;
  form.onsubmit = event => {
    event.preventDefault();
    const own = event.submitter !== other;
    if ((own ? mine : other).disabled || input.disabled) return;
    const paid = input.value === '' ? null : input.valueAsNumber;
    const {max} = budget(team);
    if (own && !amount(paid,max)) {
      input.setCustomValidity(`Enter a price from $0.50 to ${cash(max)}.`);
      input.reportValidity();
      input.setCustomValidity('');
      return;
    }
    const order = 1 + Math.max(0, ...[...team.players, ...others].map(p => p.order ?? 0));
    const entry = {...block, paid, order};
    if (own) team.players.push({...entry, allen:allen.checked});
    else others.push(entry);
    save();
    const ranks = room.all[block.pos].filter(p => !p.taken);
    block.rank = (ranks.find(p => p.rank > block.rank) ?? ranks[0])?.rank ?? 1;
    if (location.hash !== '#draft') history.replaceState(null, '', '#draft');
    redraw('#block h2', true);
  };
  $('#keep').onclick = () => {
    block.keeper = !block.keeper;
    redraw(find ? '#find' : '[aria-pressed=true]', true);
  };
  for (const button of main.querySelectorAll('[data-remove]')) button.onclick = () => {
    const off = button.closest('details');
    const keep = p => p.pos + p.rank !== button.dataset.remove;
    team.players = team.players.filter(keep);
    others = others.filter(keep);
    save();
    redraw(off ? '#off summary' : '.team h2');
  };

  for (const k of reserve) {
    const box = main.querySelector(`[data-reserve="${k}"]`);
    const cost = $('#' + k);
    box.onchange = () => {
      team[k] = box.checked ? budget(team).hold : null;
      cost.value = team[k] ?? 1;
      save();
      refresh();
      quote();
      if (box.checked) { cost.focus(); cost.select(); }
    };
    cost.oninput = () => {
      if (!cost.validity.valid) {
        $('#storage').textContent = `Enter a ${k.toLowerCase()} price from $0.50 to $${cost.max}.`;
        return;
      }
      team[k] = cost.valueAsNumber;
      save();
      refresh();
      quote();
    };
    cost.onblur = () => {
      cost.value = team[k] ?? 1;
      $('#storage').textContent = savedNote();
    };
  }
  $('#reset').onclick = () => {
    $('#confirm').hidden = false;
    $('#back').focus();
  };
  $('#back').onclick = () => {
    $('#confirm').hidden = true;
    $('#reset').focus();
  };
  $('#clear').onclick = () => {
    team = fresh();
    others = [];
    $('#off').open = false;
    Object.assign(block, {pos: 'RB', rank: openingRank()});
    save();
    block.keeper = false;
    redraw('[aria-pressed=true]', true);
  };
}

function savings() {
  const held = data.sales.filter(row => row[4]);
  const bins = ['Under 0', '0–4', '5–9', '10–14', '15–19', '20–24', '25+'].map(label => [label,0]);
  for (const [pos,rank,paid] of held) {
    const saved = math.price(pos,rank) - paid;
    bins[Math.min(bins.length-1, saved < 0 ? 0 : 1+Math.floor(saved/5))][1]++;
  }
  const over = bins[0][1];
  const ten = Math.round(10 * (held.length - over - bins[1][1]) / held.length);
  return story('How much keepers save', `About ${ten} in 10 keepers save $5 or more.`,
    `${over} of ${held.length} cost more than the league usually pays for their rank.`,
    columns('Keepers by dollars saved', bins));
}

function keepers() {
  const {three, perYear, saved, rookies, others} = facts.keepers;
  const pos = 'RB';
  const max = CAP - reserve.length - (SKILL - 1) * least;
  return `<section class="desk-form">${head('Is he worth keeping?')}
    <div class="calculator">${filters(pos)}${stepper(pos, openingRank(), 'Expected rank next year')}
      <div class="salary"><label for="salary">Salary $</label>${field('salary', 5, max, 'Salary', least)}</div>${allenBox}
      <div id="value" aria-live="polite" aria-atomic="true"></div>
    </div>${note('You can keep three. Each player can be kept once.')}</section>` +
    story('', `Three average keepers are worth about ${three.toFixed(1)} points a week.`,
      `That's about $${Math.round(three * facts.dollarsPerPoint)} a year, more than any split of the budget kept when tested blind. The league keeps about ${perYear} players a year and saves $${saved} on each.`,
      bars([['Points a week gained', [['Three keepers', three], ['Best simple split, blind', facts.gain.simple[0]], ['Best split, blind', facts.gain.blind]]]], {wide:true})) +
    savings() +
    story('', 'Use cheap spots on rookies.',
      `${rookies[0]} of ${rookies[1]} rookies bought for $5 or less were worth at least $8 more than their salary a year later. For everyone else it was ${others[0]} of ${others[1]}.`,
      bars([['Share worth at least $8 more a year later', [rookies, others].map(([n,total], i) =>
        [`${i ? 'Others' : 'Rookies'} (${n} of ${total})`, n/total])]], {wide:true, format: v => Math.round(v*100)+'%'}));
}

function bindCalculator() {
  const state = {pos: 'RB'};
  const left = CAP - reserve.length;
  const without = math.expected(math.best([], left).buys);
  const salary = $('#salary'), allen = $('#allen');
  function calculate() {
    // This rank is a guess at next year's list, so this year's names say nothing about who it is.
    $('#allen-row').hidden = state.pos !== 'QB';
    if (state.pos !== 'QB') allen.checked = false;
    if (!$('#rank').validity.valid || !salary.validity.valid) {
      const bad = !$('#rank').validity.valid ? $('#rank') : salary;
      $('#value').textContent = `Enter a ${bad.id} from ${bad.min} to ${bad.max}.`;
      return;
    }
    const kept = [playerValue({...state, allen: allen.checked})];
    const price = math.price(state.pos, state.rank);
    const cost = salary.valueAsNumber;
    const withPlayer = math.expected(kept.concat(math.best(kept, left - cost).buys), bonus(allen.checked));
    const diff = withPlayer - without;
    const money = math.prize(withPlayer) - math.prize(without);
    $('#value').innerHTML = `<div class="result"><strong>${price >= cost ? 'Saves' : 'Costs an extra'} ${cash(Math.abs(price - cost))}</strong>
      <span>League usually pays $${price}</span>${allen.checked ? "<small>He's worth more than his rank</small>" : ''}</div>
      <b class="${tone(diff)}">${signed(diff, '', 1)} points a week</b> and
      <b class="${tone(money)}">${signed(money, '$')}</b> in prize money.
      ${diff < -data.slope / 2 ? '<b class="down">Let him go.</b>' : ''}`; // within half a dollar is a tie, as in the bids
  }
  salary.oninput = calculate;
  allen.onchange = calculate;
  rankControls(state, calculate);
}

let observer;
function route() {
  observer?.disconnect();
  const [key, filter, rank] = location.hash.slice(1).split('/');
  const tab = Object.hasOwn(titles, key) ? key : 'plan';
  const pos = positions.includes(filter) ? filter : 'RB';
  if (tab === 'draft' && integer(+rank, data.curves[pos].length)) Object.assign(block, {pos, rank:+rank, keeper:false});
  document.title = `${titles[tab]} | Auction Desk`;
  for (const a of document.querySelectorAll('[data-tab]')) {
    if (a.dataset.tab === tab) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
  const status = tab === 'plan' ? 'Data through ' + escape(data.through) :
    tab === 'draft' ? '<b id="balance"></b>' : '';
  const content = {plan, prices, draft, keepers}[tab](pos);
  main.innerHTML = `<div class="title"><h1>${titles[tab]}</h1>${status}</div><div class="${tab}">${content}</div>`;
  main.ariaBusy = 'false';
  if (tab === 'draft') bindDraft();
  if (tab === 'keepers') bindCalculator();
  if (tab === 'prices') {
    const more = $('#more');
    if (more) more.onclick = () => {
      const rows = main.querySelectorAll('.quotes tr[hidden]');
      for (const row of rows) row.hidden = false;
      more.remove();
      rows[0].querySelector('a').focus();
    };
    for (const b of main.querySelectorAll('[data-pos]')) b.onclick = () => {
      location.hash = 'prices/' + b.dataset.pos;
    };
  }
  const graphs = main.querySelectorAll('.graph');
  if (graphs.length) {
    let width;
    const draw = () => {
      if (width === graphs[0].clientWidth) return;
      width = graphs[0].clientWidth;
      const linked = [];
      for (const graph of graphs) {
        if (tab === 'prices') drawPrices(graph, pos, linked);
        else if (graph.id === 'prize') drawPrize(graph);
        else drawComparison(graph);
      }
    };
    draw();
    observer = new ResizeObserver(draw);
    observer.observe(graphs[0]);
  }
  main.focus({preventScroll:true});
  window.scrollTo(0,0);
}

function failure() {
  main.ariaBusy = 'false';
  main.innerHTML = `<p class="hint" role="alert">Auction data could not be loaded. <button class="text">Try again</button></p>`;
  main.querySelector('button').onclick = () => location.reload();
}

try {
  const [response, list] = await Promise.all([
    fetch('./data.json'),
    fetch('./board.json').then(r => r.ok ? r.json() : null).catch(() => null)
  ]);
  if (!response.ok) throw new Error();
  data = await response.json();
  facts = data.facts;
  math = model(data);
  if (!data.room?.overall || !facts?.money?.length || !facts?.forced?.length || !facts?.priceGaps?.length ||
      !facts.dollar?.length || !Number.isFinite(math.expected(data.typical)) || !facts?.keepers || !data.sales?.length ||
      data.plan?.length !== SKILL || !data.prize?.length || !facts.fit || !facts.gaps ||
      ![facts.gain?.rank, facts.gain?.sales, facts.gain?.simple?.[0], facts.trust, facts.allenBonus,
        facts.par, facts.dollarsPerPoint, facts.keepers.three].every(Number.isFinite) ||
      !positions.every(p => data.sheet[p].length && data.curves[p].length)) throw new Error();
  if (list?.players?.length && Number.isInteger(list.season) && Number.isFinite(Date.parse(list.asOf)) &&
      Array.isArray(list.players) && list.players.every(row => Array.isArray(row) && positions.includes(row[0]) &&
        integer(row[1],data.curves[row[0]].length) && (row[2] === null || integer(row[2],Number.MAX_SAFE_INTEGER)) &&
        typeof row[3] === 'string' && /^\p{L}[\p{L} .’'-]*$/u.test(row[3]))) board = list;
  restore();
  room = snapshot();
  block.rank = openingRank();
  route();
  const open = () => {
    try { route(); } catch { failure(); }
  };
  window.addEventListener('hashchange', open);
  // Another tab may have moved the draft on. Catch up before anything here can overwrite it.
  const sync = () => {
    try { if (document.hidden || stored() === seen) return; } catch { return; }
    restore();
    room = snapshot();
    open();
  };
  for (const event of ['storage', 'pageshow', 'visibilitychange']) window.addEventListener(event, sync);
  // The address doesn't change when a link repeats it, even if the page has moved on to another player.
  document.addEventListener('click', event => {
    if (event.target.closest('a[href^="#"]')?.hash === location.hash) open();
  });
} catch {
  failure();
}
