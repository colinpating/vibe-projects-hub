// Use the same revision-checked class rows and rank study as the position pages.
import { mean, positions } from './class-data.mjs';

function comparison(db, position) {
  const [n, model, baseline] = db.accuracy(position);
  const rows = db.all.filter(r => r.p === position && r.year >= 2008 && r.year <= 2021 &&
    r.held && [r.projected, r.result, r.base].every(Number.isFinite))
    .sort((a, b) => b.projected - a.projected);
  if (!rows.length || model == null) return hint('No completed classes for this position.');
  const groups = Array.from({ length: 5 }, (_, i) => {
    const players = rows.slice(i * rows.length / 5, (i + 1) * rows.length / 5);
    return { players, projected: mean(players.map(r => r.projected)), actual: mean(players.map(r => r.result)) };
  });
  const max = Math.max(1, ...groups.flatMap(g => [g.projected, g.actual]));
  const bar = n => '<i style="width:' + 100 * n / max + '%"></i>';
  return head('How well did the model rank ' + position + 's?', n + ' players') +
    hint('In the 2008–21 draft classes, the correlation between predicted and actual ranks was <b>' +
      val(model, 4) + '</b>' + (baseline == null ? ' using NFL pick alone' :
        ', compared with <b>' + val(baseline, 4) + '</b> using only NFL pick and age') +
      '. Each class was left out of its own training data. Closer to 1 means a better match.') +
    (['QB', 'TE'].includes(position) ?
      hint('The rank study uses its original scoring. The grades below use the selected league.') : '') +
    head('Projected vs. actual points') +
    hint('Average points above the research replacement level over five NFL seasons, discounted 8% a year. ' +
      'Players are grouped by projected grade. Open a group to see who beat or missed it.') +
    '<div class="grade-key"><span>Projected</span><span>Actual</span></div>' +
    groups.map(({ players, projected, actual }, i) =>
      '<details class="grade-group"><summary>' + ['Top 20%', '20–40%', '40–60%', '60–80%', 'Last 20%'][i] +
      '<span class="grade-plot">' + bar(projected) + bar(actual) + '</span>' +
      '<span>' + val(projected, 1) + '</span><span>' + val(actual, 1) + '</span></summary>' +
      '<div class="gridRoll" tabindex="0" role="region" aria-label="Player grades">' +
      table(['Player', 'Class', 'Projected', 'Actual'], players.map(r => row([
        action(esc(r.n), 'record:' + r.id, 'text'), r.year, val(r.projected, 1), val(r.result, 1),
      ]))) + '</div></details>').join('') +
    hint('These grades measure production. ' + link('draft/rookies', 'Draft prices') +
      ' include lifetime payout value and use a different scale.');
}

// Load the existing public study on demand. Its player charts and methodology
// stay with the original publisher instead of acquiring a second implementation.
function mountStudy() {
  const fold = document.querySelector('#full-study');
  fold.ontoggle = () => {
    if (!fold.open || fold.querySelector('iframe')) return;
    const frame = document.createElement('iframe');
    frame.title = 'Prospect model studies and historical charts';
    const url = new URL(fold.querySelector('a').href);
    url.searchParams.set('view', 'studies');
    frame.src = url.href;
    const status = fold.querySelector('[role=status]');
    status.textContent = 'Loading studies…';
    frame.addEventListener('load', () => {
      if (!frame.isConnected) return;
      const doc = frame.contentDocument;
      const root = doc?.getElementById('dash-root');
      if (!root || doc.documentElement.dataset.view !== 'studies' ||
          doc.querySelector('#snapshot')?.textContent.trim() !== 'from ' + data.boardDate ||
          frame.contentWindow.office?.league !== office.league) {
        status.textContent = 'The full report is unavailable or from a different release.';
        frame.remove();
        return;
      }
      // Links to cited sources must navigate the tab, not replace this study
      // with a site that cannot be framed. Keep in-page navigation local.
      doc.addEventListener('click', e => {
        const a = e.target.closest('a[href]');
        if (a && a.origin !== location.origin) a.target = '_top';
      }, true);
      const resize = new frame.contentWindow.ResizeObserver(() => {
        if (frame.isConnected && fold.open) frame.style.height = Math.ceil(root.getBoundingClientRect().height) + 'px';
      });
      resize.observe(root);
      status.textContent = '';
      frame.contentWindow.scrollTo(0, 0);
    }, { once: true });
    fold.append(frame);
  };
}
document.addEventListener('office-theme', () => {
  const doc = document.querySelector('#full-study iframe')?.contentDocument;
  if (doc && doc.documentElement.dataset.theme !== document.documentElement.dataset.theme)
    doc.getElementById('theme')?.click();
});

export function prepare(db) {
  function html() {
    const pos = location.hash.split('/')[2];
    const chosen = positions.includes(pos) ? pos : 'WR';
    const anchor = (chosen === 'WR' ? '' : chosen.toLowerCase() + '-') + 'model-notes';
    return '<nav class="study-switch" aria-label="Research position">' + positions.map(p =>
      '<a href="#draft/research/' + p + '"' + (p === chosen ? ' aria-current="page"' : '') + '>' + p + '</a>',
    ).join('') + '</nav>' + comparison(db, chosen) +
      '<details id="full-study"><summary>Full model studies and player charts</summary>' +
      hint('<a href="' + esc(office.link('prospects') + '#' + anchor) +
        '">Open original prospect report</a> · Includes all positions, tested inputs and methodology.') +
      '<div role="status"></div></details>';
  }
  return { html, mount: mountStudy };
}
