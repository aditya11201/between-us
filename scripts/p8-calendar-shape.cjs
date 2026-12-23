// node scripts/p8-calendar-shape.cjs LOCAL_URL [webkit], with Playwright on NODE_PATH.
// Compares the shape of the simulated Calendar with positions measured in Calendar on macOS 26.5,
// in a 935 x 598 window, in points from the window's top left corner.
// P8_SHOTS=dir saves screenshots. P8_THEME=light switches the theme.
const { chromium, webkit } = require("playwright");
const assert = require("node:assert/strict");
const url = new URL(process.argv[2]);
assert.equal(url.hostname, "127.0.0.1");
const shots = process.env.P8_SHOTS;
const theme = process.env.P8_THEME === "light" ? "light" : "dark";

// [name, selector, index, { edges and centres }, tolerance]. "text" measures the glyph box, "box" the element.
const shared = [
  ["sidebar", ".calendar-sidebar", 0, "box", { left: 8, top: 8, width: 220, height: 582 }],
  ["close button", ".calendar-traffic-light", 0, "box", { cx: 26, cy: 26 }],
  ["minimize button", ".calendar-traffic-light", 1, "box", { cx: 49, cy: 26 }],
  ["zoom button", ".calendar-traffic-light", 2, "box", { cx: 72, cy: 26 }],
  ["Calendars button", "[aria-label=Calendars]", 0, "box", { cx: 174, cy: 26, width: 31, height: 23 }],
  ["add button", ".calendar-create-btn", 0, "box", { cx: 254, cy: 26, width: 36, height: 36 }],
  ["view switcher", ".calendar-view-switcher", 0, "box", { left: 461, width: 242, top: 8, height: 36 }],
  ["active view", ".calendar-view-btn.active", 0, "box", { height: 28, cy: 26 }],
  ["search button", ".calendar-search", 0, "box", { cx: 908, cy: 26, width: 36, height: 36 }],
  ["title", ".calendar-main-title", 0, "text", { left: 243, cy: 79 }],
  ["previous", ".calendar-nav-btn", 0, "box", { cx: 810.5, cy: 80.5, width: 25 }],
  ["Today", ".calendar-today-btn", 0, "box", { left: 827, width: 66, height: 25, cy: 80.5 }],
  ["next", ".calendar-nav-btn", 1, "box", { cx: 909.5, cy: 80.5 }],
  ["first group title", ".calendar-section-title", 0, "text", { left: 24, cy: 68 }],
  ["first checkbox", ".calendar-list-item input", 0, "box", { cx: 33.5, cy: 100, width: 14, height: 14 }],
  ["first calendar name", ".calendar-list-name", 0, "text", { left: 50, cy: 100 }],
  ["second calendar name", ".calendar-list-name", 1, "text", { left: 50, cy: 132 }],
  ["mini month title", ".calendar-sidebar .calendar-mini-title", 0, "text", { cx: 118, cy: 399 }],
  ["mini weekday S", ".calendar-sidebar .calendar-mini-day-name", 0, "text", { cx: 36, cy: 431 }],
  ["mini weekday Sat", ".calendar-sidebar .calendar-mini-day-name", 6, "text", { cx: 203, cy: 431 }],
  ["mini first day", ".calendar-sidebar .calendar-mini-day", 0, "text", { cx: 36, cy: 455 }],
  ["mini last day", ".calendar-sidebar .calendar-mini-day", 41, "text", { cx: 203, cy: 573 }],
];
const views = {
  Month: [
    ["weekday Sun", ".calendar-weekday-name", 0, "text", { right: 328, cy: 119.5 }],
    ["weekday Fri", ".calendar-weekday-name", 5, "text", { right: 826, cy: 119.5 }],
    ["first cell", ".calendar-day", 0, "box", { left: 238, top: 136, width: 99.5, height: 77 }],
    ["Friday cell, row 4", ".calendar-day", 26, "box", { left: 737, top: 367, width: 99, height: 77.5 }],
    ["day number 2", ".calendar-day-num", 3, "text", { right: 626, cy: 151.5 }],
    ["today circle", ".calendar-day.today .calendar-day-num", 0, "box", { cx: 621.5, cy: 382.5, width: 26, height: 26 }],
    ["first all-day event", ".calendar-day-event", 0, "box", { left: 439, width: 97, top: 168, height: 16 }],
    ["second event in a day", '[data-date="2026-12-24"] .calendar-day-event', 1, "box", { top: 416, height: 16 }],
  ],
  Week: [
    ["weekday Sun 20", ".calendar-weekday", 0, "text", { cx: 334.5, cy: 127 }],
    ["weekday Sat 26", ".calendar-weekday", 6, "text", { cx: 890.5, cy: 127 }],
    ["all-day row", ".calendar-grid", 0, "box", { top: 142.5 }],
    ["all-day event", ".calendar-grid .calendar-day-event", 0, "box", { left: 474.5, width: 91, height: 20 }],
    ["hour column", ".calendar-slot", 0, "box", { left: 288, width: 92.5, height: 35 }],
    ["hour label", ".calendar-hour-label", 9, "text", { right: 282 }],
  ],
  Day: [
    ["weekday name", ".calendar-weekday-name", 0, "text", { left: 243, cy: 122 }],
    ["all-day row", ".calendar-grid", 0, "box", { top: 142.5 }],
    ["hour column", ".calendar-slot", 0, "box", { left: 288, right: 547, height: 35 }],
    ["event panel", ".calendar-inspector", 0, "box", { left: 547.5, right: 935 }],
    ["panel month, first day", ".calendar-inspector .calendar-mini-day", 0, "text", { cx: 567.5, cy: 95 }],
    ["panel month, last day", ".calendar-inspector .calendar-mini-day", 41, "text", { cx: 735.5, cy: 186 }],
    ["No Event Selected", ".calendar-inspector-empty", 0, "text", { cx: 740.5, cy: 299 }],
  ],
  Year: [
    ["January", ".calendar-year-title", 0, "text", { left: 254, cy: 129 }],
    ["April", ".calendar-year-title", 3, "text", { left: 769, cy: 129 }],
    ["May", ".calendar-year-title", 4, "text", { left: 254, cy: 289 }],
    ["December", ".calendar-year-title", 11, "text", { left: 769, cy: 448 }],
    ["January, first day", ".calendar-year .calendar-mini-day", 0, "text", { cx: 259, cy: 179 }],
    ["January, last day", ".calendar-year .calendar-mini-day", 41, "text", { cx: 388.5, cy: 251 }],
  ],
};
const TOLERANCE = 3;

