const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const url = new URL(process.argv[2]);
assert.ok(["localhost","127.0.0.1"].includes(url.hostname));
const dir = process.argv[3];
fs.mkdirSync(dir, {recursive:true});

async function capture(browser, theme) {
  const page = await browser.newPage({
    viewport: {width:1440,height:900}, deviceScaleFactor:2,
    colorScheme:theme, locale:"id-ID", reducedMotion:"reduce"
  });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.addInitScript(mode => localStorage.setItem("theme", mode), theme);
  await page.goto(url.href, {waitUntil:"domcontentloaded"});
  await require("./enter-desktop.cjs")(page);
  const find = selector => page.locator(selector);
  const shot = (name, selector) => find(selector).first().screenshot({path:dir+"/"+theme+"-"+name+".png"});
  const launch = name => find('[aria-label="Launch '+name+' app"]').click();
  await find(".menuBar__controlCenterBtn").click();
  await find('.cc-panel [aria-label="Display brightness"]').press("End");
  await page.keyboard.press("Escape");
  await page.mouse.move(850,680);
  await page.waitForTimeout(400);
  await shot("dock",".dock-container");
  await shot("apple",".isApple");
  await launch("Calculator");
  await page.mouse.move(820,680);
  await find(".calculator").waitFor();
  await shot("calc",".calculator");
  const key = find(".calc__btn").nth(4);
  await key.hover();
  await shot("hover",".calculator");
  await page.mouse.down();
  await shot("pressed",".calculator");
  await page.mouse.up();
  await page.mouse.move(850,680);
  await page.keyboard.press("Tab");
  await shot("focus",".calculator");
  await launch("Finder");
  await find(".finder-toolbar").waitFor();
  await page.mouse.move(850,680);
  await shot("toolbar",".finder-toolbar");
  await find(".finder-traffic-light--close").click();
  await page.mouse.click(60,400);
  await shot("inactive",".calculator");
  assert.deepEqual(errors,[]);
  console.log("PASS screenshots", theme);
  await page.close();
}

(async () => {
  const browser = await chromium.launch({args:["--mute-audio"]});
  try {
    for (const theme of ["dark","light"]) await capture(browser,theme);
  } finally { await browser.close(); }
})();
