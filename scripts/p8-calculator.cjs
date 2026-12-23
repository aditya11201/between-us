// node scripts/p8-calculator.cjs LOCAL_URL [webkit], with Playwright on NODE_PATH.
// The expected displays were read from Calculator on macOS 26.5, key by key, in the en-US number format.
// P8_SHOTS=dir saves screenshots. The shape is checked by p8-calculator-shape.cjs.
const { chromium, webkit } = require("playwright");
const assert = require("node:assert/strict");
const url = new URL(process.argv[2]);
assert.equal(url.hostname, "127.0.0.1");
const shots = process.env.P8_SHOTS;

// Keys, then the small line and the large line of the display.
const basic = [
  ["1 2 + 3 =", "12+3", "15"],
  ["1 2 + 3 = =", "15+3", "18"],
  ["1 2 + 3 = = =", "18+3", "21"],
  ["2 + 3 × 4 =", "2+3×4", "14"],
  ["2 + 3 × 4 = =", "14×4", "56"],
  ["1 2 + 3 = 4 =", "4+3", "7"],
  ["1 2 + 3 = clear 5 =", "", "5"],
  ["9 - 2 = sign =", "(-7)-2", "-9"],
  ["2 × 3 + 4 × 5 =", "2×3+4×5", "26"],
  ["8 ÷ 2 ÷ 2 =", "8÷2÷2", "2"],
  ["1 0 0 + 1 0 % =", "100+10%", "110"],
  ["1 0 0 - 1 0 % =", "100-10%", "90"],
  ["2 0 0 × 1 0 % =", "200×10%", "20"],
  ["5 0 % =", "50%", "0.5"],
  ["5 0 % + 2 =", "50%+2", "2.5"],
  ["5 + =", "", "5+"],
  ["5 + × 3 =", "5×3", "15"],
  ["4 + 2 - =", "4+2-", "6"],
  ["5 × 3 sign =", "5×(-3)", "-15"],
  ["5 × 3 sign delete", "", "5×(-3)"],
  ["9 sign", "", "(-9)"],
  ["9 sign sign", "", "9"],
  ["5 - sign 3", "", "5-3"],
  ["- 5", "", "-5"],
  ["1 ÷ 0 =", "1÷0", "Undefined"],
  ["1 ÷ 0 = 7", "", "7"],
  ["1 ÷ 0 = +", "1÷0", "Undefined"],
  ["1 2 + delete", "", "12"],
  ["1 2 + delete delete", "", "1"],
  ["1 2 + 3 = delete", "", "1"],
  ["1 2 + 3 = 4", "", "4"],
  ["1 2 + 3 = × 2 =", "15×2", "30"],
  ["2 + 3 = sign", "", "(-5)"],
  ["2 + 3 = %", "", "5%"],
  ["1 2 + 3 clear", "", "12+"],
  [". 1 + . 2 =", "0.1+0.2", "0.3"],
  [". 5 + . . 5 =", "0.5+0.5", "1"],
  ["0 0 0 5", "", "5"],
  ["1 . 5 0 + 1 =", "1.50+1", "2.5"],
  ["1 ÷ 3 =", "1÷3", "0.33333333"],
  ["2 ÷ 3 =", "2÷3", "0.66666667"],
  ["2 ÷ 3 × 3 =", "2÷3×3", "2"],
  ["1 2 3 4 5 6 7 × 1 0 0 0 =", "1,234,567×1,000", "1,234,567,000"],
  ["9 9 9 9 9 9 9 9 9 9 × 9 9 9 9 9 9 9 9 9 9 =", "9,999,999,999×9,999,999,999", "99,999,999,980,000,000,001"],
  ["1 ÷ 3 0 0 0 0 0 0 0 0 0 =", "1÷3,000,000,000", "3.33333333e-10"],
];
const scientific = [
  ["9 x² =", null, "81"],
  ["2 x³ + 1 =", null, "9"],
  ["2 xʸ 1 0 =", null, "1,024"],
  ["2 xʸ 3 xʸ 2 =", null, "512"],
  ["1 - 9 x² =", null, "-80"],
  ["2 eˣ =", null, "7.3890561"],
  ["2 10ˣ =", null, "100"],
  ["4 1/x =", "(1÷4)", "0.25"],
  ["9 ²√ =", "√(9)", "3"],
  ["²√ 1 6 =", "√(16)", "4"],
  ["8 ³√ =", null, "2"],
  ["8 ʸ√ 3 =", null, "2"],
  ["3 0 sin =", "sin(30)", "0.5"],
  ["sin 3 0 =", "sin(30)", "0.5"],
  ["9 0 tan =", "tan(90)", "Undefined"],
  ["Rad 1 sin =", "sin(1)", "0.84147098"],
  ["1 sinh =", "sinh(1)", "1.17520119"],
  ["1 0 0 log =", null, "2"],
  ["1 ln =", "ln(1)", "0"],
  ["5 x! =", "5!", "120"],
  ["5 x! x² =", null, "14,400"],
  ["π =", "π", "3.14159265"],
  ["2 π =", "2π", "6.28318531"],
  ["e =", null, "2.71828183"],
  ["( 2 + 3 ) × 4 =", "(2+3)×4", "20"],
  ["( 2 + 3 =", "(2+3)", "5"],
  ["2 + 9 ²√ =", "2+√(9)", "5"],
  ["9 ²√ delete", "", "√(9)"],
  ["9 ²√ delete delete", "", "√()"],
  ["9 ²√ delete delete delete", "", "0"],
  ["5 EE 3 + 1 =", "5e3+1", "5,001"],
  ["4 sign ²√ =", null, "Undefined"],
];

