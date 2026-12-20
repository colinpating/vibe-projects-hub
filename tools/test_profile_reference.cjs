// Run from the hub root. Instrument the standalone page in a test response only.
// Compare all modes, cells, order and scores against the original JavaScript.
const { chromium } = require('playwright'),
  fs = require('fs'),
  assert = require('node:assert/strict');
(async () => {
  const b = await chromium.launch({ args: ['--no-sandbox'] });
  try {
    const p = await b.newPage();
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    await p.route('**/nfl-prospect-model/', async (route) => {
      const html = fs.readFileSync('nfl-prospect-model/index.html', 'utf8');
      const sig = 'return { me, ts, list: list.slice(0, 6) };\n    };';
      assert(html.includes(sig));
      await route.fulfill({
        contentType: 'text/html',
        body: html.replace(
          sig,
          sig +
            `
 window['get_'+k]=(person,mode)=>{
 st.sel=person;st.comp=mode;return comps().list.map(o=>[o.r.player,o.score,o.cells.map(x=>x?.s.season??null)])};`,
        ),
      });
    });
    await p.goto(process.env.DESK_URL + 'nfl-prospect-model/');
    const ref = await p.evaluate(() => {
      const out = {};
      for (const pos of ['wr', 'rb', 'qb', 'te']) {
        const prefix = pos === 'wr' ? '' : pos + '_';
        const rows = FILES[pos + '_players'];
        const near = {},
          any = {};
        if (window['get_' + pos]) {
          for (const x of rows) {
            near[x.player] = window['get_' + pos](x, 'near');
            any[x.player] = window['get_' + pos](x, 'any');
          }
        } else {
          for (const x of dash.data(prefix + 'comps').data)
            if (!x.is_self)
              ((x.mode === 'near' ? near : any)[x.target] ??= []).push([
                x.comp,
                x.score,
                [x.y1, x.y2, x.y3, x.y4],
              ]);
        }
        out[pos] = { near, any, bands: dash.data(prefix + 'hist_band').data };
      }
      return out;
    });
    const read = (n) => JSON.parse(fs.readFileSync('nfl-prospect-model/profiles/' + n + '.json'));
    const ix = read('index').index,
      samples = {};
    for (const pos of Object.keys(ref)) {
      const fmt = pos.toUpperCase(),
        a = read(pos),
        metrics = pos === 'qb' ? ['pass', 'rush'] : ['gpadj', 'adj', 'raw'];
      let diff = 0,
        miss = 0,
        total = 0;
      const expected = ref[pos].bands;
      const actual = Object.entries(a.bands).flatMap(([g, rows]) =>
        rows.map(([age, n, ...values]) => {
          const r = { band: g === 'sf' ? 'hit_superflex' : g === '1qb' ? 'hit_1qb' : g, age };
          for (const m of metrics) {
            for (const q of [25, 50, 75, 90]) r['p' + q + '_' + m] = values.shift();
            r['n_' + m] = n;
          }
          return r;
        }),
      );
      for (let i = 0; i < expected.length; i++)
        for (const k in expected[i])
          if (expected[i][k] !== actual[i]?.[k]) {
            if (!diff++) console.log('band diff', pos, i, k, expected[i][k], actual[i]?.[k]);
          }
      const rows = {};
      for (const year of new Set(
        Object.values(ix)
          .filter((r) => r[1] === fmt)
          .map((r) => r[2]),
      ))
        Object.assign(rows, read(pos + '-' + year).rows);
      for (const [id, r] of Object.entries(rows)) {
        const [n] = ix[id];
        for (const mode of ['near', 'any']) {
          const old = ref[pos][mode][n] || [];
          const fresh = (r.comps?.[mode] || []).map(([pid, score, idx]) => [
            ix[pid][0],
            score,
            idx.map((i) => (i == null ? null : rows[pid].college[i].season)),
          ]);
          if (['rb', 'wr'].includes(pos)) {
            for (const [j, v] of fresh.entries()) {
              v[2] = r.comps[mode][j][2].map((i) =>
                i == null
                  ? null
                  : Math.round(a.series[r.comps[mode][j][0]][i][1] * (pos === 'rb' ? 10 : 100)) /
                    (pos === 'rb' ? 10 : 100),
              );
              while (v[2].length < 4) v[2].push(null);
            }
          }
          total += fresh.length;
          if (JSON.stringify(old) !== JSON.stringify(fresh)) {
            if (miss++ < 2) console.log('comp diff', n, mode, JSON.stringify(old), JSON.stringify(fresh));
          }
          if (['Josh Allen', 'Ashton Jeanty', 'Jeremiah Smith', 'Brock Bowers'].includes(n)) {
            samples[n] ??= { bands: expected, series: a.series[id] };
            samples[n][mode] = old;
          }
        }
      }
      assert.equal(expected.length, actual.length);
      assert.equal(diff, 0);
      assert.equal(miss, 0);
      console.log(
        pos,
        'quantiles',
        expected.length,
        'values mismatched',
        diff,
        'matched paths',
        total,
        'lists mismatched',
        miss,
      );
    }
    assert.deepEqual(errors, []);
    if (process.env.PROFILE_SHOTS)
      fs.writeFileSync(process.env.PROFILE_SHOTS + '/series.json', JSON.stringify(samples, null, 1));
  } finally {
    await b.close();
  }
})();
