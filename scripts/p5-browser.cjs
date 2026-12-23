const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const url = new URL(process.argv[2]);
assert.ok(["127.0.0.1", "localhost"].includes(url.hostname));

async function verify(page) {
  const errors = [];
  page.on("pageerror", (error) => {
    console.log(error.message);
    errors.push(error.message);
  });
  await require("./drive-fixture.cjs")(page);
  await page.goto(url.href, { waitUntil: "domcontentloaded" });
  await require("./enter-desktop.cjs")(page);
  page.setDefaultTimeout(7000);
  const find = (s) => page.locator(s);
  const dock = (name) => page.getByRole("button", { name: "Launch " + name + " app", exact: true });
  const key = (k) => page.keyboard.press(k);
  const menu = find(".context-menu");
  const item = (name) => menu.getByRole("menuitem", { name, exact: true });
  const focused = () => find(".context-menu :focus .context-menu__label").innerText();
  const shot = async (name) => menu.screenshot({ path: ".tmp/p5/" + name + ".png" });
  const active = find(".app-window--active");
  const finder = dock("Finder");
  await finder.focus();
  await key("ArrowUp");
  await item("Open").waitFor();
  await key("Escape");
  assert.ok(await finder.evaluate((el) => document.activeElement === el));
  await finder.hover();
  await page.mouse.down();
  await item("Open").waitFor({ timeout: 3000 });
  await page.mouse.up();
  assert.equal(await active.count(), 0);
  await key("Escape");
  await page.evaluate(() => {
    window.motion = [];
    document.addEventListener("animationstart", (e) => window.motion.push(e.animationName));
  });
  await finder.click();
  const title = find(".finder-toolbar-title");
  await title.waitFor();
  await page.waitForFunction(() => ["dock-launch", "window-open"].every((n) => window.motion.includes(n)));
  await finder.click({ button: "right" });
  await item("Minimize").click();
  await active.waitFor({ state: "detached" });
  await finder.click();
  await title.waitFor();
  console.log("PASS Dock hold, keyboard, focus, launch motion, minimize and restore");
  await page.emulateMedia({ reducedMotion: "reduce" });
  const folder = (name) => find(".finder-sidebar-item").filter({ hasText: name }).click();
  await folder("Applications");
  assert.equal(await title.innerText(), "Applications");
  await folder("Downloads");
  await find(".finder-toolbar").hover({ position: { x: 110, y: 16 } });
  await page.mouse.wheel(0, 140);
  await page.waitForTimeout(240);
  assert.equal(await title.innerText(), "Downloads");
  await page.mouse.wheel(-130, 2);
  await page.mouse.wheel(-90, 0);
  await page.waitForTimeout(240);
  assert.equal(await title.innerText(), "Applications");
  await page.mouse.wheel(130, 0);
  await title.filter({ hasText: "Downloads" }).waitFor();
  await folder("Applications");
  const row = find(".finder-list-item").first();
  const r = await row.boundingBox();
  await row.click({ button: "right", position: { x: 20, y: 12 } });
  await menu.waitFor();
  const m = await menu.boundingBox();
  assert.ok(Math.abs(m.x - r.x - 20) < 2 && Math.abs(m.y - r.y - 12) < 2, JSON.stringify({ r, m }));
  await shot("finder-menu");
  await item("Get Info").click();
  assert.equal(await find(".finder-preview-title").innerText(), await row.getAttribute("data-filename"));
  console.log("PASS Finder real wheel, momentum, vertical isolation and context coordinates");
  await dock("Safari").click();
  const address = find(".sf__address-input");
  await address.fill("games");
  await key("Enter");
  const reload = find(".sf__refresh-btn");
  await reload.waitFor();
  const bar = find(".sf__toolbar-top");
  await bar.hover({ position: { x: 100, y: 15 } });
  await page.mouse.wheel(-130, 0);
  await reload.waitFor({ state: "hidden" });
  await page.waitForTimeout(240);
  await page.mouse.wheel(130, 0);
  await reload.waitFor();
  assert.equal(await active.evaluate((el) => getComputedStyle(el).animationName), "none");
  console.log("PASS Safari real wheel back and forward, reduced motion");
  await page.mouse.click(1423, 790, { button: "right" });
  await menu.waitFor();
  const bounds = await menu.boundingBox();
  assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= 1440 && bounds.y + bounds.height <= 900);
  await key("End");
  assert.equal(await focused(), "Clean Up");
  await key("Home");
  assert.match(await focused(), /Search/);
  await page.keyboard.type("ch");
  assert.equal(await focused(), "Change Wallpaper...");
  await item("Desktop & Dock...").hover();
  assert.equal(await focused(), "Desktop & Dock...");
  await shot("desktop-menu");
  await key("Escape");
  const icon = find(".desktop-folder").first();
  const before = await icon.boundingBox();
  await page.mouse.move(before.x + 25, before.y + 25);
  await page.mouse.down();
  await page.mouse.move(before.x - 98, before.y + 70, { steps: 6 });
  await page.mouse.up();
  await page.mouse.click(1400, 620, { button: "right" });
  await item("Clean Up").click();
  const aligned = await icon.boundingBox();
  assert.equal(before.x - aligned.x, 100);
  assert.equal(before.y, aligned.y);
  console.log("PASS desktop menu edge placement, keyboard, typeahead, pointer and grid alignment");
  await dock("Photos").click();
  await find(".photos-card").first().dblclick();
  async function pinch(stage, read) {
    await stage.locator("img").waitFor();
    const wheel = (ctrlKey) =>
      stage.evaluate(
        (node, ctrlKey) =>
          node.dispatchEvent(
            new WheelEvent("wheel", { bubbles: true, cancelable: true, ctrlKey, deltaY: -60 }),
          ),
        ctrlKey,
      );
    const initial = await read();
    assert.equal(await wheel(false), true);
    assert.equal(await read(), initial);
    assert.equal(await wheel(true), false);
    assert.ok((await read()) > initial);
    await stage.evaluate((node) => {
      for (const [type, scale] of [
        ["gesturestart", 1],
        ["gesturechange", 2],
        ["gestureend", 2],
      ]) {
        node.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), { scale }));
      }
    });
    assert.ok((await read()) > initial * 2);
  }
  await pinch(find(".photos-detail__stage"), async () =>
    Number(await find(".photos-detail-zoom").inputValue()),
  );
  await active.getByRole("button", { name: "More", exact: true }).click();
  await page.getByRole("menuitem", { name: "Open in Preview", exact: true }).click();
  await pinch(find(".photos-preview__stage"), async () =>
    parseInt(await find(".photos-preview__zoom-value").innerText()),
  );
  console.log("PASS Photos and Preview simulated pinch, normal scroll and WebKit scale events");
  assert.deepEqual(errors, []);
}
(async () => {
  const browser = await chromium.launch({ args: ["--mute-audio"] });
  try {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 900 },
      reducedMotion: "no-preference",
    });
    page.setDefaultTimeout(30000);
    await verify(page);
  } finally {
    await browser.close();
  }
})();
