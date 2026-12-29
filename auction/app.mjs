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

function bars(series) {
  const values = series.flatMap(([, rows]) => rows.map(r => r[1]));
  const min = Math.min(0, ...values), max = Math.max(0, ...values);
  const x = v => pct((v - min) / (max - min || 1));
  return `<div class="bars">${series.map(([label, rows]) => {
    const best = Math.max(...rows.map(r => r[1]));
    return `<h4>${label}</h4>${rows.map(([name, value]) =>
      `<div class="bar-row"><span>${escape(name)}</span><div style="--zero:${x(0)}">
        <span class="${value === best ? 'best' : ''}" style="left:${x(Math.min(0, value))};width:${pct(Math.abs(value) / (max-min || 1))}"></span>
        <b class="${value < 0 ? 'negative' : ''}" style="left:${x(value)}">${signed(value, '', 1)}</b>
      </div></div>`).join('')}`;
  }).join('')}</div>`;
}

function seasons() {
  const peak = Math.max(...data.allen.map(row => row[1]));
  return `<div class="seasons" aria-label="Josh Allen points a week">${data.allen.map(([year, points]) =>
    `<div><b>${points.toFixed(1)}</b><span style="height:${88 * points / peak}px"></span>${year}</div>`).join('')}</div>`;
}

function story(label, claim, copy, figure = '') {
  return `<section class="story">${label ? head(label) : ''}<h3>${claim}</h3><p>${copy}</p>${figure}</section>`;
}

function plan() {
  const { gain, trust, mid, shapes, flex, te, allenLow, allenHigh, allenStop, dollarsPerPoint } = facts;
  const band = data.bands[4];
  const [low, high] = band.label.slice(1).split('–');
  const [allenPrice, allenGain] = data.allenGain[1];
  const even = flex.filter(([, points]) => Math.abs(points) < 0.1).map(([price]) => cash(price));
  const behind = te.map(([, points]) => -points);
  const firstYear = data.allen[0][0], lastYear = data.allen.at(-1)[0];
  const saleYears = data.sales.map(row => row[3]);
  return story(`Where the $${CAP} goes`,
    'Prices are close to fair, so no split wins by much.',
    `Looking back, this one beat a typical team by ${gain.rank} to ${gain.sales} points a week. Rebuilt without the season it was scored on, the edge was gone. The best simple split, picked the same way, kept ${gain.simple[0]}. Any one price can move within its range for less than a tenth of a point.`,
    planTable()) +
    story('Back or receiver?', `From $${escape(low)} to $${escape(high)}, buy the back.`,
      `He added ${mid.rb} points a week to a typical lineup. A receiver at the same price added ${mid.wr}. The back won in all ${mid.seasons} seasons, and still leads without the two best ones.`,
      bands()) +
    story('Stars, scrubs or balanced?', 'One star back or two strong ones, not five in the middle.',
      'The same money, split different ways, against a typical team. The other loser was a $3 quarterback.',
      bars([['Quarterback', shapes.qb], ['Backs', shapes.rb], ['Receivers', shapes.wr]])) +
    story('Who plays flex?', `A back, about ${['no', 'one', 'two', 'three', 'four', 'five'][Math.round(facts.flexBack * 5)]} weeks in five.`,
      `At the same price a back beat a receiver everywhere${even.length ? ` but ${even.join(' and ')}, where it was even` : ''}.`,
      bars([['Back minus receiver, points a week', flex.map(([price, points]) => [cash(price), points])]])) +
    story('Tight ends', 'No bargain here.',
      `Up to $${te.at(-1)[0]}, a tight end gave ${Math.min(...behind)} to ${Math.max(...behind)} points a week less than a receiver at the same price. Above $15 the gain came from Travis Kelce in 2020–22.`) +
    story('Josh Allen', 'The one player worth chasing.',
      `He has scored ${allenLow} to ${allenHigh} points a week for seven straight seasons. At $${allenPrice} he added about ${Math.round(allenGain)} points a week over this plan. With one fewer point a start and two more missed games, he'd still break even at $${allenStop}.`,
      seasons() + note('Without him, a $14 quarterback did as well as a $20 one on the same budget.')) +
    story('What a point is worth', `About $${dollarsPerPoint} a year for each point a week.`,
      'A division winner collects 15% and skips to the final four, about $900 of a $3,000 pool on average. Second place is worth $375 and a wild card $225.',
      `<div class="graph" id="prize"></div><small>Points a week above or below average</small>`) +
    `<details><summary>How this works and what it assumes</summary><ul>
      <li>Seven seasons, ${firstYear} to ${lastYear}, scored with the league's rules: 3 points a passing touchdown, 1 per 20 passing yards, nothing for a catch.</li>
      <li>Thousands of $${CAP} rosters bought at the league's usual price for each rank, then played week by week with that week's expert rankings, byes, injuries and pickups only after Weeks 4, 8 and 12.</li>
      <li>Prices come from four real auctions, ${Math.min(...saleYears)} to ${Math.max(...saleYears)}. The earlier seasons use the same price for the same rank.</li>
      <li>Bids start from a fair market and count ${Math.round(100 * trust)}% of the differences the study found, the weight that best predicted seasons left out.</li>
      <li>Forecasts treat the plan as an average split, because its edge didn't survive the blind test. Only better prices, keepers and Josh Allen move them up.</li>
      <li>The blind test rebuilds everything without one season, prices included, then plays its plan in that season.</li>
      <li>Prize money assumes a $3,000 championship pool and playoff rounds that are coin flips, because rosters are redrafted each week.</li>
      <li>The Giants' and Lions' Week 16 stats weren't out yet, so projections stand in.</li>
      <li>Two AI analysts, Claude and ChatGPT's Codex, worked separately and then checked each other.</li>
    </ul></details>`;
}

