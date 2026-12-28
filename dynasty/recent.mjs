// Isolate one past exchange. Current rosters are read-only, including picks
// or players subsequently traded away by either participant.
function reprice(t, lookup) {
  const clubs = t.teams.slice().sort((a,b)=>Number(b===me)-Number(a===me));
  const pieces = t.items.map(x=>({...x,a:lookup.get(x.id)}));
  const missing = t.other.map(x=>x.label).concat(pieces.filter(x=>!x.a?.t).map(x=>x.id.split('|')[0]));
  const moved = pieces.some(x=>x.a && x.to!==x.a.o);
  const changed = new Set(pieces.map(x=>x.a));
  const warnings = pieces.filter(x=>x.a && (x.a.check || x.a.flag || x.a.s || x.a.provisional));
  const group = o => pieces.filter(x=>x.to===o).map(x=>x.a);
  const describe = o => pieces.filter(x=>x.to===o).map(x=>esc(x.a?.n ?? x.id.split('|')[0]))
    .concat(t.other.filter(x=>x.to===o).map(x=>esc(x.label))).join(' + ') || 'No return recorded';
  const sides = clubs.map(o=>'<div class="got"><b>'+name(o)+'</b> received<br>'+describe(o)+'</div>').join('');
  if (missing.length || changed.size!==pieces.length || clubs.length!==2)
    return sides + hint('No verdict. Missing or ambiguous values for ' + missing.map(esc).join(', ') + '.');
  const gain = o => {
    const rest = assets.filter(a=>a.o===o && !changed.has(a));
    const sent = pieces.filter(x=>x.from===o).map(x=>x.a);
    const got = group(o);
    const before = rest.concat(sent), after = rest.concat(got);
    const years = yrs.map((_,h)=>37*(teamValue(data,after,h,null,o)-teamValue(data,before,h,null,o)));
    return {years,total:add(years,n=>n),lt:add(got,a=>a.value)-add(sent,a=>a.value)};
  };
  const [a,b] = clubs.map(gain);
  const value = n => '<b class="'+(n>=1?'up':n<=-1?'down':'')+'">'+edgeCash(n)+'</b>';
  const header = ['Change', ...clubs.map(name)];
  return sides + table(header,[row(['Lifetime assets',value(a.lt),value(b.lt)]),
    row(['Five-year lineup',value(a.total),value(b.total)])],'deal-review') +
    '<details class="math-note"><summary>Year by year</summary>' +
    table(['Lineup',...clubs.map(name)],yrs.map((y,h)=>row([y,value(a.years[h]),value(b.years[h])])),'deal-review') +
    hint('Lifetime assets include later pick years. The lineup view ends in 2031. Later picks use projected slots and 2029 prices use a generic class.') +
    '</details>' + (moved ? hint('An asset moved again. This comparison isolates the original exchange and excludes those later moves.') : '') +
    (warnings.length ? hint('Review current projections for ' + warnings.map(x=>esc(x.a.n)).join(', ') + '.') : '');
}

export function recent() {
  if (!Array.isArray(data.recent) || !data.matched)
    return hint('League trade review needs matching roster and price releases.');
  const lookup = new Map();
  for (const a of assets) {
    const id = a.n + '|' + a.p;
    lookup.set(id, lookup.has(id) ? null : a);
  }
  const records = data.recent.filter(t=>!state.myTrades || t.teams.includes(me));
  return '<section class="recent">' + head('League trades', action(state.myTrades ? 'Show all trades' : 'Only my trades','my-trades','text')) +
    hint('Repriced on ' + shortDate(data.built) + ' using current rosters. Each comparison reverses just that trade. This shows today’s projections. Historical prices and realized results may differ.') +
    (records.length ? '<div class="deal-grid">' + records.map(t=>'<article class="deal-card"><h3>' +
      shortDate(t.when)+(t.teams.includes(me)?' · Your trade':'')+'</h3>'+reprice(t,lookup)+'</article>').join('') +
      '</div>' : hint('No trades recorded for this selection.')) + '</section>';
}
