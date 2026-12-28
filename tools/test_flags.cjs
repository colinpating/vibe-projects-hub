// Serve the hub at DESK_URL. Set AXE_PATH for axe and SHOTS to capture both layouts.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const path = require("node:path");
const { DESK_URL = "http://127.0.0.1:8000/", AXE_PATH, SHOTS } = process.env;
async function exercise(browser, league, theme, width) {
  const tag = [league, theme, width].join("-");
  const root = DESK_URL + "dynasty/?league=" + league + "&theme=" + theme + "#";
  const p = await browser.newPage({
    viewport: { width, height: 844 },
    isMobile: width === 390,
    hasTouch: width === 390,
  });
  const issues = [];
  p.on("pageerror", (e) => issues.push(e.message));
  p.on("console", (m) => {
    if (m.type() === "error") issues.push(m.text());
  });
  p.setDefaultTimeout(9000);
  const audit = require("../ktc-redux/flags-" + league + ".json");
  const release = require("../ktc-redux/insights-" + league + ".json");
  await p.clock.setFixedTime(new Date(release.built + "T12:00Z"));
  const blocked = audit.flags.filter(
    (f) => f.type !== "plausible_market_disagreement",
  );
  const player =
    blocked.find((f) => !release.ir.includes(f.asset) && f.name === "Fernando Mendoza") || blocked.find(f => !release.ir.includes(f.asset));
  const message = "Check model: " + player.reason;
  const goto = async (view) => {
    await p.goto(root + view);
    await p.waitForFunction(
      (view) =>
        document.querySelector("main").ariaBusy === "false" &&
        page === view.split("/")[0] &&
        location.hash === "#" + view,
      view,
    );
  };
  const check = async (name) => {
    assert.equal(await p.getAttribute("html", "data-theme"), theme);
    assert.equal(
      await p.evaluate(() => document.documentElement.scrollWidth),
      width,
    );
    if (SHOTS)
      await p.screenshot({ path: path.join(SHOTS, tag + "-" + name + ".png") });
    if (AXE_PATH) {
      if (!(await p.evaluate(() => !!window.axe)))
        await p.addScriptTag({ path: AXE_PATH });
      const failures = await p.evaluate(async () =>
        (
          await axe.run(document, {
            runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"],
          })
        ).violations.map((x) => [
          x.id,
          x.nodes[0].target,
          x.nodes[0].failureSummary,
        ]),
      );
      assert.deepEqual(
        failures,
        [],
        tag + " " + name + " " + JSON.stringify(failures),
      );
    }
  };
  await goto("desk");
  assert(
    await p.evaluate(() =>
      [...document.querySelectorAll('.move[data-do^="player:"]')].every(
        (el) =>
          assets[+el.dataset.do.split(":")[1]].reviewed &&
          !assets[+el.dataset.do.split(":")[1]].check,
      ),
    ),
  );
  assert.deepEqual(
    await p.evaluate(() => assets.filter((a) => a.check).map((a) => a.id)),
    blocked.map((f) => f.asset).sort((a, b) => a - b),
  );
  if (await p.locator(".review summary").count())
    await p.click(".review summary");
  await check("roster");
  await goto("players");
  await p.fill("#find", player.name);
  const match = p.locator(".identity").filter({ hasText: player.name });
  await match.waitFor();
  assert((await match.innerText()).includes(message));
  await check("players");
  await match.click();
  await p.waitForSelector("dialog.playerResearch");
  assert((await p.innerText("dialog")).includes(message));
  if (audit.jobs[player.id]?.provisional)
    assert.match(await p.innerText("dialog"), /Provisional QB/);
  await check("sheet");
  await p.keyboard.press("Escape");
  await p.waitForSelector("dialog", { state: "hidden" });
  // Pin the reviewed example for this board only. A later injury or price
  // change can legitimately remove him from next week's eligible list.
  const cleared = audit.market === "2026-12-18" && audit.week === 14
    ? audit.flags.find((f) => f.name === "Justin Jefferson")
    : audit.flags.find((f) => f.type === "plausible_market_disagreement");
  assert(cleared, "Expected at least one reviewed, eligible player");
  assert.equal(cleared.type, "plausible_market_disagreement");
  await p.fill("#find", cleared.name);
  const clearRow = p.locator(".identity").filter({ hasText: cleared.name });
  assert(!(await clearRow.innerText()).includes("Check model:"));
  await clearRow.click();
  await p.waitForSelector("dialog.playerResearch");
  assert((await p.innerText("dialog")).includes(cleared.reason));
  await check("cleared");
  await p.keyboard.press("Escape");
  await goto("trades/finder");
  await p.click("[data-do=target]");
  await p.fill("#target", player.name);
  const pin = p.locator('[data-pin="' + player.asset + '"]');
  assert((await pin.innerText()).includes(message));
  await pin.click();
  await p.waitForSelector("dialog", { state: "hidden" });
  assert((await p.innerText("main")).includes(message));
  assert.match(await p.innerText("main"), /0 of 0 matching swaps/);
  await check("finder");
  await p.click('[data-do^="start:"]');
  await p.waitForSelector(".piece");
  assert((await p.innerText(".pieces:has(.piece)")).includes(message));
  await goto("insights");
  assert(
    await p.evaluate(() =>
      Object.values(data.comparisons)
        .flat()
        .every(
          (r) =>
            !assets[r.asset].check &&
            !(r.comparison?.peers || []).some((i) => assets[i].check),
        ),
    ),
  );
  await p.click(".review summary");
  assert((await p.innerText(".review")).includes(message));
  await check("insights");
  await p.click(".review summary");
  const grade = league === "sf" ? "Low · Unclear who was right" : "High · Market likely mispriced this group";
  if (league === "sf") await p.click(".watch > summary");
  const receiver = p.locator('[data-topic="depth"]');
  await receiver.locator("summary").click();
  assert((await receiver.innerText()).includes(grade));
  const misses = p.locator(".market-insights > details.review").filter({ hasText: "Where the model missed" });
  await misses.locator("summary").click();
  const review = await misses.innerText();
  assert.match(review, /The market came closer on these groups/);
  assert.match(review, /Desk .*too (high|low).*Market .*too (high|low)/);
  assert.match(review, league === "sf" ? /Hurts, Allen and Burrow/ : /Derrick Henry and Davante Adams/);
  if (league === "1qb") assert.match(review, /Both deals came from one league/);
  await misses.evaluate((el) => el.scrollIntoView({block: "center", behavior: "instant"}));
  await check("investigation");
  const grading = p.locator(".market-insights > details.review").filter({ hasText: "How we graded the historical results" });
  await grading.locator(":scope > summary").click();
  const example = grading.locator("details.review").first();
  await example.locator("summary").click();
  assert.match(await example.innerText(), /replayed prizes through 2025/);
  assert.match(await example.innerText(), /Desk .*too (high|low).*Market .*too (high|low)/);
  await check("confidence");
  await p.locator('[data-do="lead:0"]').click();
  assert((await p.innerText("dialog")).includes(grade));
  assert.match(await p.innerText("dialog"), /replayed prizes through 2025/);
  await check("earned");
  await p.keyboard.press("Escape");
  await goto("trades/history");
  await p.locator('[data-do="study:full_call"]').click();
  assert.match(await p.innerText("dialog"), /Who priced the margin better/);
  await check("trade-review");
  await p.keyboard.press("Escape");
  await goto("insights/positions");
  await p.click("#history > summary");
  await p.click("#checks summary");
  await p.locator("#checks details details summary").first().click();
  assert.match(await p.innerText("#checks"), /Market error/);
  await check("positions-review");
  assert.deepEqual(issues, []);
  console.log(tag, "review, manual trade, watchlist and suggestions passed");
  await p.close();
}
(async () => {
  const browser = await chromium.launch({ args: ["--no-sandbox"] });
  try {
    for (const league of ["sf", "1qb"])
      for (const theme of ["dark", "light"])
        for (const width of [390, 1280])
          await exercise(browser, league, theme, width);
    // Same roster timestamp, but an older audit. Never apply a warning to the wrong row.
    const stale = await browser.newPage();
    const sf = require("../ktc-redux/insights-sf.json");
    await stale.route("**/insights-sf.json", (r) =>
      r.fulfill({ json: { ...sf, review: "stale" } }),
    );
    await stale.goto(DESK_URL + "dynasty/?league=sf#desk");
    await stale.getByText("Update unavailable").waitFor({ timeout: 6000 });
    assert.equal(await stale.locator(".move").count(), 0);
    await stale.close();
    console.log("Stale audit prevents recommendations");
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