function filters(pos) {
  return `<div class="filters" role="group" aria-label="Position">${positions.map(p =>
    `<button type="button" aria-pressed="${p === pos}" data-pos="${p}">${p}</button>`).join('')}</div>`;
}

function prices(pos) {
  return `<div class="tools">${filters(pos)}</div>
    <section class="story"><h3>Rank sets the price: it explains ${facts.fit[pos]}% of what this league pays.</h3>
      <div class="keys"><span><i class="sample"></i>League pays</span><span><i class="sample"></i>Most to bid</span>
        ${legend('Kept', 'Bought')}</div>
      <div class="graph" id="market-chart" tabindex="0" role="slider" aria-label="${pos} rank"
        aria-valuemin="1" aria-valuemax="${data.curves[pos].length}" aria-valuenow="1"></div>
      <small>${pos} rank · Tap a rank or use the arrow keys for sales.</small>
    </section>
    <table class="quotes" aria-label="${pos} prices">${tableHead(['Rank', 'League pays', 'Most to bid', 'Difference'])}
    <tbody>${data.sheet[pos].map(([rank, usual, bid]) =>
      `<tr><th scope="row">${badge(pos, pos + rank)}</th><td>$${usual}</td><td><strong>$${bid}</strong></td>
        <td class="${tone(bid - usual)}">${signed(bid - usual, '$')}</td></tr>`).join('')}</tbody></table>` +
    note("Most to bid is the price where getting him is no better than passing, if he's the last one left in his price range. It starts from an empty team.");
}

// Use CSS pixels for the axes so the type stays legible at every width.
function plot(width, left, right, ceiling, step, ticks, label) {
  const x = value => 44 + (width - 58) * (value - left) / (right - left);
  const y = value => 197 - 185 * value / ceiling;
  const line = (rows, color, dash = '') =>
    `<polyline points="${rows.map(([a,b]) => `${x(a)},${y(b)}`).join(' ')}" fill="none" stroke="var(--${color})" stroke-width="2.3" stroke-dasharray="${dash || 'none'}"/>`;
  const dot = (a, b, attr) => `<circle cx="${x(a)}" cy="${y(b)}" ${attr}/>`;
  let axes = '';
  for (let i = 0; i <= ceiling; i += step) {
    axes += `<path class="gridline" d="M44 ${y(i)}H${x(right)}"/><text x="37" y="${y(i)+4}" text-anchor="end">$${i}</text>`;
  }
  for (const i of ticks) axes += `<text x="${x(i)}" y="217" text-anchor="middle">${label(i)}</text>`;
  return {x, y, line, dot, svg: contents => `<svg height="224" aria-hidden="true">${axes}${contents}</svg>`};
}

