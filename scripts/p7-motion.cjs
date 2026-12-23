const { chromium } = require("playwright");
const assert = require("node:assert/strict");
// Pass a local candidate URL, or a baseline followed by the candidate.
// Count DOM operations on identical input bursts, independent of frame rate.
const urls = process.argv.slice(2);
assert.ok([1, 2].includes(urls.length) && urls.every((url) => new URL(url).hostname === "127.0.0.1"));
async function setup(browser, url) {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    reducedMotion: "no-preference",
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("response", (r) => {
    if (r.status() >= 400) errors.push(r.status());
  });
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await require("./enter-desktop.cjs")(page);
  await page.locator("[data-dock-app=finder]").click();
  await page.locator(".finder-toolbar").waitFor();
  await page.mouse.move(40, 120);
  await page.waitForTimeout(600);
  return { page, errors };
}
async function measure({ page, errors }) {
  await page.bringToFront();
  const result = await page.evaluate(async () => {
    const dock = document.querySelector(".dock"),
      icon = dock.querySelector("[data-dock-app=finder]");
    const bar = document.querySelector(".finder-toolbar"),
      win = bar.closest(".app-window");
    const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
    const rest = async () => {
      await frame();
      await frame();
      await Promise.allSettled(win.getAnimations().map((a) => a.finished));
    };
    await rest();
    let reads = 0,
      icons = 0,
      writes = 0,
      viewport = 0;
    const rect = dock.getBoundingClientRect;
    const prop = CSSStyleDeclaration.prototype.setProperty;
    const width = Object.getOwnPropertyDescriptor(window, "innerWidth");
    const b = icon.getBoundingClientRect(),
      x = b.left + b.width / 2,
      y = b.top + b.height / 2;
    const start = win.getBoundingClientRect();
    const buttons = [...dock.querySelectorAll("[data-dock-app]")];
    for (const button of buttons)
      button.getBoundingClientRect = function () {
        icons++;
        return rect.call(this);
      };
    dock.getBoundingClientRect = function () {
      reads++;
      return rect.call(this);
    };
    CSSStyleDeclaration.prototype.setProperty = function (name, ...args) {
      if (name === "--magnification") writes++;
      return prop.call(this, name, ...args);
    };
    Object.defineProperty(window, "innerWidth", {
      configurable: true,
      get() {
        viewport++;
        return width.get.call(window);
      },
    });
    const pointer = (type, dx) =>
      bar.dispatchEvent(
        new PointerEvent(type, {
          bubbles: true,
          pointerId: 3,
          button: 0,
          isPrimary: true,
          clientX: 500 + dx,
          clientY: 360,
        }),
      );
    try {
      icon.dispatchEvent(new MouseEvent("mouseover", { bubbles: true, clientX: x, clientY: y }));
      for (let i = 0; i < 12; i++) {
        for (let j = 0; j < 4; j++)
          icon.dispatchEvent(
            new MouseEvent("mousemove", { bubbles: true, clientX: x + (i % 3) * 2 + j, clientY: y }),
          );
        await frame();
      }
      const peak = icon.style.getPropertyValue("--magnification");
      icon.dispatchEvent(new MouseEvent("mouseout", { bubbles: true, relatedTarget: document.body }));
      await frame();
      const cleared = !icon.style.getPropertyValue("--magnification");
      viewport = 0;
      pointer("pointerdown", 0);
      for (let i = 0; i < 12; i++) {
        for (let j = 1; j <= 4; j++) pointer("pointermove", i * 4 + j);
        await frame();
      }
      await frame();
      const live = Math.round(win.getBoundingClientRect().x - start.x);
      pointer("pointermove", 49);
      pointer("pointerup", 51);
      await rest();
      const end = Math.round(win.getBoundingClientRect().x - start.x);
      const metrics = { reads, icons, writes, viewport, live, end, peak, cleared };
      pointer("pointerdown", 51);
      pointer("pointermove", 90);
      pointer("pointercancel", 90);
      await rest();
      if (Math.abs(win.getBoundingClientRect().x - start.x - end) > 1)
        throw Error("canceled drag moved window");
      return metrics;
    } finally {
      for (const button of buttons) delete button.getBoundingClientRect;
      delete dock.getBoundingClientRect;
      CSSStyleDeclaration.prototype.setProperty = prop;
      Object.defineProperty(window, "innerWidth", width);
      pointer("pointerdown", 51);
      pointer("pointerup", 0);
      await rest();
      if (Math.abs(win.getBoundingClientRect().x - start.x) > 1) throw Error("drag restore failed");
    }
  });
  console.log(page.url(), JSON.stringify(result));
  assert.equal(result.live, 48);
  assert.equal(result.end, 51);
  assert.ok(result.cleared);
  assert.match(result.peak, /scale\(1\.2/);
  assert.deepEqual(errors, []);
  return result;
}
(async () => {
  const browser = await chromium.launch({ args: ["--mute-audio"] });
  try {
    const pages = [];
    for (const url of urls) pages.push(await setup(browser, url));
    if (pages.length === 1) return await measure(pages[0]);
    for (let i = 0; i < 5; i++) {
      const before = await measure(pages[0]);
      const after = await measure(pages[1]);
      assert.equal(after.peak, before.peak);
      assert.ok(after.reads + after.icons < before.reads + before.icons, "Dock geometry reads");
      assert.ok(after.writes < before.writes, "Dock transform writes");
      assert.ok(after.viewport < before.viewport, "viewport reads");
    }
  } finally {
    await browser.close();
  }
})();
