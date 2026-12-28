// The weekly export fixes ownership, reviewed assets and prize draws together.
// Recalculate the price, lineup and resale legs on the current Desk snapshot.
import {check, current} from './resale.mjs';
import {prizeCheck, prizeReady} from './resale-view.mjs';

const usable = p => finderAsset(p, false, false) && !p.flag && (!p.s || p.tradeIR) && !p.provisional &&
  data.evidence.some(e => e.o === p.o && e.p === p.p && e.n === p.n);
const lead = side => side.reduce((a,b) => a.k > b.k || a.k === b.k && a.id < b.id ? a : b);
const item = p => label(p) + irTag(p) + (p.p === 'PICK' ? ' · ' + name(p.frm) : '');
const names = side => side.map(item).join(' + ');
const both = (a,b) => a >= 1 && b >= 1;
const calculated = new WeakMap();

function evaluate(t, index, isDouble) {
  if (!Array.isArray(t?.out) || !Array.isArray(t.into)) return;
  const ids = t.out.concat(t.into);
  if (!ids.every(Number.isInteger) || new Set(ids).size !== ids.length ||
      !(isDouble ? t.out.length === 2 && t.into.length === 2 :
        [1,2].includes(t.out.length) && ids.length === 3)) return;
  const left = t.out.map(i => assets[i]), right = t.into.map(i => assets[i]);
  const o = right[0]?.o;
  if (!data.teams[o] || o === me || !left.every(a => usable(a) && a.o === me) ||
      !right.every(a => usable(a) && a.o === o)) return;
  const pieces = left.concat(right);
  if (isDouble && pieces.some(p => p.p === 'PICK')) return;
  if (!isDouble) {
    const pair = left.length === 2 ? left : right;
    if (Math.min(...pair.map(p => p.k)) < .15 * lead(pair).k) return;
  }
  const q = finderPrice(left, right, data.top, data.haircut);
  if (!q?.priceOK) return;
  const swap = compare(left, right, o);
  const v = check(left, right, swap);
  if (!both(v.hold,v.otherHold) || !(Math.abs(t.gain-v.hold) <= .00501)) return;
  if (!isDouble && (q.t1 !== t.get || q.t2 !== t.give || !(Math.abs(t.partnerGain-v.otherHold) <= .00501))) return;
  const fit = fitForTrade(left, right);
  if (isDouble && (fit.focus !== t.focus || !(Math.abs(fit.relief-t.relief) <= .01))) return;
  const prize = prizeReady(t.prize) ? t.prize : null;
  const tested = prize && both(prize.us,prize.them);
  const resale = both(v.us,v.them);
  const rank = finderRank(pieces,true,v.hold,v.otherHold,Math.round(100*(swap.r-swap.g))/100);
  return {t,index,left,right,o,prize,tested,resale,fit,v,rank,q,
    title:names(left) + ' → ' + names(right), shape:''+left.length+right.length,
    group:[o,lead(left).id,lead(right).id].join('/')};
}

export function packageRows() {
  const plan = data.plan;
  if (!current(data) || plan?.owner !== me || plan.method !== 'starters-v1' ||
      !Array.isArray(plan.uneven) || !Array.isArray(plan.packages)) return [];
  if (!calculated.has(data)) {
    const all = plan.uneven.concat(plan.packages);
    const rows = all.map((t,i) => evaluate(t,i,i >= plan.uneven.length)).filter(Boolean);
    calculated.set(data, rows.sort((a,b) => finderOrder(a.rank,b.rank)));
  }
  return calculated.get(data);
}

export function openPackage(index) {
  const row = packageRows().find(x => x.index === index);
  if (!row || !current(data)) return;
  history.replaceState({...history.state, finderScroll:scrollY,
    expanded:[...document.querySelectorAll('.more-deals[open]')].map(d => d.dataset.group)},'');
  partner = row.o;
  selected = new Set([...row.left, ...row.right].map(p=>p.id));
  state.example = false;
  state.newOffer = true;
  go('trades');
}