(async () => {
  const engine = process.argv[3] === "webkit" ? "webkit" : "chromium";
  const browser = await (engine === "webkit" ? webkit : chromium).launch();
  const wrong = [];
  let checked = 0;
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, reducedMotion: "reduce" });
    await page.clock.setFixedTime(new Date("2026-12-23T01:40:00"));
    await page.addInitScript(theme => {
      localStorage.setItem("theme", theme);
      const event = (id, text, color) => ({ id, text, allDay: true, color });
      localStorage.setItem("calendar-events", JSON.stringify({
        "2026-12-01": [event(1, "Sample all-day")], "2026-12-18": [{ id: 2, text: "Sample at nine", allDay: false, hour: 21 }],
        "2026-12-22": [event(3, "Sample purple", "#bf5af2")],
        "2026-12-24": [event(4, "Sample purple", "#bf5af2"), event(5, "Sample green", "#30d158")],
        "2026-12-25": [event(6, "Sample purple", "#bf5af2"), event(7, "Sample green", "#30d158")],
      }));
    }, theme);
    await require("./drive-fixture.cjs")(page);
    await page.goto(url.href, { waitUntil: "domcontentloaded" });
    await require("./enter-desktop.cjs")(page);
    await page.getByRole("button", { name: "Launch Calendar app" }).click();
    const win = page.locator('[data-window-id="calendar"]');
    await win.locator(".calendar").waitFor();
    await page.waitForTimeout(500);
    const box = await win.boundingBox();
    assert.deepEqual([box.width, box.height], [935, 598], "Calendar opens at the size of the real window");
    for (const [view, own] of Object.entries(views)) {
      await win.getByRole("button", { name: view, exact: true }).click();
      await page.mouse.move(5, 600);
      await page.waitForTimeout(200);
      if (shots) await win.screenshot({ path: `${shots}/${engine}-${theme}-${view.toLowerCase()}.png` });
      for (const [name, selector, index, kind, expected] of [...shared, ...own]) {
        const found = await win.evaluate((root, [selector, index, kind]) => {
          const el = root.querySelectorAll(selector)[index];
          if (!el) return null;
          let rect = el.getBoundingClientRect();
          if (kind === "text") {
            const range = document.createRange();
            range.selectNodeContents(el);
            rect = range.getBoundingClientRect();
          }
          const origin = root.getBoundingClientRect();
          const left = rect.left - origin.left, top = rect.top - origin.top;
          return { left, top, width: rect.width, height: rect.height, right: left + rect.width, cx: left + rect.width / 2, cy: top + rect.height / 2 };
        }, [selector, index, kind]);
        for (const [side, value] of Object.entries(expected)) {
          checked++;
          const actual = found?.[side];
          if (actual === undefined || Math.abs(actual - value) > TOLERANCE) {
            wrong.push(`${view}: ${name} ${side} is ${actual === undefined ? "missing" : actual.toFixed(1)}, Calendar has ${value}`);
          }
        }
      }
    }
  } finally {
    await browser.close();
  }
  console.log([...new Set(wrong)].join("\n"));
  console.log(`${engine} ${theme}: ${checked - wrong.length} of ${checked} measurements within ${TOLERANCE} px`);
  assert.equal(wrong.length, 0);
})();
