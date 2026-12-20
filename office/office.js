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
  const icons = {
    desk: 'M3 10 12 3l9 7v11h-6v-7H9v7H3Z',
    players:
      'M15 20v-2a6 5 0 0 0-12 0v2M13 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M17 4a3.5 3.5 0 0 1 0 7m1 3c2 .8 3 2 3 5',
    trades: 'M3 7h17l-4-4m5 14H4l4 4',
    draft: 'M8 5H4v16h16V5h-4M8 3h8v4H8zM8 11h8m-8 5h5',
    league:
      'M7 3h10v6c0 8-10 8-10 0ZM7 5H3c0 4 1 6 5 6m9-6h4c0 4-1 6-5 6m-4 4v5m-4 1h8',
    insights: '',
  };
  const sections = Object.keys(icons);
  const valid = (key) => key === 'sf' || key === '1qb';
  const fromURL = () => {
    const hash = page === 'desk' && location.hash.split('/')[1];
    return valid(hash)
      ? hash
      : new URLSearchParams(location.search).get('league');
  };
  function saved() {
    try {
      return localStorage.getItem('desk.league');
    } catch {
      return null;
    }
  }
  let current;
  bar.innerHTML = `<div class="mast">
        <a data-dest="projects" aria-label="Dynasty Desk, all projects" class="wordmark">Dynasty Desk</a>
        <nav aria-label="Main">${sections.map((k) => `<a data-tab="${k}"><svg width="21" height="21" aria-hidden="true" viewBox="0 0 24 24"><path d="${icons[k]}" stroke="currentColor" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>${k[0].toUpperCase() + k.slice(1)}</a>`).join('')}</nav>
        <select id="league" aria-label="Fantasy league">
          <option value="sf">Super Dynasty</option>
          <option value="1qb">Die Nasty</option>
        </select>
        <a class="research" data-tab="insights">Insights</a>
        <button type="button" id="theme" aria-label="Switch theme">
          <svg width="18" height="18" aria-hidden="true" viewBox="0 0 20 20">
            <circle cx="10" cy="10" r="8" stroke="currentColor" stroke-width="1.7" fill="none" />
            <path d="M10 2a8 8 0 0 0 0 16Z" fill="currentColor" />
          </svg>
        </button>
      </div>
    `;
  const params = new URLSearchParams(location.search);
  let theme = params.get('theme');
  try {
    theme ??= localStorage.getItem('desk.theme');
  } catch {}
  const toggle = bar.querySelector('#theme');
  function paint(v) {
    theme = v === 'light' ? 'light' : 'dark';
    document.documentElement.dataset.theme = theme;
    toggle.ariaLabel =
      theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme';
    try {
      localStorage.setItem('desk.theme', theme);
    } catch {}
  }
  paint(theme);
  toggle.addEventListener('click', () => {
    paint(theme === 'light' ? 'dark' : 'light');
    sync(current, true);
    document.dispatchEvent(new CustomEvent('office-theme', { detail: theme }));
  });
  function active(tab) {
    bar.querySelectorAll('[data-tab]').forEach((a) => {
      if (a.dataset.tab === tab) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
  }
  active({ trades: 'trades', season: 'league', prospects: 'draft' }[page]);
  const select = bar.querySelector('select');
  function link(dest, tab = 'desk') {
    return (
      base +
      paths[dest] +
      '?league=' +
      current +
      '&theme=' +
      theme +
      (dest === 'desk' ? '#' + tab : '')
    );
  }
  function sync(key, explicit = false) {
    if (!valid(key)) return;
    select.value = current = key;
    try {
      localStorage.setItem('desk.league', key);
    } catch {
      /* URL links carry state */
    }
    if (explicit && hosted) {
      const url = new URL(location.href);
      url.searchParams.set('league', key);
      url.searchParams.set('theme', theme);
      try {
        history.replaceState(history.state, '', url);
      } catch {
        /* embedded page */
      }
    }
    for (const anchor of document.querySelectorAll('a[href*="league="]')) {
      const url = new URL(anchor.href);
      if (url.origin !== new URL(base, location.href).origin || !url.searchParams.has('theme')) continue;
      url.searchParams.set('league', key);
      url.searchParams.set('theme', theme);
      anchor.href = url.href;
    }
    bar
      .querySelectorAll('[data-tab]')
      .forEach(
        (a) =>
          (a.href =
            page === 'desk'
              ? '#' + a.dataset.tab
              : link('desk', a.dataset.tab)),
      );
    bar
      .querySelectorAll('[data-dest]')
      .forEach((a) => (a.href = link(a.dataset.dest)));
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
    sections,
    active,
    hosted,
  };
  select.addEventListener('change', () => {
    sync(select.value, true);
    document.dispatchEvent(
      new CustomEvent('office-league', { detail: current }),
    );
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
    root
      .querySelectorAll?.('.scroll > table,.tablewrap > table')
      .forEach((t) => watch.observe(t));
  }
  function watchTables() {
    track(document);
    if (page === 'season') {
      new MutationObserver((records) => {
        for (const r of records) r.addedNodes.forEach(track);
      }).observe(document.querySelector('main'), {
        childList: true,
        subtree: true,
      });
    }
  }
  if (document.readyState === 'loading')
    document.addEventListener('DOMContentLoaded', watchTables);
  else watchTables();
  // Back/forward cache may restore the browser's old select value.
  function restore() {
    const previous = current, oldTheme = theme;
    paint(new URLSearchParams(location.search).get('theme') || theme);
    const k = fromURL();
    sync(valid(k) ? k : current);
    if (theme !== oldTheme) document.dispatchEvent(new CustomEvent('office-theme', {detail: theme}));
    if (page !== 'desk' && current !== previous)
      document.dispatchEvent(new CustomEvent('office-league', {detail: current}));
    // The browser may restore form values after popstate.
    setTimeout(() => { select.value = current; }, 0);
  }
  window.addEventListener('popstate', restore);
  window.addEventListener('pageshow', restore);
})();