// Filter individual terms before grouping so an IR alternative can lead its group.
export const statusMatch = pieces => !state.reserve ||
  pieces.some(p => p.s === 'IR') === (state.reserve === 'ir');
export function statusFilter() {
  return '<div class="finder-player reserve"><label for="reserve">Roster status<small>Check return dates for IR players.</small></label>' +
    select('reserve','Roster status',[['','All offers'],['ir','With IR'],['no-ir','Without IR']],state.reserve) +
    '</div>';
}

function results(rows, target, prefs) {
  const {shape,team,test,sort} = prefs, pos = state.tradePos;
  const value = r => sort === 'asset' ? r.rank.asset : sort === 'prize' ? r.prize?.us :
    sort === 'resale' ? r.v.us : r.v.hold;
  const ordered = rows.filter(r => statusMatch([...r.left,...r.right]) &&
    (!target || r.left.includes(target) || r.right.includes(target)) &&
    (!shape || r.shape === shape) && (!team || r.o === +team) &&
    (pos === 'All' || r.right.some(p => p.p === pos)) &&
    (test !== 'all' || r.tested && r.resale) && (test !== 'prize' || r.tested) &&
    (test !== 'resale' || r.resale)).sort((a,b) =>
      ((value(b) ?? -Infinity) - (value(a) ?? -Infinity)) || finderOrder(a.rank,b.rank));
  const grouped = new Map();
  for (const r of ordered) {
    if (!grouped.has(r.group)) grouped.set(r.group,[]);
    grouped.get(r.group).push(r);
  }
  return {ordered,groups:[...grouped.values()]};
}

const delta = n => '<b class="' + (n >= 1 ? 'up' : n <= -1 ? 'down' : '') + '">' + edgeCash(n) + '</b>';
function score(label,a,b) {
  return '<span>'+label+'</span>'+delta(a)+delta(b);
}
function deal(r) {
  const {left,right,v,prize:p,q,rank} = r;
  const note = r.tested && r.resale ? 'Both gain in all three' :
    !p || v.reason ? 'Partial check' : r.tested ? 'Resale changes the call' :
      r.resale ? 'Prize test differs' : 'Lineup gains only';
  const market = Math.abs(q.t1-q.t2)/Math.max(q.t1,q.t2);
  const warnings = [
    v.reason, v.later && 'Later pick resale is illustrative.',
    v.rookie && 'Resale excludes rookie scoring.',
    p && (Math.abs(p.us) <= 1.96*p.se || Math.abs(p.them) <= 1.96*p.otherSe) &&
      'At least one simulated gain or loss is within two standard errors of zero.'
  ].filter(Boolean);
  return '<div class="package-row"><div class="deal-meta"><span>' +
    left.length + ' for ' + right.length + '</span><span class="' + (r.tested && r.resale ? 'up' : '') + '">' +
    note + '</span></div><div class="deal-pieces"><small>Send</small><span>' + names(left) +
    '</span><small>Get</small><strong>' + names(right) + '</strong></div>' +
    '<div class="deal-math"><span>Projected change</span><span>You</span><span>Partner</span>' +
    score('Five-year lineup',v.hold,v.otherHold) + score('Prize test',p?.us,p?.them) +
    score('2027 + resale',v.us,v.them) + '</div>' +
    '<div class="deal-foot"><span>Lifetime assets ' + delta(rank.asset) +
    '<br>Adjusted KTC gap ' + (100*market).toFixed(1) + '%</span>' +
    action('Open in calculator','package:'+r.index,'primary') + '</div>' +
    '<details class="math-note"><summary>Check the numbers</summary>' +
    hint(gapNote(r.fit) + '. Adjusted KTC points you send ' + num(q.t2) + ' and receive ' + num(q.t1) +
      '. Recheck the 3% limit after prices move.') +
    (warnings.length ? hint(warnings.map(esc).join(' ')) : '') +
    (p ? prizeCheck([{prize:p}]) : hint('No matching prize test.')) + '</details></div>';
}
function group(list) {
  const [first,...others] = list;
  const expanded = history.state?.expanded?.includes(first.group);
  return '<article class="deal-card" data-offers="' + list.length + '"><h3>' + name(first.o) + '</h3>' +
    deal(first) + (others.length ? '<details class="more-deals" data-group="' + first.group + '"' +
    (expanded ? ' open' : '') + '><summary>' + others.length + ' alternative' +
    (others.length === 1 ? '' : 's') + ' for this exchange</summary>' +
    others.map(deal).join('') + '</details>' : '') + '</article>';
}

