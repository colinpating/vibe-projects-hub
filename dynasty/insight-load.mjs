// Load the requested study only when opening Insights.
export async function insightsData(k, view, tab, market) {
  if (view === 'positions') {
    const [history, ui, values, dates, record] = await Promise.all([
      tab('dynasty', 'positional'),
      import('./positions.mjs'),
      market('values').catch(() => null),
      market('insights').catch(() => null),
      versus(k),
    ]);
    if (history.format !== k || !history.settlement || !history.audit) throw Error('Position study format mismatch');
    const current = values?.league === k && dates?.league === k && values.run && values.run === dates.run &&
      values.review && values.review === dates.review &&
      Array.isArray(values.assets) && dates.built && dates.market;
    return { priceStudy: history, ui, curves: current ? { assets: values.assets, dates, record } : null };
  }
  if (view === 'signals') {
    const [roster, ui] = await Promise.all([
      load(k, 'desk', 'examples').catch(() => ({ league: k })), import('./trade-signals.mjs'),
    ]);
    return { ...roster, ui, teamPage: true };
  }
  if (view === 'team') {
    const [roster, ui, record] = await Promise.all([
      load(k, 'desk', 'examples').catch(() => ({league:k})), import('./team-insights.mjs'), versus(k),
    ]);
    return { ...roster, ui, record, teamPage: true };
  }
  {
    const [report, mature, ui, roster, record] = await Promise.all([
      tab('dynasty', 'research'), tab('dynasty', 'mature'), import('./insights.mjs'),
      load(k, 'desk', 'market').catch(() => ({})), versus(k),
    ]);
    const research = { ...report, mature };
    if (mature.league !== k || mature.asof !== report.asof || research.league !== k || research.residual !== 'model' || !research.audit || research.mature?.settlement !== 'half-model-half-market') throw Error('Research format mismatch');
    return { ...roster, research, ui, record };
  }
}
