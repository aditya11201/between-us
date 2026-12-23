// Run with Playwright on NODE_PATH and a local production preview.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");

async function verify(page) {
  const url = new URL(process.argv[2] || "http://127.0.0.1:4173/between-us/");
  assert.ok(["localhost", "127.0.0.1"].includes(url.hostname));
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", e => {
    if (["warning", "error"].includes(e.type())) errors.push(e.text().slice(0, 120));
  });
  page.on("response", r => { if (r.status() >= 400) errors.push(r.status()); });
  const find = selector => page.locator(selector);
  const button = name => page.getByRole("button", { name, exact: true });
  const key = k => page.keyboard.press(k);
  const launch = name => button("Launch " + name + " app").click();
  const screenshot = async (name, selector) => {
    if (process.env.P2_SHOTS) await find(selector).screenshot({ path: process.env.P2_SHOTS + "/" + name + ".png" });
  };
  const boot = async () => {
    await require("./enter-desktop.cjs")(page);
    await find(".desktop-folder").first().waitFor();
  };
  await require("./drive-fixture.cjs")(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(url.href, {waitUntil:"domcontentloaded"});
  await boot();
  assert.equal(await button("Launch Settings app").count(), 1);
  assert.equal(await find('.dock--secondary [aria-label="Launch Settings app"]').count(), 1);
  assert.equal(await find(".dock--secondary .dock__item").count(), 1);
  const first = find('[data-folder="between-us"]');
  const second = find('[data-folder="projects"]');
  const count = () => find(".desktop-folder[aria-pressed=true]").count();
  await first.click();
  assert.equal(await count(), 1);
  await second.click({modifiers:["Meta"]});
  assert.equal(await count(), 2);
  await first.click();
  await second.click({modifiers:["Shift"]});
  assert.equal(await count(), 2);
  await key("Escape");
  assert.equal(await count(), 0);
  const drag = async (x,y,dx,dy) => {
    await page.mouse.move(x,y);
    await page.mouse.down();
    await page.mouse.move(x+dx,y+dy,{steps:8});
    await page.mouse.up();
  };
  await drag(1240,38,186,200);
  assert.equal(await count(), 2);
  await first.dblclick();
  await find(".finder-toolbar-title").filter({hasText:"between-us"}).waitFor();
  assert.equal(await find(".finder-list-item").count(), 4);
  const finder = find('[data-window-id="finder"]');
  const windowBox = await finder.boundingBox();
  const initial = await first.boundingBox();
  await drag(initial.x+40,initial.y+38,-210,194);
  const moved = await first.boundingBox();
  assert.equal(moved.x, initial.x-210);
  assert.equal(moved.y, initial.y+194);
  assert.deepEqual(await finder.boundingBox(), windowBox);
  assert.equal(await find(".app-window--active").count(), 0);
  await second.dblclick();
  await find(".finder-toolbar-title").filter({hasText:"Projects"}).waitFor();
  assert.equal(await finder.count(), 1);
  await page.setViewportSize({width:1100,height:720});
  await page.waitForFunction(() => document.querySelector("[data-folder]").getBoundingClientRect().right < innerWidth);
  await page.setViewportSize({width:1440,height:900});
  await page.reload({waitUntil:"domcontentloaded"});
  await boot();
  await page.waitForFunction(x => document.querySelector("[data-folder]").getBoundingClientRect().x === x, moved.x);
  assert.deepEqual(await first.boundingBox(), moved);
  console.log("PASS stable boot, selection, lasso, folder launch, independent drag, resize and reload");

  const search = button("Spotlight Search");
  const query = page.getByRole("combobox", {name:"Search Between Us"});
  await search.click();
  await query.fill("unknown fixture");
  assert.equal(await find(".spotlight [role=option]").count(),0);
  await query.fill("photo");
  await screenshot("search", ".spotlight");
  await key("Escape");
  await find(".spotlight").waitFor({state:"detached"});
  await search.click();
  await query.fill("README");
  await key("ArrowDown");
  await key("Enter");
  await find('.finder-list-item.selected[data-filename="README.md"]').waitFor();
  await search.click();
  await query.fill("photos");
  await key("Enter");
  await find(".photos-app").waitFor();
  await launch("Terminal");
  const input = find(".app-window--active .terminal-interactive-input");
  await input.fill("open photos");
  await key("Enter");
  await find('.app-window--active[data-window-id="photos"]').waitFor();
  await launch("Photos");
  assert.equal(await find(".photos-app").count(),1);
  await launch("Terminal");
  await input.fill("open system settings");
  await key("Enter");
  await find(".settings-sidebar").waitFor();
  assert.match(await find(".terminal-window-title").innerText(), /Simulated/);
  console.log("PASS Spotlight local files, keyboard, Escape, Terminal and Dock share running apps");

  await button("Clock and Calendar").click();
  await screenshot("clock", ".clock-panel");
  assert.equal(await find(".calendar-widget-day.today").count(),1);
  await key("Escape");
  assert.equal(await find(".clock-panel").count(),0);
  await button("Clock and Calendar").click();
  await button("Open Calendar").click();
  await find(".calendar").waitFor();
  assert.deepEqual(errors, []);
  console.log("PASS clock, Calendar launch and clean console/network");
}
(async () => {
  const browser = await chromium.launch({args:["--mute-audio"]});
  try {
    const page = await browser.newPage({viewport:{width:1440,height:900},colorScheme:"dark"});
    page.setDefaultTimeout(20000);
    await verify(page);
  } finally { await browser.close(); }
})().catch(e => {console.error(e); process.exitCode = 1;});
