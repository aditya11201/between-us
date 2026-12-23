const { chromium, webkit } = require("playwright");
const assert = require("node:assert/strict");

async function verify(page) {
  const url = new URL(process.argv[2]);
  assert.equal(url.hostname, "127.0.0.1");
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("response", (r) => {
    if (r.status() >= 400) errors.push(r.status());
  });
  await page.goto(url.href, { waitUntil: "domcontentloaded" });
  await require("./enter-desktop.cjs")(page);
  const launch = (name) => page.locator('[data-dock-app="' + name + '"]').click();
  const trigger = page.locator('.menuBar [aria-label="Window"]');
  const item = (name) => page.getByRole("menuitem", { name, exact: true });
  const command = async (name) => {
    await trigger.click();
    await item(name).click();
  };
  const active = page.locator(".app-window--active");
  const box = () => active.boundingBox();
  const settle = () =>
    active.evaluate(async (el) => {
      await new Promise(requestAnimationFrame);
      await Promise.all(el.getAnimations().map((a) => a.finished));
    });
  await launch("terminal");
  await page.locator(".terminal-window-header").waitFor();
  await page
    .locator(".terminal-history-area")
    .evaluate((el) => el.scrollIntoView({ block: "start", behavior: "instant" }));
  assert.equal(await page.locator(".desktop").evaluate((el) => el.scrollTop), 0);
  assert.equal((await box()).y, 214);
  console.log("PASS internal scrolling leaves the desktop fixed");

  await launch("finder");
  const bar = page.locator(".finder-toolbar");
  await bar.waitFor();
  const start = await box();
  await trigger.click();
  assert.ok(await item("Return to Previous Size").isDisabled());
  await page.keyboard.press("End");
  await page.keyboard.press("Home");
  assert.equal(await page.locator("[role=menuitem]:focus").innerText(), "Minimize");
  await page.keyboard.press("Escape");
  assert.equal(await trigger.getAttribute("aria-expanded"), "false");
  await page.locator(".finder-traffic-light--maximize").click({ button: "right" });
  await item("Top Left").click();
  const left = await box();
  assert.equal(left.x, 0);
  assert.equal(left.y, 28);
  assert.equal(left.width, 720);
  assert.ok(left.height < start.height);
  await command("Bottom Right");
  const right = await box();
  assert.equal(right.x, 720);
  assert.ok(right.y >= left.y + left.height);
  assert.equal(right.height, left.height);
  await command("Return to Previous Size");
  assert.deepEqual(await box(), start);
  console.log("PASS shared menu, tiles and exact restore under Reduce Motion");

  const edge = await page.locator(".edge-e").last().boundingBox();
  const x = edge.x + edge.width / 2,
    y = edge.y + 40;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 57, y, { steps: 4 });
  await page.waitForSelector(".app-window--resizing");
  assert.ok((await box()).width > start.width);
  await page.keyboard.press("Escape");
  await page.mouse.up();
  assert.deepEqual(await box(), start);
  console.log("PASS Escape cancels resize before release");

  await page.emulateMedia({ reducedMotion: "no-preference" });
  await settle();
  await command("Tile Right");
  await settle();
  await command("Return to Previous Size");
  await settle();
  assert.deepEqual(await box(), start);
  await launch("calculator");
  await page.locator(".calculator__value").waitFor();
  await settle();
  const fixed = await box();
  await trigger.click();
  assert.ok(await item("Zoom").isDisabled());
  await item("Center").click();
  await settle();
  const centered = await box();
  assert.equal(centered.x, (1440 - fixed.width) / 2);
  assert.equal(centered.width, fixed.width);
  assert.equal(centered.height, fixed.height);
  assert.deepEqual(errors, []);
  console.log("PASS animated restore and fixed-size Center");
}

(async () => {
  const engine = process.argv[3] === "webkit" ? webkit : chromium;
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
    page.setDefaultTimeout(60000);
    await verify(page);
  } finally {
    await browser.close();
  }
})();
