import { CAP, MIXES, SKILL, model } from './model.mjs';

const $ = selector => document.querySelector(selector);
const main = $('main');
const theme = $('#theme');
const positions = ['QB', 'RB', 'WR', 'TE'];
const groups = positions.slice(0, 3);
const keeperLimit = 3;
const reserve = ['Kicker', 'Defense'];
const least = 0.5; // the smallest salary and bid step
const titles = { plan: 'Plan', prices: 'Prices', draft: 'Draft room', keepers: 'Keepers' };
let data, facts, math, team;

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

function gains() {
  const {years, plan, blind} = data.seasons;
  const low = Math.floor(Math.min(0, ...plan, ...blind)), high = Math.ceil(Math.max(0, ...plan, ...blind));
  const place = v => pct((v-low)/(high-low));
  const title = 'What the best split gained each season, points a week';
  const rows = years.map((year,i) => [season(year), plan[i], blind[i]]);
  rows.push(['Average', average(plan), facts.gain.blind]);
  return `<div class="chart gains"><h4>${title}</h4>${legend('Looking back', 'Tested blind')}
    <div class="pair"><span></span><div class="scale">${signed(low)}<span style="left:${place(0)}">0</span>${signed(high)}</div>Blind</div>
    ${rows.map(([year, a, b]) => `<div class="pair" role="img" aria-label="${year}. Looking back ${signed(a,'',1)}, tested blind ${signed(b,'',1)}">
      <span>${year}</span><div class="rail" style="--zero:${place(0)}">
        <span style="left:${place(Math.min(a,b))};width:${pct(Math.abs(a-b)/(high-low))}"></span>
        <i style="left:${place(a)}"></i><i style="left:${place(b)}"></i></div>${signed(b,'',1)}</div>`).join('')}</div>${estimated()}`;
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
  const count = ['no', 'one', 'two', 'three', 'four', 'five', 'six'];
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
    story('Who plays flex?', `A receiver, about ${count[Math.round((1 - facts.flexBack) * 5)]} weeks in five.`,
      `At the same price a receiver came out ahead everywhere${backs.length ? ` but ${list(backs)}` : ''}.`,
      bars([['Receiver minus back, points a week', flex.map(([price, points]) => [cash(price), -points])]])) +
    story('Tight ends', 'No steady bargain.',
      `Up to $${te.at(-1)[0]}, a tight end landed within ${cheap} points a week of a receiver at the same price, usually behind. The top one paid off in Travis Kelce's 2020–22. Since then he's been about even with the receivers around his price.`, tightEnds()) +
    story('Josh Allen', 'The one player worth chasing.',
      `He has scored ${allenLow} to ${allenHigh} points a week for seven straight seasons. At $${allenPrice} he added ${allenGain} points a week over this plan. In an off year, one fewer point a start and two more missed games, he'd still break even at $${allenStop}.`,
      seasons() + note('Without him, a $14 quarterback did as well as a $20 one on the same budget.')) +
    story('What a point is worth', `About $${dollarsPerPoint} a year for each point a week.`,
      'A division winner collects 15% and skips to the final four, about $900 of a $3,000 pool on average. Second place is worth $375 and a wild card $225.',
      `<div class="graph" id="prize"></div><small>Points a week above or below average</small>`) +
    story('Does this match real life?', `Within ${Math.ceil(Math.max(...off))} points a week of the real league.`,
      `The replay's average team against the average in the real standings, a steady ${Math.round(average(off))} points or so apart. An extra point a week brought ${wins[1]} more wins a season in real life and ${wins[0]} in the replay.`, reality()) +
    `<details><summary>How this works and what it assumes</summary><ul>
      <li>Seven seasons, ${firstYear} to ${lastYear}, scored with the league's rules: 1 point a catch, 3 a passing touchdown, 1 per 20 passing yards.</li>
      <li>Thousands of 23-player teams, 14 from a $${CAP} auction and 9 from the snake. FantasyPros' expert rankings set each week's lineup. Byes and injuries count, and pickups come only after Weeks 4, 8 and 12.</li>
      <li>Prices come from ${count[sales.length]} real auctions, ${Math.min(...sales)} to ${Math.max(...sales)}. Earlier seasons give each rank its usual price. Estimating each real auction from the others that way misses by about $${facts.priceMiss} a player.</li>
      <li>Bids start from a fair market and count ${Math.round(100 * trust)}% of the differences the study found, the weight that best predicted seasons left out.</li>
      <li>Forecasts treat the plan as an average split, because its edge didn't survive the blind test. Only better prices, keepers and Josh Allen move them up.</li>
      <li>The blind test rebuilds everything without one season, prices included, then plays its plan in that season.</li>
      <li>Prize money assumes a $3,000 championship pool and playoff rounds that are coin flips, because rosters are redrafted each week.</li>
      <li>Week 16 stats were incomplete, so projections fill the gaps.</li>
      <li>Two AI analysts, Claude and ChatGPT's Codex, worked separately and then checked each other.</li>
    </ul></details>`;
}