function drawPrize(node) {
  const rows = data.prize;
  const {x, y, line, dot, svg} = plot(node.clientWidth, rows[0][0], rows.at(-1)[0],
    Math.ceil(rows.at(-1)[1] / 200) * 200, 200, rows.map(r => r[0]).filter(n => n % 4 === 0), n => signed(n));
  const avg = math.prize(0);
  node.setAttribute('role', 'img');
  node.ariaLabel = `Expected prizes from $${rows[0][1]} to $${rows.at(-1)[1]}. Average team $${avg}.`;
  node.innerHTML = svg(line(rows, 'brand') + `<path class="axisline" d="M${x(0)} 197V${y(avg)}"/>
    ${dot(0, avg, 'class="locator" r="5"')}<text class="exact halo" x="${x(0)-4}" y="${y(avg)-15}" text-anchor="end">Average $${avg}</text>`);
}

function drawPrices(node, pos) {
  const sales = data.sales.filter(([p]) => p === pos);
  const curve = data.curves[pos], sheet = data.sheet[pos];
  const max = curve.length;
  const step = max <= 30 ? 5 : 10;
  const top = Math.max(...curve, ...sheet.map(r => r[2]), ...sales.map(r => r[2]));
  const ticks = curve.map((_,i) => i+1).filter(r => r === 1 || r % step === 0);
  const { x, dot, line, svg } = plot(node.clientWidth, 1, max, Math.ceil(top / step) * step, step, ticks, String);
  node.innerHTML = svg(sales.map(([,rank,price,,kept]) => dot(rank, price, kept ?
    'r="3.5" fill="none" stroke="var(--sub)" stroke-width="1.4"' :
    'r="3.5" fill="var(--brand)" opacity=".35"')).join('') +
    line(curve.map((price,i) => [i+1, price]), 'text') + line(sheet.map(([rank,,bid]) => [rank,bid]), 'brand', '6 4') +
    '<g></g>') + '<div class="tip" hidden></div>';
  const tip = node.querySelector('.tip'), marker = node.querySelector('g');
  function show(rank) {
    rank = Math.min(max, Math.max(1, rank));
    const usual = math.price(pos, rank);
    const bid = sheet.find(row => row[0] === rank)?.[2] ??
      Math.floor(math.ceiling([], CAP - reserve.length, [math.group(pos), usual]));
    const list = sales.filter(row => row[1] === rank).sort((a,b) => a[3]-b[3]);
    tip.innerHTML = `<strong>${pos}${rank}</strong><span>League pays $${usual}</span><span>${bid ? 'Most to bid $' + bid : 'Pass while you have money'}</span>` +
      (list.map(([,,price,year,kept]) => `<span>${year} · $${price}${kept ? ' kept' : ''}</span>`).join('') || 'No sales');
    tip.hidden = false;
    tip.style.left = `${Math.max(0, Math.min(node.clientWidth-tip.offsetWidth, x(rank) + (rank > max/2 ? -tip.offsetWidth-10 : 10)))}px`;
    marker.innerHTML = `<path class="hoverline" d="M${x(rank)} 10V197"/>${dot(rank, usual, 'class="locator" r="4"')}`;
    node.ariaValueNow = rank;
    node.ariaValueText = tip.innerText;
  }
  function hide() {
    tip.hidden = true;
    marker.innerHTML = '';
  }
  node.onclick = event => show(Math.round(1 + (event.clientX - node.getBoundingClientRect().left - x(1)) / (x(2) - x(1))));
  node.onblur = hide;
  node.onkeydown = event => {
    const rank = Number(node.ariaValueNow);
    const keys = {ArrowLeft: rank-1, ArrowDown: rank-1, ArrowRight: rank+1, ArrowUp: rank+1,
      Home: 1, End: max, Enter: rank, ' ': rank};
    if (event.key === 'Escape') hide();
    if (!Object.hasOwn(keys, event.key)) return;
    event.preventDefault();
    show(keys[event.key]);
  };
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
      `That's about $${Math.round(three * facts.dollarsPerPoint)} a year, more than any split of the budget kept when tested blind. The league keeps about ${perYear} players a year and saves $${saved} on each.`) +
    story('', 'Use cheap spots on rookies.',
      `${rookies[0]} of ${rookies[1]} rookies bought for $5 or less were worth at least $8 more than their salary a year later. For everyone else it was ${others[0]} of ${others[1]}.`);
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
  const graph = main.querySelector('.graph');
  if (graph) {
    let width;
    const draw = () => {
      if (width === graph.clientWidth) return;
      width = graph.clientWidth;
      if (tab === 'prices') drawPrices(graph, pos);
      else drawPrize(graph);
    };
    draw();
    observer = new ResizeObserver(draw);
    observer.observe(graph);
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
      data.plan?.length !== SKILL || !data.prize?.length || !facts.fit || !facts.mid ||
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
