// node scripts/p8-photos-shape.cjs LOCAL_URL [webkit] [light], with Playwright on NODE_PATH.
// Compares positions and sizes with Photos on macOS 26.5, which showed the same picture shapes and dates as scripts/photos-fixture.cjs.
// Memories, Trips, People, Auto Enhance and Edit need Apple's analysis or an editor, so they are missing here and what follows them moves up.
// P8_SHOTS=dir saves screenshots.
const { chromium, webkit } = require("playwright");
const assert = require("node:assert/strict");
const url = new URL(process.argv[2]);
assert.equal(url.hostname, "127.0.0.1");
const theme = process.argv.includes("light") ? "light" : "dark";
const engine = process.argv.includes("webkit") ? "webkit" : "chromium";
const shots = process.env.P8_SHOTS;
const TOLERANCE = 3;

// [name, selector, "box" or "text", expected]. Points from the window's top left corner.
const label = name => `[aria-label='${name}']`;
const row = name => `.photos-sidebar__item:has-text("${name}") >> nth=0`;
const icon = (name, cx) => [`${name} button`, `.photos-toolbar ${label(name)} svg`, "box", { cx, cy: 26 }];
const picture = number => `.photos-card${label(`sample-${String(number).padStart(2, "0")}.jpg`)} img`;