function filters(pos) {
  return `<div class="filters" role="group" aria-label="Position">${positions.map(p =>
    `<button type="button" aria-pressed="${p === pos}" data-pos="${p}">${p}</button>`).join('')}</div>`;
}

function prices(pos) {
  const sales = data.sales.filter(([p,,,,kept]) => p === pos && !kept);
  const errors = sales.map(([,rank,paid]) => Math.abs(paid - math.price(pos,rank))).sort((a,b) => a-b);
  const median = (errors[Math.floor((errors.length-1)/2)] + errors[Math.floor(errors.length/2)]) / 2;
  const top = sales.filter(r => r[1] === 1).map(r => r[2]);
  const exception = Math.max(...top) > 2 * Math.min(...top)
    ? ` But ${pos}1 went for ${cash(Math.min(...top))} to ${cash(Math.max(...top))}.` : '';
  return `<div class="tools">${filters(pos)}</div>
    <section class="story"><h3>Rank sets the price: it explains ${facts.fit[pos]}% of what this league pays.</h3>
      <div class="chart">${lineKey(['League pays', 'Most to bid'], legend('Kept', 'Bought'))}
        <div class="graph" id="market-chart"></div>
        <small>${pos} rank · Tap a rank or use the arrow keys for sales.</small></div>
    </section>
    <section class="story yearly">
      ${chart('years', 'The same rank costs about the same every year', lineKey(data.priceYears[pos].map(r => r[0])))}
      ${note(`Half of ${pos} sales land within ${cash(median)} of the usual price.${exception} The lines smooth auction prices and leave out keepers.`)}
    </section>
    <table class="quotes" aria-label="${pos} prices">${tableHead(['Rank', 'League pays', 'Most to bid', 'Difference'])}
    <tbody>${data.sheet[pos].map(([rank, usual, bid]) =>
      `<tr><th scope="row">${badge(pos, pos + rank)}</th><td>$${usual}</td><td><strong>$${bid}</strong></td>
        <td class="${tone(bid - usual)}">${signed(bid - usual, '$')}</td></tr>`).join('')}</tbody></table>` +
    note("Most to bid is the price where getting him is no better than passing, if he's the last one left in his price range. It starts from an empty team.");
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
  for (let i = floor; i <= ceiling; i += step) {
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
  const curve = data.curves[pos], sheet = data.sheet[pos], years = data.priceYears[pos];
  const max = curve.length;
  const step = max <= 30 ? 5 : 10;
  const top = Math.max(...curve, ...sheet.map(r => r[2]), ...sales.map(r => r[2]));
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
  node.innerHTML = svg(sales.map(([,rank,price,,kept]) => dot(rank, price, kept ?
    'r="3.5" fill="none" stroke="var(--sub)" stroke-width="1.4"' :
    'r="3.5" fill="var(--brand)" opacity=".35"')).join('') +
    line(curve.map((price,i) => [i+1, price])) + line(sheet.map(([rank,,bid]) => [rank,bid]),1));
  const minimumBid = Math.floor(math.ceiling([], CAP - reserve.length, [math.group(pos), 1]));
  inspect(node, axis, `${pos} rank`, ranks.map(rank => {
    const usual = math.price(pos,rank);
    const bid = sheet[rank-1]?.[2] ?? minimumBid;
    const list = sales.filter(row => row[1] === rank).sort((a,b) => a[3]-b[3])
      .map(([,,price,year,kept]) => `${year} · $${price}${kept ? ' kept' : ''}`);
    return [rank, pos+rank, `League pays $${usual}`, bid ? 'Most to bid $' + bid : 'Pass while you have money',
      ...(list.length ? list : ['No sales'])];
  }), linked, i => dot(i+1, curve[i], 'class="locator" r="4"'));
}

// The solver counts only skill players. Keep the two special spots out of
// both arguments, charging their actual salaries as soon as they are known.
const teamKey = 'auction.team.v1';
const fresh = () => ({players: [], Kicker: null, Defense: null});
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

let storageNote = '';
function restore() {
  try {
    const raw = localStorage.getItem(teamKey);
    if (!raw) return fresh();
    const t = JSON.parse(raw);
    if (Array.isArray(t?.players) && t.players.length <= SKILL &&
        reserve.every(k => t[k] === null || amount(t[k], CAP)) &&
        t.players.every(p => positions.includes(p?.pos) && integer(p.rank, data.curves[p.pos].length) &&
          amount(p.paid, CAP) && typeof p.keeper === 'boolean' && typeof p.allen === 'boolean' &&
          (!p.allen || p.pos === 'QB')) &&
        t.players.filter(p => p.keeper).length <= keeperLimit && t.players.filter(p => p.allen).length <= 1 &&
        new Set(t.players.map(p => p.pos + p.rank)).size === t.players.length) {
      const {roster, left, spots} = budget(t);
      if (fits(roster) && left >= spots * least) return t;
    }
    storageNote = 'The saved team was invalid. Starting with an empty team.';
  } catch {
    storageNote = 'Could not read the saved team. Starting with an empty team.';
  }
  return fresh();
}

function save() {
  try {
    localStorage.setItem(teamKey, JSON.stringify(team));
    storageNote = '';
  } catch {
    storageNote = 'Storage is unavailable. This team will be lost on reload.';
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

function outlook({roster, left, spots}) {
  const result = math.best(roster, left);
  const edge = math.expected(roster.concat(result.buys), bonus(team.players.some(p => p.allen)));
  const money = math.prize(edge) - math.prize(0);
  let markup = `<p class="edge"><b class="${tone(edge)}">${signed(edge, '', 1)} points a week</b> and
    <b class="${tone(money)}">${signed(money, '$')}</b> in prize money expected against the league's average team.</p>`;
  if (!team.players.some(p => p.keeper)) markup += note(`That team saves about $${facts.keepers.perTeam} on its keepers. Add yours first.`);
  const unspent = left - result.buys.reduce((s, [, v]) => s + (v || least), 0);
  if (unspent) markup += note(`These targets leave ${cash(unspent)} unspent.`);
  if (!spots) return markup;
  const rows = groups.map((pos, g) => {
    const buys = new Map();
    for (const [group, price] of result.buys) {
      if (group === g) buys.set(price, (buys.get(price) || 0) + 1);
    }
    if (!buys.size) return '';
    return `<tr><th scope="row">${badge(pos, g === 2 ? 'WR/TE' : pos)}</th><td><div>${[...buys].map(([price, count]) => {
      return `<span><b>${count > 1 ? count + ' × ' : ''}${cash(price || least)}</b> ${price ? `<small>around ${pos}${nearestRank(pos, price)}</small>` : ''}</span>`;
    }).join('')}</div></td></tr>`;
  }).join('');
  return markup + `<table class="targets" aria-label="Price targets and usual ranks"><tbody>${rows}</tbody></table>`;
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

function draft() {
  const {players} = team;
  const {spots, max, hold, spare} = budget(team);
  if (!integer(block.rank, data.curves[block.pos].length)) block.rank = 1;
  const keepers = players.filter(p => p.keeper).length;
  return `<section class="desk-form" id="block">
      ${head(block.keeper ? 'Add a keeper' : 'On the block')}
      <form>${filters(block.pos)}${stepper(block.pos, block.rank, 'Rank')}
        ${allenBox}
        <div class="result" id="bid" aria-live="polite" aria-atomic="true"></div>
        <div class="purchase"><label for="paid">${block.keeper ? 'Salary' : 'Price'} $</label>
          ${field('paid', '', max, block.keeper ? 'Salary' : 'Price', least)}
          <button class="primary" type="submit">${block.keeper ? 'Save keeper' : 'I got him'}</button></div>
        ${block.keeper ? '<button type="button" class="text" id="cancel">Cancel</button>' : ''}
      </form></section>
    <section class="team">
      <div class="section"><h2>Your team</h2>
      ${!block.keeper && spots && keepers < keeperLimit ? '<button class="text" id="keep">Add a keeper</button>' : ''}</div>
      <div id="storage" role="status">${storageNote}</div>
      ${players.length ? `<table class="roster">${tableHead(['Player', 'Paid', 'Worth', ''])}<tbody>
        ${players.map((p,i) => {
          const label = p.allen ? 'Josh Allen' : p.pos + ' ' + p.rank;
          return `<tr><th scope="row">${badge(p.pos)}${label}${p.keeper ? '<small>Keeper</small>' : ''}</th>
            <td>${cash(p.paid)}</td><td>$${playerValue(p)[1]}</td>
            <td><button class="text" aria-label="Remove ${label}" data-remove="${i}">Remove</button></td></tr>`;
        }).join('')}</tbody></table>` : ''}
      <div class="reserve">${reserve.map(k => `<div>
        <label class="check"><input type="checkbox" data-reserve="${k}" ${team[k] ? 'checked' : ''}>${k}</label>
        <label>$${field(k, team[k] ?? hold, spare + (team[k] ?? hold), k + ' price', least)}</label></div>`).join('')}</div>
      <div class="count"><span id="held"></span>
        <button class="text" id="reset">Start over</button></div>
      <div class="section" id="confirm" hidden>Clear your team?
        <button class="text" id="clear">Yes, start over</button><button class="text" id="back">Cancel</button></div>
    </section>
    <section>${head('Spend the rest like this')}<div id="outlook"></div></section>`;
}

function bindDraft() {
  $('#block h2').tabIndex = -1;
  const input = $('#paid'), allen = $('#allen'), form = $('#block form');
  function refresh() {
    const state = budget(team);
    $('#balance').textContent = `${cash(state.left)} left · ${state.spots} spot${state.spots === 1 ? '' : 's'} left`;
    $('#outlook').innerHTML = outlook(state);
    $('#storage').textContent = storageNote;
    for (const k of reserve) {
      $('#' + k).disabled = !team[k];
      $('#' + k).max = state.spare + (team[k] ?? state.hold);
      if (!team[k]) $('#' + k).value = state.hold;
    }
    $('#held').textContent = reserve.every(k => team[k]) ? '' : `${cash(state.hold)} reserved for each open spot at kicker and defense.`;
  }
  function quote() {
    const {pos, rank} = block;
    const {roster, left, spots, max} = budget(team);
    $('#allen-row').hidden = pos !== 'QB';
    if (pos !== 'QB') allen.checked = false;
    const p = {pos, rank, allen: allen.checked};
    let reason;
    if (!spots) reason = 'No spots left.';
    else if (!integer(rank, data.curves[pos].length)) reason = `Enter a rank from 1 to ${data.curves[pos].length}.`;
    else if (team.players.some(a => (a.pos === pos && a.rank === rank) || (a.allen && p.allen))) reason = 'Already on your team.';
    else if (!fits([...roster, playerValue(p)])) reason = `No ${pos} spot available. Choose another position.`;
    input.disabled = form.querySelector('[type=submit]').disabled = Boolean(reason);
    input.max = max;
    if (reason) {
      $('#bid').textContent = reason;
      input.value = '';
      return;
    }
    const usual = math.price(pos, rank);
    const most = math.ceiling(roster, left, playerValue(p), bonus(p.allen));
    const bid = most >= 1 && most < max ? Math.floor(most) : most; // whole dollars, except the last of your money
    $('#bid').innerHTML = `<strong>${bid ? 'Bid up to ' + cash(bid) : 'Pass'}</strong><span>League usually pays $${usual}</span>
      ${p.allen ? "<small>He's worth more than his rank</small>" : ''}`;
    input.value = Math.min(bid || usual, usual, max);
  }
  function redraw(focus, top = false) {
    $('.draft').innerHTML = draft();
    bindDraft();
    $(focus)?.focus({preventScroll: true});
    if (top) window.scrollTo(0, 0);
  }
  refresh();
  rankControls(block, quote);
  allen.onchange = quote;
  form.onsubmit = event => {
    event.preventDefault();
    if (input.disabled || !form.checkValidity()) return;
    team.players.push({...block, allen: allen.checked, paid: input.valueAsNumber});
    save();
    block.keeper = false;
    block.rank = Math.min(block.rank + 1, data.curves[block.pos].length);
    redraw('#block h2', true);
  };
  for (const id of ['keep', 'cancel']) {
    const button = $('#' + id);
    if (button) button.onclick = () => {
      block.keeper = id === 'keep';
      redraw('[aria-pressed=true]', true);
    };
  }
  for (const button of main.querySelectorAll('[data-remove]')) button.onclick = () => {
    team.players.splice(+button.dataset.remove, 1);
    save();
    redraw('#keep');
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
      $('#storage').textContent = storageNote;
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
  const [key, filter] = location.hash.slice(1).split('/');
  const tab = Object.hasOwn(titles, key) ? key : 'plan';
  const pos = positions.includes(filter) ? filter : 'RB';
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
  const response = await fetch('./data.json');
  if (!response.ok) throw new Error();
  data = await response.json();
  facts = data.facts;
  math = model(data);
  if (!Number.isFinite(math.expected(data.typical)) || !facts?.keepers || !data.sales?.length ||
      data.plan?.length !== SKILL || !data.prize?.length || !facts.fit || !facts.gaps ||
      ![facts.gain?.rank, facts.gain?.sales, facts.gain?.simple?.[0], facts.trust, facts.allenBonus,
        facts.par, facts.dollarsPerPoint, facts.keepers.three].every(Number.isFinite) ||
      !positions.every(p => data.sheet[p].length && data.curves[p].length)) throw new Error();
  team = restore();
  block.rank = openingRank();
  route();
  window.addEventListener('hashchange', () => {
    try { route(); } catch { failure(); }
  });
} catch {
  failure();
}