export function packages() {
  if (!current(data) || !data.plan?.uneven || data.plan.owner !== me)
    return hint('Package search is paused until both rosters, prices and player reviews match a current release. ' +
      link('trades','Price a deal manually'));
  const prefs = state.packagePrefs ||= {shape:'',team:'',test:'',sort:'lineup'};
  const target = resolveAsset(state.target);
  const {ordered,groups} = results(packageRows(),target,prefs);
  if (state.trades*pageSize.trades >= groups.length) state.trades=0;
  history.replaceState({...history.state, finder:{key,run:data.run,filters:{
    packagePrefs:prefs, target:state.target, tradePos:state.tradePos, trades:state.trades
  }}},'');
  const ctl = (field,text,opts) => '<label>' + text +
    select('package-'+field,text,opts,prefs[field]) + '</label>';
  const teams = data.teams.map((n,i)=>[i,n]).filter(([i])=>i!==me);
  return '<section class="packages"><div class="tools finder-tools">' +
    '<div class="finder-player">' + action(target ? 'Change' : 'Find player or pick','target','primary') +
    (target ? '<span>' + playerLink(target) + irTag(target) + '</span>' + action('Clear','unpin','text') : link('trades','Calculator')) +
    '</div><div class="package-filters">' +
    ctl('shape','Trade size',[['','All packages'],['12','Send 1, get 2'],['21','Send 2, get 1'],['22','Two for two']]) +
    ctl('team','Trade partner',[['','All teams'],...teams]) +
    ctl('test','Both gain in',[['','Lineups'],['prize','Lineups + prize test'],['resale','Lineups + resale'],['all','All three']]) +
    ctl('sort','Rank by',[['lineup','Lineup gain'],['asset','Lifetime assets'],['prize','Prize test'],['resale','2027 + resale']]) +
    '</div>' + statusFilter() + '<div class="recv">Receive position</div>' + filters('tradePos') + '</div>' +
    '<div class="deal-total" aria-live="polite"><b>' + groups.length + ' exchange' + (groups.length===1?'':'s') +
    ' · ' + ordered.length + ' offer' + (ordered.length===1?'':'s') + '</b>' + action('Reset','reset-packages','text') + '</div>' +
    '<details class="math-note"><summary>How we choose the best offer</summary>' +
    hint('Both lineups gain at least $1 and both adjusted KTC prices clear the 3% limit. IR is flagged on either side without changing the rank. Other unresolved concerns still block a package. Each group keeps the same partner and highest KTC asset on each side. Your selected ranking picks the first offer. Ties favor lineup gain, then lifetime value.') +
    hint('Lineup gains include depth through 2031. The separate prize test simulates finishes and future picks. Resale assumes you sell after one year. Never add the three estimates. A positive outcome cannot predict acceptance.') +
    '</details>' + pager(groups.length) +
    (groups.length ? '<div class="deal-grid">' + batch(groups).map(group).join('') + '</div>' + pager(groups.length,true)
      : hint((target?.check && !target.tradeIR ? 'This player is under review. ' : 'No package meets those filters. ') +
        link('trades/finder','Check one-for-ones') + ' or ' + link('trades','try a manual trade') + '.')) + '</section>';
}