const sidebar = [
  ...[["close", 26], ["minimize", 49], ["maximize", 72]].map(([name, cx]) =>
    [`${name} button`, `.photos-window-header__traffic-light--${name}`, "box", { cx, cy: 26, width: 14, height: 14 }]),
  ["sidebar", ".photos-sidebar", "box", { left: 8, top: 8, width: 208, height: 704 }],
  ["Hide Sidebar", `${label("Hide Sidebar")} svg`, "box", { cx: 194, cy: 26, width: 20 }],
  ...[["Library", 52], ["Collections", 84], ["Favorites", 148], ["Recently Saved", 180], ["Map", 212], ["Videos", 244], ["Screenshots", 276],
    ["People & Pets", 308], ["Recently Deleted", 340], ["All Albums", 404]].flatMap(([name, top]) => [
    [`${name} row`, row(name), "box", { left: 18, top, width: 188, height: 32 }],
    [`${name} icon`, `${row(name)} >> .photos-sidebar__nav-icon svg`, "box", { cx: 36.5, cy: top + 16 }],
    [`${name} text`, `${row(name)} >> .photos-sidebar__label`, "text", { left: 53.5, cy: top + 16 }],
  ]),
  ["first album cover", ".photos-sidebar__cover >> nth=0", "box", { cx: 37, cy: 452, width: 26, height: 26 }],
  ["Pinned title", ".photos-sidebar__group-title >> nth=0", "text", { left: 24, cy: 138 }],
  ["Albums title", ".photos-sidebar__group-title >> nth=1", "text", { left: 24, cy: 394.5 }],
  // One album more than the real library, because pictures outside a folder are an album in Drive.
  ["Sharing title", ".photos-sidebar__group-title >> nth=2", "text", { left: 24, cy: 586.5 }],
];
const title = (left, lines = 2) => [
  ["title", ".photos-title", "text", { left, cy: lines === 2 ? 19.5 : 26 }],
  ...(lines === 2 ? [["second line", ".photos-subtitle", "text", { left, cy: 34 }]] : []),
];
const back = ["back button", label("Back"), "box", { cx: 242, cy: 26, width: 36, height: 36 }];
const zoom = left => [
  ["zoom buttons", ".photos-zoom", "box", { left, top: 8, width: 73, height: 36 }],
  icon("Smaller thumbnails", left + 18), icon("Larger thumbnails", left + 55),
];
const search = left => [
  ["search field", ".photos-search", "box", { left, right: 1192, top: 8, height: 36 }],
  ["search text", ".photos-search input", "box", { left: left + 33 }],
];
const library = [
  ...title(236), ...zoom(481),
  ["segments", ".photos-segmented", "box", { left: 578, right: 839.5, top: 8, height: 36 }],
  ...[["Years", 622], ["Months", 709], ["All Photos", 795]].map(([name, cx]) => [name, `.photos-segment:has-text("${name}")`, "text", { cx, cy: 26 }]),
  icon("Square thumbnails", 881.5), icon("Filter", 917.5), icon("More", 954),
  icon("Info", 1009.5), icon("Share", 1045), icon("Favorite", 1083), icon("Rotate", 1121),
  ["search button", label("Search"), "box", { cx: 1173, cy: 26, width: 36, height: 36 }],
];
const lastRow = [
  ["photo 3:4", picture(55), "box", { left: 255, top: 465, width: 132.4, height: 176.5 }],
  ["photo 1:1", picture(56), "box", { left: 426.4, top: 465, width: 176.4, height: 176.4 }],
  ["photo 16:9", picture(57), "box", { left: 619.8, top: 503.6, width: 176.4, height: 99.2 }],
  ["photo 3:2", picture(58), "box", { left: 813.2, top: 494.4, width: 176.4, height: 117.6 }],
  ["photo 2:3", picture(59), "box", { left: 1036, top: 465, width: 117.7, height: 176.5 }],
  ["photo in the row above", picture(51), "box", { left: 426.4, top: 310.2 }],
  ["count", ".photos-count", "text", { cx: 708, cy: 686 }],
];
const album = [
  back, ...title(272), ...zoom(568),
  icon("Square thumbnails", 677), icon("Filter", 713), icon("More", 749),
  icon("Info", 805), icon("Start slideshow", 841), icon("Share", 877.5), icon("Favorite", 915), icon("Rotate", 952), ...search(987),
  ["first photo", picture(17), "box", { left: 262.3, top: 69, width: 117.7, height: 176.5 }],
  ["second photo", picture(18), "box", { left: 426.4, top: 91, width: 176.4, height: 132.3 }],
  ["first of the second row", picture(22), "box", { left: 233, top: 291.8, width: 176.4, height: 117.6 }],
];
const card = (name, selector, left, top, width) => [`${name} card`, selector, "box", { left, top, width, height: width }];
const collections = [
  ...title(236, 1), ...zoom(636), ["more button", `.photos-toolbar ${label("More")}`, "box", { cx: 743, cy: 26, width: 36, height: 36 }],
  icon("Info", 797), icon("Share", 831), ...search(867),
  ["Pinned heading", ".photos-collection__title >> nth=0", "text", { left: 250, cy: 79 }],
  ["Pinned circle", ".photos-collection__toggle >> nth=0", "box", { cx: 1152, cy: 79, width: 28, height: 28 }],
  card("Favorites", ".photos-collection >> nth=0 >> .photos-cover >> nth=0", 250, 101.8, 138.5),
  card("Recently Saved", ".photos-collection >> nth=0 >> .photos-cover >> nth=1", 405.5, 101.8, 138.5),
  card("People & Pets", ".photos-collection >> nth=0 >> .photos-cover >> nth=5", 1027.5, 101.8, 138.5),
  ["Favorites name", ".photos-collection >> nth=0 >> .photos-cover__name >> nth=0", "text", { left: 260, cy: 225.6 }],
  ["Albums heading", ".photos-collection__title >> nth=1", "text", { left: 250, cy: 283.5 }],
  card("first album", ".photos-collection >> nth=1 >> .photos-cover >> nth=0", 250, 306.3, 138.5),
  ["Recent Days heading", ".photos-collection__title >> nth=2", "text", { left: 250, cy: 488 }],
  card("latest day", ".photos-collection >> nth=2 >> .photos-cover >> nth=0", 250, 510.8, 138.5),
];
const albumsPage = [
  back, ...title(272), ...zoom(688), icon("Info", 797), icon("Share", 831), ...search(867),
  card("first", ".photos-cover >> nth=0", 250, 72, 169.5), card("second", ".photos-cover >> nth=1", 436.5, 72, 169.5),
  card("third", ".photos-cover >> nth=2", 623, 72, 169.5),
  ["first name", ".photos-cover__name >> nth=0", "text", { left: 264, cy: 223.5 }],
];
const timeline = [["info button", label("Info"), "box", { cx: 873, cy: 26, width: 36, height: 36 }], ...search(899)];
const years = [
  ...timeline,
  ["last year", ".photos-period >> nth=2", "box", { left: 276, top: 144, width: 864, height: 576 }],
  ["year before", ".photos-period >> nth=1", "box", { left: 276, bottom: 108 }],
  ["year name", ".photos-period__name >> nth=2", "text", { left: 300, cy: 179 }],
];
const months = [
  ...timeline,
  ["last month's title", ".photos-month__title >> nth=7", "text", { left: 268, cy: 202 }],
  ["last month", ".photos-period >> nth=7", "box", { left: 268, top: 225, width: 880, height: 495 }],
  ["month before", ".photos-period >> nth=6", "box", { bottom: 157 }],
  ["day", ".photos-period__name >> nth=7", "text", { left: 279, cy: 243 }],
];
const detail = [
  ["back button", label("Back to grid"), "box", { cx: 242, cy: 26, width: 36, height: 36 }],
  ["zoom slider", ".photos-detail-zoom", "box", { left: 289.5, width: 67, cy: 26 }],
  ["date", ".photos-title", "text", { cx: 708, cy: 18.5 }],
  ["position", ".photos-subtitle", "text", { cx: 708, cy: 33 }],
  icon("Info", 968), icon("Share", 1004), icon("Favorite", 1042), icon("Rotate", 1080), icon("Start slideshow", 1115),
  ["photo", ".photos-detail__stage img", "box", { left: 457.5, top: 52, width: 501, height: 668 }],
];
const noResults = [
  back, ...title(272), ...search(950).slice(0, 1).map(([name, selector, kind]) => [name, selector, kind, { right: 1192, top: 8, height: 36 }]),
  ["No Results", ".photos-empty-state h2", "text", { cx: 708, cy: 386 }],
  ["explanation", ".photos-empty-state__subtitle", "text", { cx: 708, cy: 408 }],
];
const noSidebar = [
  ["Show Sidebar", label("Show Sidebar"), "box", { cx: 124, cy: 26, width: 39, height: 36 }],
  ...title(164),
  ["search button", label("Search"), "box", { cx: 1173, cy: 26, width: 36, height: 36 }],
  ["photo 1:1", picture(56), "box", { left: 253.6, width: 219.6, height: 219.6 }],
  ["photo 16:9", picture(57), "box", { left: 490.2, width: 219.6 }],
  ["count", ".photos-count", "text", { cx: 600, cy: 686 }],
];
const columns = (left, width, step) => [
  ["photo 16:9", picture(57), "box", { width }],
  ["photo 1:1", picture(56), "box", { width, height: width }],
  ["distance of two photos", picture(58), "step", { step }],
].concat(left === null ? [] : [["first in the last row", picture(57), "box", { left }]]);

