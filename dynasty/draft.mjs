// Loaded on demand for Draft views that use the room styles.
const css = document.createElement('link');
css.href = new URL('draft.css' + new URL(import.meta.url).search, import.meta.url);
css.rel = 'stylesheet';
document.head.append(css);

export const slotName = (n) => Math.ceil(n / 12) + '.' + String(((n - 1) % 12) + 1).padStart(2, '0');

export async function prepare(view, k, model) {
  if (view === 'odds') return (await import('./draft-odds.mjs')).prepare(k, model);
  const ui = await import('./classes.mjs');
  if (view === 'research') {
    const { db } = await ui.context(k, model);
    return (await import('./research.mjs')).prepare(db);
  }
  return ui.prepare(view, k, model);
}
