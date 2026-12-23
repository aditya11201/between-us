// node scripts/p8-calculator-shape.cjs LOCAL_URL [webkit], with Playwright on NODE_PATH.
// Compares the simulated Calculator with positions measured in Calculator on macOS 26.5,
// in points from the window's top left corner. Our window adds a 1px border on each side.
// P8_SHOTS=dir saves screenshots. P8_THEME=light switches the theme.
const { chromium, webkit } = require("playwright");
const assert = require("node:assert/strict");
const url = new URL(process.argv[2]);
assert.equal(url.hostname, "127.0.0.1");
const shots = process.env.P8_SHOTS;
const theme = process.env.P8_THEME === "light" ? "light" : "dark";
const TOLERANCE = 2;

const ROWS = [
  ["(", ")", "mc", "m+", "m-", "mr", "delete", "clear", "%", "÷"],
  ["2nd", "x²", "x³", "xʸ", "eˣ", "10ˣ", "7", "8", "9", "×"],
  ["1/x", "²√", "³√", "ʸ√", "ln", "log", "4", "5", "6", "-"],
  ["x!", "sin", "cos", "tan", "e", "EE", "1", "2", "3", "+"],
  ["Rand", "sinh", "cosh", "tanh", "π", "Rad", "sign", "0", ".", "="],
];
// [name, selector, "box" or "text", expected]
const key = name => `[data-key="${name}"]`;
function expected(scientific, history) {
  const shift = history ? 228 : 0;
  const width = (scientific ? 674 : 230) + shift;
  const size = scientific ? { width: 60, step: 66 } : { width: 48, step: 54 };
  const keys = ROWS.flatMap((row, y) => (scientific ? row : row.slice(6)).map((name, x) => [
    `key ${name}`, key(name), "box",
    { left: 10 + shift + x * size.step, top: 133 + y * 54, width: size.width, height: 48 },
  ]));
  return { width, checks: [
    ["close button", ".traffic-light >> nth=0", "box", { cx: 26, cy: 26 }],
    ["minimize button", ".traffic-light >> nth=1", "box", { cx: 49, cy: 26 }],
    ["zoom button", ".traffic-light >> nth=2", "box", { cx: 72, cy: 26 }],
    ["History button", "[aria-label=History]", "box", history ? { cx: 204, cy: 26 } : { cx: 124, cy: 26, width: 39, height: 36 }],
    ["Mode button", "[aria-label='Calculator Mode']", "box", { cx: width - 26, cy: 26, width: 36, height: 36 }],
    ["result", ".calculator__value", "text", { right: width - 11, cy: 109 }],
    ["expression", ".calculator__history", "text", { right: width - 11, cy: 72 }],
    ...(history ? [
      ["history panel", ".calculator__sidebar", "box", { left: 8, top: 8, width: 220, height: 392 }],
      ["Today", ".calculator__sidebar-title", "text", { left: 24, cy: 70 }],
      ["first entry, expression", ".calculator__entry-expression >> nth=0", "text", { left: 24, cy: 123 }],
      ["first entry, result", ".calculator__entry-result >> nth=0", "text", { left: 24, cy: 137 }],
      ["second entry, expression", ".calculator__entry-expression >> nth=1", "text", { left: 24, cy: 187 }],
    ] : []),
    ...keys,
  ] };
}

(async () => {
  const engine = process.argv[3] === "webkit" ? "webkit" : "chromium";
  const browser = await (engine === "webkit" ? webkit : chromium).launch();
  const wrong = [];
  let checked = 0;
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, reducedMotion: "reduce", locale: "en-US" });
    await page.addInitScript(theme => localStorage.setItem("theme", theme), theme);
    await require("./drive-fixture.cjs")(page);
    await page.goto(url.href, { waitUntil: "domcontentloaded" });
    await require("./enter-desktop.cjs")(page);
    page.setDefaultTimeout(5000);
    await page.getByRole("button", { name: "Launch Calculator app" }).click();
    const win = page.locator('[data-window-id="calculator"]');
    await win.locator(".calculator").waitFor();
    await page.waitForTimeout(400);
    await page.keyboard.type("1.50+1=");
    await page.keyboard.type("12+3=");
    const choose = async name => {
      await win.getByRole("button", { name: "Calculator Mode" }).click();
      await page.getByText(name, { exact: true }).last().click();
    };
    for (const [name, scientific, history] of [["basic", false, false], ["basic-history", false, true], ["scientific-history", true, true], ["scientific", true, false]]) {
      const open = await win.locator(".calculator__sidebar").count() > 0;
      if (open !== history) await win.getByRole("button", { name: "History", exact: true }).click();
      const wide = await win.locator(key("sin")).count() > 0;
      if (wide !== scientific) await choose(scientific ? "Scientific" : "Basic");
      await page.mouse.move(5, 600);
      await page.waitForTimeout(350);
      if (shots) await win.screenshot({ path: `${shots}/${engine}-${theme}-${name}.png` });
      const { width, checks } = expected(scientific, history);
      const box = await win.boundingBox();
      if (Math.abs(box.width - width - 2) > 0.5 || Math.abs(box.height - 410) > 0.5) wrong.push(`${name}: window is ${box.width} x ${box.height}, not ${width + 2} x 410`);
      for (const [label, selector, kind, values] of checks) {
        const target = win.locator(selector).first();
        const found = await target.count() && await target.evaluate((el, kind) => {
          let rect = el.getBoundingClientRect();
          if (kind === "text") {
            const range = document.createRange();
            range.selectNodeContents(el);
            rect = range.getBoundingClientRect();
          }
          const origin = el.closest(".app-window").getBoundingClientRect();
          const left = rect.left - origin.left - 1, top = rect.top - origin.top - 1;
          return { left, top, width: rect.width, height: rect.height, right: left + rect.width, cx: left + rect.width / 2, cy: top + rect.height / 2 };
        }, kind);
        for (const [side, value] of Object.entries(values)) {
          checked++;
          const actual = found?.[side];
          if (actual === undefined || Math.abs(actual - value) > TOLERANCE) {
            wrong.push(`${name}: ${label} ${side} is ${actual === undefined ? "missing" : actual.toFixed(1)}, Calculator has ${value}`);
          }
        }
      }
    }
  } finally {
    await browser.close();
  }
  if (wrong.length) console.log(wrong.join("\n"));
  console.log(`${engine} ${theme}: ${checked - wrong.length} of ${checked} measurements within ${TOLERANCE} px`);
  assert.equal(wrong.length, 0);
})();