(async () => {
  const browser = await (engine === "webkit" ? webkit : chromium).launch();
  const wrong = [], broken = [];
  let checked = 0;
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 940 }, deviceScaleFactor: 2, reducedMotion: "reduce", locale: "en-US" });
    await page.addInitScript(theme => localStorage.setItem("theme", theme), theme);
    await require("./drive-fixture.cjs")(page);
    await require("./photos-fixture.cjs")(page);
    await page.goto(url.href, { waitUntil: "domcontentloaded" });
    await require("./enter-desktop.cjs")(page);
    await page.addStyleTag({ content: ".desktop__brightness-overlay { display: none !important; }" });
    page.setDefaultTimeout(6000);
    await page.getByRole("button", { name: "Launch Photos app" }).click();
    const win = page.locator('[data-window-id="photos"]');
    await win.locator(picture(59)).waitFor();
    const click = selector => win.locator(selector).first().click({ timeout: 2000 });
    const away = () => page.mouse.move(5, 500);

    async function state(name, checks, prepare) {
      try { await prepare?.(); await away(); } catch (error) { broken.push(`${name}: ${error.message.split("\n")[0]}`); }
      await page.waitForTimeout(250);
      // Pictures near the visible part load late.
      await page.waitForFunction(() => [...document.querySelectorAll('[data-window-id="photos"] img')].every(img => {
        const box = img.getBoundingClientRect();
        return img.complete || box.bottom < 0 || box.top > innerHeight;
      })).catch(() => broken.push(`${name}: pictures did not load`));
      if (shots) await win.screenshot({ path: `${shots}/${engine}-${theme}-${name}.png` });
      const box = await win.boundingBox();
      checked += 2;
      for (const [side, value] of [["width", 1200], ["height", 720]]) {
        if (Math.abs(box[side] - value) > 0.5) wrong.push(`${name}: window ${side} is ${box[side]}, Photos has ${value}`);
      }
      for (const [what, selector, kind, expected] of checks) {
        const target = win.locator(selector).first();
        const found = await target.count() && await target.evaluate((el, kind) => {
          let rect = el.getBoundingClientRect();
          if (kind === "text") {
            const range = document.createRange();
            range.selectNodeContents(el);
            rect = range.getBoundingClientRect();
          }
          if (kind === "step") {
            const cells = [...document.querySelectorAll(".photos-card")].map(card => card.getBoundingClientRect());
            const at = cells.findIndex(cell => cell.left <= rect.left + 1 && cell.right >= rect.right - 1 && cell.top <= rect.top + 1 && cell.bottom >= rect.bottom - 1);
            return at > 0 ? { step: Math.abs(cells[at].left - cells[at - 1].left) } : null;
          }
          if (!rect.width) return null;
          const origin = el.closest(".app-window").getBoundingClientRect();
          const left = rect.left - origin.left, top = rect.top - origin.top;
          return { left, top, width: rect.width, height: rect.height, right: left + rect.width, bottom: top + rect.height, cx: left + rect.width / 2, cy: top + rect.height / 2 };
        }, kind);
        for (const [side, value] of Object.entries(expected)) {
          checked++;
          const actual = found?.[side];
          if (actual === undefined || Math.abs(actual - value) > TOLERANCE) {
            wrong.push(`${name}: ${what} ${side} is ${actual === undefined ? "missing" : actual.toFixed(1)}, Photos has ${value}`);
          }
        }
      }
    }

    await state("library", [...sidebar, ...library, ...lastRow]);
    await state("three-columns", columns(233, 305.3, 322.3), () => click(label("Larger thumbnails")));
    await state("seven-columns", columns(null, 121.1, 138.1), async () => {
      await click(label("Smaller thumbnails"));
      await click(label("Smaller thumbnails"));
    });
    await state("nine-columns", columns(null, 90.4, 107.4), () => click(label("Smaller thumbnails")));
    await state("square", [
      ["photo 16:9", picture(57), "box", { left: 614.8, width: 194.4, height: 194.4 }],
      ["photo 2:3", picture(59), "box", { left: 1005.6, width: 194.4, height: 194.4 }],
    ], async () => {
      await click(label("Larger thumbnails"));
      await click(label("Larger thumbnails"));
      await click(label("Square thumbnails"));
    });
    await state("no-sidebar", noSidebar, async () => {
      await click(label("Square thumbnails"));
      await click(label("Hide Sidebar"));
    });
    await state("years", years, async () => {
      await click(label("Show Sidebar"));
      await click('.photos-segment:has-text("Years")');
    });
    await state("months", months, () => click('.photos-segment:has-text("Months")'));
    await state("detail", detail, async () => {
      await click('.photos-segment:has-text("All Photos")');
      await win.locator(`.photos-card${label("sample-55.jpg")}`).dblclick({ timeout: 2000 });
    });
    await state("collections", collections, async () => {
      await click(label("Back to grid"));
      await click(row("Collections"));
    });
    await state("albums", albumsPage, () => click(".photos-collection__title >> nth=1"));
    await state("album", album, () => click(".photos-cover:has-text('Sample Garden')"));
    await state("no-results", noResults, () => win.locator(".photos-search input").fill("zzqx", { timeout: 2000 }));
  } finally {
    await browser.close();
  }
  const lines = [...broken, ...wrong];
  if (lines.length) console.log(lines.join("\n"));
  console.log(`${engine} ${theme}: ${checked - wrong.length} of ${checked} measurements within ${TOLERANCE} px`);
  assert.equal(lines.length, 0);
})();