async function verify(page, engine) {
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await require("./drive-fixture.cjs")(page);
  await page.goto(url.href, { waitUntil: "domcontentloaded" });
  await require("./enter-desktop.cjs")(page);
  page.setDefaultTimeout(6000);
  await page.getByRole("button", { name: "Launch Calculator app" }).click();
  const win = page.locator('[data-window-id="calculator"]');
  await win.locator(".calculator").waitFor();
  await page.waitForTimeout(300);
  const button = name => win.getByRole("button", { name, exact: true });
  const value = () => win.locator(".calculator__value").innerText();
  const settled = () => page.waitForTimeout(350);
  const shot = async name => shots && page.screenshot({ path: `${shots}/${engine}-${name}.png` });
  const press = names => win.evaluate(async (root, names) => {
    for (const name of names) {
      const key = root.querySelector(`[data-key="${CSS.escape(name)}"]`);
      if (!key) throw Error(`no key ${name}`);
      key.click();
      await new Promise(done => setTimeout(done));
    }
    return [".calculator__history", ".calculator__value"].map(name => root.querySelector(name).textContent.trim());
  }, names);
  const reset = async () => {
    for (let i = 0; i < 30 && (await value()).trim() !== "0"; i++) await press(["clear"]);
    assert.equal((await value()).trim(), "0");
  };
  const table = async rows => {
    const wrong = [];
    for (const [keys, line, result] of rows) {
      await reset();
      const radians = keys.startsWith("Rad ");
      const [small, large] = await press(keys.split(" "));
      if (radians) await press(["Rad"]);
      if (large !== result || (line !== null && small !== line)) wrong.push(`${keys}: "${small}" / "${large}", Calculator shows "${line}" / "${result}"`);
    }
    assert.deepEqual(wrong, []);
  };
  await table(basic);
  console.log(`PASS ${basic.length} key sequences match Calculator in Basic`);

  // Keyboard, holding delete and its cancel.
  await reset();
  await page.keyboard.type("2+3*4");
  assert.equal(await value(), "2+3×4");
  await page.keyboard.press("Enter");
  assert.equal(await value(), "14");
  await page.keyboard.press("Enter");
  assert.equal(await value(), "56");
  await page.keyboard.press("Escape");
  await reset();
  await page.keyboard.type("12+34");
  await button("Delete").hover();
  await page.mouse.down();
  await page.waitForFunction(() => document.querySelector(".calculator__value").textContent === "0");
  await page.mouse.up();
  await page.keyboard.type("987");
  await button("Delete").hover();
  await page.mouse.down();
  await page.waitForTimeout(150);
  await page.mouse.move(5, 600);
  await page.waitForTimeout(600);
  await page.mouse.up();
  assert.equal(await value(), "987");
  console.log("PASS keyboard, Enter repeats, hold to clear and its cancel");

  // A long entry stays inside the window and shows its end.
  await reset();
  await page.keyboard.type("123456789*987654321+12345");
  const fit = await win.locator(".calculator__value").evaluate(el => {
    const box = el.getBoundingClientRect(), frame = el.closest(".app-window").getBoundingClientRect();
    return { left: box.left - frame.left, right: frame.right - box.right, end: el.scrollWidth - el.clientWidth - Math.abs(el.scrollLeft) };
  });
  assert.ok(fit.left >= 0 && fit.right >= 0 && fit.end <= 1, JSON.stringify(fit));

  // Windows of the real sizes. The left edge stays, history slides the keys to the right.
  await reset();
  await page.keyboard.type("12+3=");
  const before = await win.boundingBox();
  await button("History").click();
  await settled();
  let box = await win.boundingBox();
  assert.deepEqual([box.width, box.height, box.x], [460, 410, before.x]);
  const entry = win.locator(".calculator__sidebar").getByRole("button").filter({ hasText: "12+3" }).first();
  await reset();
  await entry.click();
  assert.equal(await value(), "15");
  await shot("history");
  await button("Calculator Mode").click();
  await shot("mode");
  await page.keyboard.press("Escape");
  assert.ok(await button("Calculator Mode").evaluate(el => el === document.activeElement));
  await button("Calculator Mode").click();
  await page.getByText("Scientific", { exact: true }).last().click();
  await settled();
  box = await win.boundingBox();
  assert.deepEqual([box.width, box.height], [904, 410]);
  assert.equal(await value(), "15");
  await button("History").click();
  await settled();
  assert.equal((await win.boundingBox()).width, 676);
  console.log("PASS history and Scientific open at the real sizes and keep the number");

  await table(scientific);
  console.log(`PASS ${scientific.length} key sequences match Calculator in Scientific`);
  await reset();
  await press(["5", "m+", "clear"]);
  await reset();
  assert.deepEqual(await press(["2", "×", "mr", "="]), ["2×5", "10"]);
  await reset();
  await press(["mc", "mr"]);
  assert.equal(await value(), "0");
  await press(["Rand"]);
  const random = Number(await value());
  assert.ok(random >= 0 && random < 1, String(random));
  await reset();
  await press(["2nd"]);
  await shot("second");
  const inverse = await win.evaluate(root => root.querySelector('[data-key="sin"]').textContent);
  assert.match(inverse, /sin.*1/);
  assert.equal((await press(["1", "sin", "="]))[1], "90");
  await press(["2nd"]);
  console.log("PASS memory, random number, second functions");

  // Whatever is typed, the page answers.
  const freeze = ["9 9 9 9 9 9 9 9 9 x! =", "9 xʸ 9 xʸ 9 xʸ 9 =", "1 EE 9 9 9 9 9 9 =", "1 7 0 x! x! ="];
  for (const keys of freeze) {
    await reset();
    const begin = Date.now();
    const [, large] = await press(keys.split(" "));
    assert.ok(Date.now() - begin < 1500, `${keys} took ${Date.now() - begin} ms`);
    assert.ok(large.length > 0 && large.length < 60, large);
  }
  await reset();
  await button("Calculator Mode").click();
  await page.getByText("Basic", { exact: true }).last().click();
  await settled();
  box = await win.boundingBox();
  assert.deepEqual([box.width, box.height], [232, 410]);
  assert.deepEqual(errors, []);
  console.log("PASS extreme input never freezes, Basic returns to its size");
}

(async () => {
  const engine = process.argv[3] === "webkit" ? "webkit" : "chromium";
  const browser = await (engine === "webkit" ? webkit : chromium).launch();
  try {
    await verify(await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: "no-preference", locale: "en-US" }), engine);
  } finally {
    await browser.close();
  }
})();
