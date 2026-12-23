const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const url = new URL(process.argv[2]);
assert.ok(["127.0.0.1", "localhost"].includes(url.hostname));
const baseline = process.argv[3] === "before";
const dir = ".tmp/p4/" + (baseline ? "before" : "after");
fs.mkdirSync(dir, { recursive: true });
const handles = {
  Finder: ".finder-toolbar",
  Safari: ".sf__toolbar-top",
  Calendar: ".calendar-titlebar",
  Music: ".music-toolbar",
  Mail: ".mail__window-header, .mail__titlebar",
  Notes: ".notes-titlebar",
  Terminal: ".terminal-window-header",
  Settings: ".sidebar-drag-handle",
  Calculator: ".calculator__value",
  Photos: ".photos-toolbar",
  Preview: ".photos-preview__titlebar",
};
(async () => {
  const browser = await chromium.launch({ args: ["--mute-audio"] });
  try {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 900 },
      reducedMotion: "reduce",
      colorScheme: "dark",
    });
    page.setDefaultTimeout(30000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await require("./drive-fixture.cjs")(page);
    await page.goto(url.href, { waitUntil: "domcontentloaded" });
    await require("./enter-desktop.cjs")(page);
    await page.locator(".dock-container").screenshot({ path: dir + "/Dock.png" });
    for (const [name, selector] of Object.entries(handles)) {
      console.log(name);
      if (name === "Preview") {
        await page.locator(".photos-card").first().click({ button: "right" });
        await page.getByRole("menuitem", { name: "Open in Preview" }).click();
      } else await page.getByRole("button", { name: "Launch " + name + " app", exact: true }).click();
      const win = page.locator(".app-window--active");
      const bar = win.locator(selector).first();
      await bar.waitFor();
      const box = await win.boundingBox();
      await page.mouse.move(5, 60);
      await page.screenshot({
        path: dir + "/" + name + ".png",
        clip: { ...box, height: Math.min(80, box.height) },
      });
      if (baseline) continue;
      const button = (label) => win.getByRole("button", { name: label, exact: true });
      if (name !== "Calculator") {
        const toggle = async () => {
          const point = await bar.evaluate((el) => {
            const { x, y, width, height } = el.getBoundingClientRect();
            for (let i = width - 10; i > 5; i -= 5) {
              const target = document.elementFromPoint(x + i, y + height / 2);
              if (
                el.contains(target) &&
                !target.closest("button,input,textarea,label,a,[role=button],[role=tab], [contenteditable]")
              )
                return [x + i, y + height / 2];
            }
          });
          assert.ok(point, "No drag handle for " + name);
          await page.mouse.dblclick(...point);
        };
        await toggle();
        assert.ok((await win.boundingBox()).width > box.width, "zoom " + name);
        await toggle();
        assert.deepEqual(await win.boundingBox(), box, "restore " + name);
      }
      if (name === "Finder") {
        const rows = win.locator(".finder-list-item");
        const names = () => rows.evaluateAll((items) => items.map((i) => i.dataset.filename));
        await button("Name").click();
        const sorted = await names();
        assert.ok(sorted.length > 1);
        assert.deepEqual(
          sorted,
          [...sorted].sort((a, b) => a.localeCompare(b, undefined, { numeric: true })),
        );
        await button("Name").click();
        assert.deepEqual(await names(), sorted.reverse());
        for (const col of ["Size", "Date Modified", "Kind"]) await button(col).click();
      }
      if (name === "Calendar") {
        const side = win.locator(".calendar-sidebar");
        await button("Calendars").click();
        assert.ok(!(await side.isVisible()));
        assert.ok(await button("Add event").isVisible());
        await button("Calendars").click();
        assert.ok(await side.isVisible());
      }
      if (name === "Music") {
        const idle = win.locator(".music-player-idle");
        await idle.screenshot({ path: dir + "/Music-idle.png" });
        await win.locator(".music-table tbody tr").first().dblclick();
        const player = win.locator(".music-player");
        await player.getByRole("button", { name: "Pause", exact: true }).click({ trial: true });
        await player.screenshot({ path: dir + "/Music-playing.png" });
        await win.locator(".music-progress input").click({ trial: true });
        await player.getByRole("button", { name: "Volume", exact: true }).click();
        await win.locator(".music-volume-slider").click({ trial: true });
        await player.getByRole("button", { name: "Pause", exact: true }).click();
      }
      if (name === "Mail") {
        const group = win.locator(".mail__group").first();
        const row = group.locator(".mail__nav-item").first();
        await group.locator("h2 button").click();
        assert.ok(!(await row.isVisible()));
        await group.locator("h2 button").click();
        assert.ok(await row.isVisible());
      }
      if (name === "Notes") {
        const editor = win.locator(".notes-editor");
        await editor.fill("Sample line\nSecond");
        assert.equal(await win.locator(".active .notes-item-preview").innerText(), "Sample line");
        await editor.fill("");
        assert.equal(await win.locator(".active .notes-item-preview").innerText(), "No additional text");
      }
      if (name === "Safari") {
        assert.equal(await win.locator(".sf__tab").count(), 0);
        assert.ok(!(await button("Reload").isVisible()));
        await win.locator(".sf__toolbar-right [aria-label='New Tab']").click();
        assert.equal(await win.locator(".sf__tab").count(), 2);
      }
      if (name === "Calculator") {
        const value = win.locator(".calculator__value");
        await page.keyboard.type("23+");
        await page.keyboard.press("Backspace");
        assert.equal(await value.innerText(), "23");
        await page.keyboard.press("Backspace");
        assert.equal(await value.innerText(), "2");
        await page.keyboard.type("34");
        await button("Delete").hover();
        await page.mouse.down();
        await page.waitForFunction(() => document.querySelector(".calculator__value").innerText === "0");
        await page.mouse.up();
        assert.deepEqual(await win.boundingBox(), box);
      }
      if (name === "Photos") {
        await win.locator(".photos-card").first().dblclick();
        const slider = win.getByRole("slider", { name: "Photo zoom" });
        await slider.press("ArrowRight");
        assert.equal(await slider.inputValue(), "1.5");
        await button("Zoom out").click();
        assert.equal(await slider.inputValue(), "1");
        await button("Back to grid").click();
      }
      if (name === "Preview") {
        const lights = win.locator(".photos-preview__traffic-light");
        assert.equal(await lights.count(), 3);
        for (const color of await lights.evaluateAll((nodes) =>
          nodes.map((n) => getComputedStyle(n, "::before").backgroundColor),
        ))
          assert.notEqual(color, "rgba(0, 0, 0, 0)");
        await button("Zoom in").click();
        await button("Actual Size").click();
        assert.equal(await button("Actual Size").innerText(), "100%");
        await button("Zoom in").focus();
        await page.keyboard.press("Meta+=");
        assert.equal(await button("Actual Size").innerText(), "150%");
        await page.keyboard.press("Meta+0");
        assert.ok(await button("Actual Size").isDisabled());
      }
      console.log("PASS", name);
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
})();
