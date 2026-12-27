// Run with DESK_URL pointing to a locally served Pages root. Optional
// AXE_PATH and DESK_SHOTS supply axe and a capture dir.
const { chromium } = require('playwright'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path');
const base = process.env.DESK_URL || 'http://127.0.0.1:8000/';
const read = (p) => JSON.parse(fs.readFileSync(path.join(__dirname, '..', p), 'utf8'));
const failures = [],
  shots = process.env.DESK_SHOTS;
const theme = process.env.DESK_THEME || 'dark';
const diff = (n) => Math.abs(n) < .005 ? 'Even' :
  '$' + Math.abs(n).toFixed(Math.abs(n)<1 ? 2 : 0) + (n<0 ? ' worse' : ' better');
const views = [
  'desk',
  'players',
  'trades',
  'trades/finder',
  'trades/history',
  'draft',
  'draft/rookies',
  'draft/values',
  'league',
  'league/window',
  'league/standings',
  'insights/team',
  'insights',
];
async function run() {
  const b = await chromium.launch({ args: ['--no-sandbox'] });
  try {
    for (const width of [390, 1280]) {
      const small = width === 390;
      const p = await b.newPage({ viewport: { width, height: 844 }, isMobile: small, hasTouch: small });
      p.setDefaultTimeout(8000);
      p.on('pageerror', (e) => failures.push(e.stack));
      p.on('console', (m) => {
        if (['error', 'warning'].includes(m.type())) failures.push(m.text());
      });
      p.on('popup', () => failures.push('unexpected new tab'));
      p.on('request', r => {
          if (r.resourceType() === 'font') failures.push('Unexpected font request ' + r.url());
        });
      const goto = async (view) => {
        await p.evaluate((v) => {
          location.hash = v;
        }, view);
        await p.waitForFunction(
          (v) =>
            location.hash === '#' + v &&
            page === v.split('/')[0] &&
            sub === (v.split('/')[1] || '') &&
            document.querySelector('main').ariaBusy === 'false',
          view,
        );
        assert(!/NaN|undefined|Update unavailable/.test(await p.innerText('main')), view);
        await p.evaluate(() => document.fonts.ready);
        assert(
          await p.evaluate(
            () => document.documentElement.scrollWidth === innerWidth &&
              (page === 'players' ? document.querySelectorAll('#results tbody tr').length <= 50 :
                document.body.scrollHeight < 3 * 844),
          ),
          view + ' ' + await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth, document.body.scrollHeight]),
        );
      };
      const tap = (q) => p.locator(q).first().click();
      async function audit(id) {
        if (!process.env.AXE_PATH) return;
        const v = await p.evaluate(async () =>
          (
            await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] })
          ).violations.map((x) => [x.id, x.nodes[0].target, x.nodes[0].failureSummary]),
        );
        if (v.length) failures.push([id, v]);
      }
      async function capture(id) {
        if (!shots) return;
        const h = await p.evaluate(() => Math.max(844, document.body.scrollHeight));
        if (h > 844) await p.setViewportSize({ width, height: h });
        await p.screenshot({ path: path.join(shots, id.replace('/', '-') + '-' + width + '.png') });
        if (h > 844) await p.setViewportSize({ width, height: 844 });
      }
      for (const key of ['sf', '1qb']) {
        const season = read('maxpf/data/desk-' + key + '.json'),
          prices = read('ktc-redux/values-' + key + '.json'),
          rookies = read('nfl-prospect-model/board-' + key + '.json').rankings;
        const loads = [];
        p.on('request', (r) => loads.push(r.url()));
        await p.clock.setFixedTime(new Date(read('ktc-redux/insights-' + key + '.json').built + 'T12:00Z'));
        await p.goto(base + 'dynasty/?league=' + key + '&theme=' + theme + '#desk');
        await p.waitForSelector('.home');
        if (process.env.AXE_PATH) await p.addScriptTag({ path: process.env.AXE_PATH });
        assert(
          !loads.some((x) => x.endsWith('latest.json') || x.includes('/board-') || x.includes('/trades-')),
        );
        assert.equal(await p.locator('nav a:visible').count(), small ? 5 : 6);
        assert.equal(await p.locator('[data-office] [data-tab]:visible').count(), 6);
        assert.equal(await p.locator('.strip button').count(), season.picks.length);
        assert((await p.innerText('.record')).includes((season.next.playoffs * 100).toFixed(1) + '%'));
        const team = key === 'sf' ? 'sf' : '1qb';
        const deskRanks = await p.locator('#window svg text.strong').evaluateAll(nodes =>
          nodes.map(n => +n.textContent));
        assert.equal(deskRanks.length, 5);
        for (const view of views) {
          await goto(view);
          await capture(key + '-' + view);
          await audit(team + ' ' + view + ' ' + width);
          if (view === 'league') {
            const names = await p.locator('.teamname').allTextContents();
            assert.deepEqual(names.sort(), [...prices.teams].sort());
          }
          if (view === 'league/window') {
            // Compare every displayed season to the original Redux lineup calculator.
            const rows = await p.locator('.windowtable tbody tr').evaluateAll(nodes =>
              nodes.map(tr => [tr.querySelector('button').dataset.do, ...[...tr.cells].slice(1).map(c => +c.textContent)]));
            const scores = await p.evaluate(({teams, assets, lineup, future}) =>
              teams.map((_, o) => [0,1,2,3,4].map(i =>
                teamValue({lineup, future, years:yrs}, assets.filter(p => p.o === o), i, null, o))), prices);
            assert.equal(rows.length, scores.length);
            for (const [id, ...ranks] of rows) {
              const o = Number(id.split(':')[1]);
              assert.deepEqual(ranks, scores[o].map((v, i) => 1 + scores.filter(s => s[i] > v + 1e-9).length));
              if (o === prices.me) assert.deepEqual(ranks, deskRanks);
            }
          }
          if (view === 'desk') {
            // The lightweight Desk and the full trade plan must agree even
            // though the Desk does not fetch the trade report.
            const { plan } = read('ktc-redux/trades-' + key + '.json');
            assert.equal(plan.method, 'starters-v1');
            const label = pos => pos === 'QB' && key === 'sf' ? 'QB/SF' : pos;
            const signed = n => (n > 0 ? '+' : n < 0 ? '−' : '') + '$' + Math.abs(n).toFixed(Math.abs(n) < 1 ? 2 : 0);
            const lead = plan.needs.find(n => n.gap > 0);
            const need = p.locator('.move[data-do="needs"]');
            assert((await need.innerText()).includes(lead ? label(lead.pos) : 'No shortfall'));
            assert.deepEqual(await p.evaluate(() => starterProfile()), plan.needs);
            assert.deepEqual(await p.evaluate(() => {
              const lead = rows => starterLead({ comparable: true, roles: {5: rows} })?.[0] ?? null;
              return [lead([['RB', 0], ['TE', -1]]), lead([['FLEX', 1], ['QB', .5]])];
            }), [null, 'FLEX']);
            const moves = await p.evaluate(() => {
              const eligible = ranked.filter(a => a.reviewed && !a.check && !a.flag && !a.provisional &&
                (!a.s || a.s === 'Questionable') && a.value >= 37);
              const buys = eligible.filter(a => a.o !== me && a.edge > 0 && rosterImpact(a) >= 1);
              const relief = a => fitForTrade([], [a]).relief;
              const best = Math.max(...buys.map(relief));
              const buy = buys.filter(a => relief(a) === best).sort((a,b) => b.edge - a.edge)[0];
              const sell = eligible.filter(a => a.o === me && a.edge < 0 && fitForTrade([a], []).relief >= 0)
                .sort((a,b) => a.edge - b.edge)[0];
              return {
                shown: [...document.querySelectorAll('.move[data-do^="player:"]')].map(el => el.dataset.do),
                expected: [buy, sell].filter(Boolean).map(a => 'player:' + a.id),
              };
            });
            assert.deepEqual(moves.shown, moves.expected);
            await tap('.move[data-do="needs"]');
            await p.waitForSelector('dialog #positions');
            const rows = cls => p.locator('dialog .' + cls + ' tbody tr').evaluateAll(nodes =>
              nodes.map(tr => [...tr.cells].map(c => c.textContent)));
            assert.deepEqual(await rows('starter-gaps'), plan.needs.map(n => [label(n.pos), ...[1,3,5].map(h =>
              signed(Math.round(-3700 * Object.fromEntries(prices.roles[h])[n.pos]) / 100))]));
            assert.deepEqual(await rows('starter-slots'), plan.needs.flatMap(n => n.slots.map(s =>
              [s.role === 'SF1' ? 'Superflex' : s.role, '#' + s.rank, signed(-s.gap)])));
            const browse = lead && lead.pos !== 'FLEX' ? lead.pos : 'All';
            assert.equal(await p.getAttribute('dialog [data-do^="browse:"]', 'data-do'), 'browse:' + browse);
            assert(await p.locator('dialog').evaluate(d => d.scrollWidth <= d.clientWidth + 1));
            await p.keyboard.press('Escape');
            await tap('.strip button');
            assert(
              (await p.innerText('dialog')).includes(
                prices.assets.find((a) => a.frm === season.picks[0].origin && a.season === 2027 && a.rd === 1)
                  .x,
              ),
            );
            await p.keyboard.press('Escape');
          }
          if (view === 'players') {
            await p.fill('#find', 'Jeanty');
            await tap('.identity');
            const a = prices.assets.find((x) => x.n === 'Ashton Jeanty');
            assert((await p.innerText('dialog')).includes('$' + Math.round(a.t.reduce((a, b) => a + b) * 37)));
            const note = await p.innerText('dialog');
            assert.doesNotMatch(note, /Early-drafted RBs/);
            // The weekly order can move Jeanty out of the RB2 slot.
            const total = (r) => r.t.reduce((a, b) => a + b, 0) + (r.extra || 0);
            const above = prices.assets.filter((r) => r.p === 'RB' && r.t && total(r) > total(a));
            assert.equal(/Already priced as our RB2/.test(note), above.length === 1);
            if (small && shots) await p.screenshot({ path: path.join(shots, key + '-jeanty-390.png') });
            await tap('#career .graph');
            assert(await p.isVisible('dialog .tip'));
            // Inspect the complete target, not the strip clipped by chart scrolling.
            await p.locator('dialog .primary').evaluate(el => el.scrollIntoView({block:'center',behavior:'instant'}));
            await audit('Jeanty');
            await p.keyboard.press('Escape');
            await tap('[data-do=reset]');
            await p.selectOption('#o', String(prices.me));
            assert((await p.locator('.identity').allInnerTexts()).every((t) => t.includes('Yours')));
            await tap('[data-do=reset]');
            assert.equal(await p.locator('#results .identity').count(), 50);
            await p.selectOption('#jump', '1');
            assert.equal(await p.locator('#results .identity').count(), 50);
            assert.equal(await p.inputValue('#jump-end'), '1');
          }
          if (view === 'trades') {
            await tap('[data-do=example]');
            if (key === 'sf') {
              const {mine,theirs,net} = await p.evaluate(()=>{
                const {mine,theirs,r,g}=compare();
                return {mine,theirs,net:Math.round(r-g)};
              });
              const text=await p.innerText('.calc');
              assert(text.includes('$' + Math.abs(net).toLocaleString('en-US') + ' more in lifetime value') && text.includes('−$'+Math.round(-37*mine)) && text.includes('+$'+Math.round(37*theirs)));
            }
            assert.match(await p.innerText('.partner'), /Example trade/);
            assert(await p.locator('#partner').evaluate(e => e.offsetWidth > 260));
            await tap('[data-do^=remove]');
            assert.doesNotMatch(await p.innerText('.partner'), /Example trade/);
            await tap('[data-do^=add]');
            await audit('open Add picker');
            const duplicates = prices.assets.filter(a => a.o === prices.me && a.season === 2028 && a.x === '3.08');
            if (duplicates.length > 1) {
              await p.fill('#picksearch', '2028 3.08');
              assert.equal(await p.locator('.option').count(), duplicates.length);
              for (const x of duplicates) {
                await p.fill('#picksearch', prices.teams[x.frm]);
                const matches = await p.locator('.option').allInnerTexts();
                assert(matches.some(t => t.includes('2028 3.08*') && t.includes(prices.teams[x.frm])));
              }
              await p.fill('#picksearch', '2028 3.08');
            }
            await tap('.option');
            if (duplicates.length > 1) assert((await p.innerText('.calc')).includes('2028 3.08*'));
            await tap('[data-do=clear]');
            assert.equal(await p.locator('#prices').count(), 0);
            await tap('[data-do=example]');
          }
          if (view === 'trades/finder') {
            await p.uncheck('#both');
            const mismatch = await p.evaluate(() => {
              const bad = data.finder.filter((r) => {
                loadDeal([r.send, r.receive]);
                const c = compare();
                return (
                  Math.abs(c.mine - r.mine) > 0.00501 ||
                  Math.abs(c.theirs - r.other) > 0.00501 ||
                  c.ktc.t1 < r.floor ||
                  Math.abs(c.ownSeasons[0] - r.first[0]) > 0.00501 ||
                  Math.abs(c.otherSeasons[0] - r.first[1]) > 0.00501 ||
                  c.ktc.t1 !== r.get ||
                  c.ktc.t2 !== r.give ||
                  Math.round(c.ktc.t2 * (1 - data.haircut)) !== r.floor
                );
              });
              example();
              return bad.length;
            });
            assert.equal(mismatch, 0);
          }
          if (view === 'trades/history') {
            const { types, examples } = read('dynasty/trades-' + key + '.json');
            const money = v => (v < 0 ? '−' : v > 0 ? '+' : '') + '$' + Math.abs(v).toFixed(1);
            for (const [k, v] of Object.entries(types))
              if (v.n) {
                const selector = '[data-do="study:' + k + '"]';
                const actual = await p.locator(selector).locator('xpath=ancestor::tr').locator('td').allTextContents();
                assert.deepEqual(actual, [v.margin, v.cash, v.market].map(money));
                await tap(selector);
                const text = await p.innerText('dialog');
                assert(
                  text.includes(Math.abs(v.margin).toFixed(1)) &&
                    text.includes(v.grade) && text.includes(v.audit.verdict) &&
                    text.includes(Math.abs(v.sides.real.sideB).toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })),
                );
                if (k === 'picks') await audit('pick evidence');
                await p.keyboard.press('Escape');
              }
            for (const [i, sample] of examples.entries()) {
              await tap('[data-do="sample:' + i + '"]');
              const {teamA:a,teamB:b} = sample;
              const text = await p.innerText('dialog');
              assert.match(text,/Lifetime margin/);
              assert(text.includes(money((a.real + a.left) - (b.real + b.left))));
              await p.keyboard.press('Escape');
            }
          }
          if (view === 'draft') {
            const rights = season.picks;
            assert.equal(await p.locator('#projected option').count(), rights.length);
            for (const i of [0, rights.length - 1]) {
              await p.selectOption('#projected', { index: i });
              const slot = (rights[i].round - 1) * 12 + Math.round(rights[i].exp);
              const best = rookies.filter((r) => r.cons >= slot).sort((a, b) => b.value - a.value)[0];
              assert((await p.innerText('.preview')).includes(best.n));
              const unranked = rookies.filter(r => r.cons == null).sort((a,b)=>b.value-a.value)[0];
              const third = rookies.filter(r => r.cons >= slot).sort((a,b)=>b.value-a.value)[2];
              if (unranked?.value > (third?.value || 0)) assert((await p.innerText('main')).includes(unranked.n));
            }
          }
          if (view === 'draft/rookies') {
            await tap('[data-do="rook:RB"]');
            const top = rookies.filter((x) => x.p === 'RB').sort((a, b) => b.value - a.value)[0];
            assert((await p.innerText('.rank')).includes(top.n));
            await tap('.identity');
            assert((await p.innerText('dialog')).includes('$' + Math.round(top.value)));
            await p.keyboard.press('Escape');
          }
          if (view === 'league') {
            assert.equal(await p.locator('.teamname').count(), 12);
            await tap('.own .teamname');
            assert((await p.innerText('dialog')).includes((season.next.title * 100).toFixed(1) + '%'));
            await p.keyboard.press('Escape');
          }
          if (view === 'insights/team') {
            const { leads } = read('dynasty/research-' + key + '.json');
            const { plan } = read('ktc-redux/trades-' + key + '.json');
            assert.deepEqual(plan.ranks, deskRanks);
            assert.deepEqual(await p.locator('.plan-ranks b').allTextContents(),
              deskRanks.map(n => '#' + n));

            assert.equal(await p.locator('[data-do^="fit:"]').count(), leads.length);
            if (small) assert(await p.evaluate(() => document.body.scrollHeight < 2 * innerHeight));
            for (const [group, matches] of Object.entries(prices.comparisons)) {
              await tap('[data-do="fit:' + group + '"]');
              const dialog = p.locator('dialog');
              assert.equal(await dialog.locator('tbody tr').count(), matches.length);
              for (const match of matches) {
                const asset = prices.assets[match.asset];
                const text = await dialog.locator('tbody tr').filter({
                  has: p.locator('[data-do="player:' + match.asset + '"]'),
                }).innerText();
                assert(text.includes(asset.p === 'PICK' ? asset.x : asset.n));
                if (match.comparison && match.comparison.gap) assert(text.includes(diff(match.comparison.gap)));
              }
              assert(await dialog.evaluate(d => d.scrollWidth <= d.clientWidth + 1));
              await audit(team + ' roster ' + group);
              await p.keyboard.press('Escape');
            }
            // Two-for-two packages have separate ownership, resale and fit checks in test_starter_fit.
            const offers = p.locator('.swap-card [data-do^="offer:"]');
            assert.equal(await offers.count(), plan.offers.length);
            for (const offer of await offers.all()) {
              const [,a,b] = (await offer.getAttribute('data-do')).split(':');
              assert(await p.evaluate(([a,b]) => [a,b].every(i => !assets[i].check && !assets[i].s && !assets[i].flag && !assets[i].provisional) &&
                data.finder.some(r => r.send===assets[a].n && r.receive===assets[b].n && r.get>=r.floor), [a,b]));
            }
            await tap('.risk-list summary');
            if (plan.offers.length) await tap('.swap-card summary');
            await p.evaluate(() => scrollTo({top:0,behavior:'instant'}));
            await audit('Weekly team plan');
          }
          if (view === 'insights') {
            await tap('.quotes summary');
            assert.equal(await p.locator('.quotes tbody tr').count(),7);
            await tap('.quotes summary');
            const { leads, audit: checks } = read('dynasty/research-' + key + '.json');
            const mature = read('dynasty/mature-' + key + '.json');
            assert.equal(await p.locator('.signal').count(), leads.length);

            assert.equal(await p.locator('[data-do^="offer:"]:not(.us-ktc *)').count(), 0);
            await tap('.watch > summary');
            assert.equal(await p.locator('#price-gaps svg rect').count(), 5);
            for (const [i, lead] of leads.entries()) {
              const card = p.locator('[data-topic="' + lead.id + '"]');
              const summary = await card.innerText();
              assert.equal(await card.locator('small').first().innerText(), checks[lead.id].grade + ' confidence in group');
              const h = mature.groups[lead.id];
              assert.doesNotMatch(summary, /[−+]\$|\b(close|residual|lifetime|forecast|earned)\b/i);
              await card.locator('.breakdown summary').click();
              assert.deepEqual(await card.locator('.amounts tbody tr > *').allTextContents(),
                [h.cost, h.paid, h.price_model, h.gross].map(x => '$' + x));
              assert((await card.innerText()).includes(diff(h.halfedge)));
              if (lead.id === 'depth') {
                assert.equal(await card.locator('.wr-tiers tbody tr').count(),4);
                for (const [i,k] of ['WR1','WR13','WR25','WR49'].entries()) {
                  const wr = mature.wr[k];
                  const tier = await card.locator('.wr-tiers tbody tr').nth(i).innerText();
                  assert(tier.includes(diff(wr.halfedge)));
                  const stress = await card.locator('.stress tbody tr').nth(i).innerText();
                  for (const n of [wr.trimOne,wr.trim,wr.epL,wr.epH]) assert(stress.includes(diff(n)),stress);
                }
                await p.evaluate(() => scrollTo({top:0,behavior:'instant'}));
                await audit('Receiver breakdown');
              }
              assert.match(await card.innerText(), /Contending/);
              assert.match(await card.innerText(), /Rebuilding/);
              await p.evaluate(() => scrollTo({top:0,behavior:'instant'}));
              if (small) await audit('Market advice ' + lead.id);
              assert.match(await p.innerText('main'), /Recheck Jan 31, 2027/);
              await card.locator('[data-do="lead:' + i + '"]').click();
              const detail = await p.innerText('dialog');
              assert.match(detail, /Who priced it better/);
              assert(detail.includes(diff(h.marketedge)) && detail.includes('Desk estimates future prizes'));
              assert.match(detail, /Desk .*too (high|low).*Market .*too (high|low)/);
              assert.match(detail, /95% range by player/);
              assert(detail.includes(diff(lead.marketNet)));
              assert.match(detail, /Return per \$100 paid/);
              assert(detail.includes(lead.grade) && detail.includes('Desk minus KTC per team'));
              assert.doesNotMatch(detail, /Dec 18 position prices|Today’s position gap/);
              for (const c of lead.context.filter(x => !/^(Dec 18|Today)/.test(x))) assert(detail.includes(c));
              if (['depth','swap'].includes(lead.id)) assert(detail.includes('August 2026 DynastyProcess prices'));
              assert(await p.locator('dialog').evaluate((d) => d.scrollWidth <= d.clientWidth + 1));
              if (small) await audit(key + ' evidence ' + lead.id);
              await p.keyboard.press('Escape');
              await card.locator('.breakdown summary').click();
            }
          }
        }
        await tap('#theme');
        for (const q of views) {
          await goto(q);
          if (small) await audit('light ' + q);
        }
        await p.selectOption('#league', key === 'sf' ? '1qb' : 'sf');
        await p.reload();
        await p.waitForSelector('.watch');
        assert.equal(await p.inputValue('#league'), key === 'sf' ? '1qb' : 'sf');
        assert.equal(await p.getAttribute('html', 'data-theme'), theme === 'dark' ? 'light' : 'dark');
        console.log(key, width, 'all sections and prices checked');
      }
      await p.route('**/desk-sf.json', async (r) =>
        r.fulfill({ json: { ...read('maxpf/data/desk-sf.json'), failed: true } }),
      );
      await p.goto(base + 'dynasty/?league=sf#desk');
      await p.waitForSelector('.record');
      assert.match(await p.innerText('main'), /MaxPF unavailable/);
      assert.equal(await p.locator('.strip button').count(), 0);
      assert.equal(await p.locator('.move').count(), 0);
      await p.route('**/desk-sf.json', async (r) =>
        r.fulfill({ json: { ...read('maxpf/data/desk-sf.json'), run: '2026-12-22T12:00:00Z' } }),
      );
      await p.goto(base + 'dynasty/?league=sf&theme=dark#draft');
      await p.waitForSelector('table');
      assert.match(await p.innerText('main'), /Average slot/);
      assert.equal(await p.locator('.move').count(), 0);
      await goto('trades/finder');
      assert.match(await p.innerText('main'), /Check both rosters/);
      await p.close();
    }
    assert.deepEqual(failures, []);
  } finally {
    console.log('Issues', failures.length, JSON.stringify(failures.slice(0, 5)));
    await b.close();
  }
}
run().catch((e) => {
  console.error(e.message.slice(0, 350), e.stack.split('\n').slice(-3));
  process.exitCode = 1;
});
