// Shared by the Pages site and both standalone dashboards. The entry script
// sits beside its mount, before any league-specific renderers.
(() => {
  const bar = document.querySelector('[data-office]');
  const page = bar.dataset.office;
  const paths = {
    projects: '',
    desk: 'dynasty/',
    trades: 'ktc-redux/',
    season: 'maxpf/',
    prospects: 'nfl-prospect-model/',
  };
  const hosted =
    /^https?:$/.test(location.protocol) &&
    (!paths[page] ||
      location.pathname.endsWith('/' + paths[page]) ||
      location.pathname.endsWith('/' + paths[page] + 'index.html'));
  const base = hosted
    ? page === 'projects'
      ? './'
      : '../'
    : 'https://colinpating.github.io/vibe-projects-hub/';
  const labels = { desk: 'Desk', trades: 'Trades', season: 'MaxPF', prospects: 'Prospects' };
  const valid = (key) => key === 'sf' || key === '1qb';
  const fromURL = () => {
    const hash = page === 'desk' && location.hash.split('/')[1];
    return valid(hash) ? hash : new URLSearchParams(location.search).get('league');
  };
  function saved() {
    try {
      return localStorage.getItem('desk.league');
    } catch {
      return null;
    }
  }
  let current;
  bar.innerHTML = `<div class="fo-inner">
    <a class="fo-brand" data-dest="projects" aria-label="Front office, all projects">
      <svg viewBox="0 0 52 36" width="46" height="32" fill="currentColor" aria-hidden="true">
        <g transform="rotate(-24 26 18)">
          <path d="M1 18Q10 4 26 4T51 18Q42 32 26 32T1 18Z"/>
          <path d="M10 9v18M42 9v18M15 18h22M20 14v8m6-8v8m6-8v8" stroke="var(--gold)" stroke-width="2.5"/>
        </g>
      </svg>Front office</a>
    <nav class="fo-nav" aria-label="Front office">${Object.entries(labels)
      .map(([k, v]) => `<a data-dest="${k}" ${page === k ? 'aria-current="page"' : ''}>${v}</a>`)
      .join('')}</nav>
    <label class="fo-choice"><select id="league" aria-label="Switch league">
      <option value="sf">Super Dynasty (SF)</option><option value="1qb">Die Nasty (1QB)</option>
    </select><svg viewBox="0 0 12 8" width="12" height="8" aria-hidden="true"><path d="m1 1 5 5 5-5" fill="none" stroke="currentColor" stroke-width="2"/></svg></label>
  </div>`;
  const select = bar.querySelector('select');
  function link(dest, tab = 'insights') {
    return base + paths[dest] + (dest === 'desk' ? '#/' + current + '/' + tab : '?league=' + current);
  }
  function sync(key, explicit = false) {
    if (!valid(key)) return;
    select.value = current = key;
    try {
      localStorage.setItem('desk.league', key);
    } catch {
      /* URL links carry state */
    }
    if (explicit && page !== 'desk' && hosted) {
      const url = new URL(location.href);
      url.searchParams.set('league', key);
      try {
        history.replaceState(history.state, '', url);
      } catch {
        /* embedded page */
      }
    }
    bar.querySelectorAll('[data-dest]').forEach((a) => (a.href = link(a.dataset.dest)));
  }
  const initial = fromURL();
  const stored = saved();
  sync(valid(initial) ? initial : valid(stored) ? stored : 'sf');
  window.office = {
    get league() {
      return current;
    },
    sync,
    link,
    hosted,
  };
  select.addEventListener('change', () => {
    sync(select.value, true);
    document.dispatchEvent(new CustomEvent('office-league', { detail: current }));
  });
  // Give only horizontally overflowing tables a keyboard stop. Newly
  // inserted rows and previously hidden sections both change table size.
  const watch = new ResizeObserver((entries) => {
    for (const { target } of entries) {
      const wrap = target.parentElement;
      if (!wrap?.matches('.scroll,.tablewrap')) continue;
      if (wrap.scrollWidth > wrap.clientWidth + 1) wrap.tabIndex = 0;
      else wrap.removeAttribute('tabindex');
    }
  });
  function track(root) {
    if (root.matches?.('table')) watch.observe(root);
    root.querySelectorAll?.('.scroll > table,.tablewrap > table').forEach((t) => watch.observe(t));
  }
  function watchTables() {
    track(document);
    if (page === 'season') {
      new MutationObserver((records) => {
        for (const r of records) r.addedNodes.forEach(track);
      }).observe(document.querySelector('main'), { childList: true, subtree: true });
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watchTables);
  else watchTables();
  // Back/forward cache may restore the browser's old select value.
  window.addEventListener('pageshow', () => sync(current));
})();
