const { chromium } = require("playwright");
const assert = require("node:assert/strict");

async function verify(page) {
  const url = new URL(process.argv[2]);
  assert.ok(["localhost","127.0.0.1"].includes(url.hostname));
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", e => { if (e.type() === "error") errors.push(e.text().slice(0,100)); });
  await page.goto(url.href, {waitUntil:"domcontentloaded"});
  await require("./enter-desktop.cjs")(page);
  const find = s => page.locator(s);
  const button = name => page.getByRole("button", {name,exact:true});
  const click = name => button(name).click();
  const dock = button("Launch Calculator app");
  const art = dock.locator(".dock__art");
  const calc = find('[data-window-id="calculator"]');
  const value = find(".calculator__value");
  const key = k => page.keyboard.press(k);
  const settle = () => page.waitForFunction(() => !document.getAnimations().some(a =>
    a.playState === "running" && a.effect.target?.matches(".app-window, .dock, .dock__art, .dock-container")));
  const noMotion = async () => {
    await dock.hover();
    assert.equal(await art.evaluate(el => getComputedStyle(el).transform),"none");
    assert.equal(await calc.evaluate(el => getComputedStyle(el).transitionDuration),"0s");
  };
  await page.emulateMedia({reducedMotion:"no-preference"});
  await settle();
  const slot = await dock.boundingBox();
  await dock.hover();
  await dock.getByRole("tooltip").waitFor();
  await page.waitForFunction(() => document.querySelector('[data-dock-app=calculator] .dock__art').getBoundingClientRect().width > 50);
  assert.deepEqual(await dock.boundingBox(),slot);
  await dock.click();
  await value.waitFor();
  await page.mouse.move(1000,600);
  await settle();
  const box = await calc.boundingBox();
  const shadow = () => calc.evaluate(el => getComputedStyle(el).boxShadow);
  const active = await shadow();
  assert.notEqual(active,"none");
  await page.mouse.click(44,220);
  await settle();
  assert.notEqual(await shadow(),active);
  await dock.click();
  await page.mouse.move(900,500);
  await settle();
  await page.keyboard.type("12+3=");
  assert.equal(await value.innerText(),"15");
  await click("History");
  const entries = find(".calculator__sidebar").getByRole("button").filter({ hasText: "12+3" });
  await entries.first().click();
  assert.equal(await value.innerText(),"15");
  const mode = async name => {
    await click("Calculator Mode");
    await page.getByText(name, { exact: true }).last().click();
  };
  await mode("Scientific");
  await click("X Squared");
  await click("Equals");
  assert.equal(await value.innerText(),"225");
  assert.ok(await find(".calculator").evaluate(el => el.scrollHeight <= el.clientHeight));
  await entries.first().focus();
  await key("Escape");
  assert.ok(await button("History").evaluate(el => el === document.activeElement));
  assert.equal(await value.innerText(),"225");
  await click("Clear History");
  await page.getByText("No calculations yet").waitFor();
  await click("History");
  await mode("Basic");
  console.log("PASS fixed Dock hit target, hover, active/inactive shadow, history, scientific keys, Escape and focus");

  await click("Minimize Calculator");
  await calc.waitFor({state:"hidden"});
  const final = await calc.evaluate(el => {
    const r = el.getBoundingClientRect();
    return [r.x+r.width/2,r.y+r.height/2];
  });
  assert.ok(Math.abs(final[0]-slot.x-slot.width/2)<1);
  assert.ok(Math.abs(final[1]-slot.y-slot.height/2)<1);
  await dock.click();
  await settle();
  assert.deepEqual(await calc.boundingBox(),box);
  assert.equal(await value.innerText(),"225");
  await page.emulateMedia({reducedMotion:"reduce"});
  await noMotion();
  await page.emulateMedia({reducedMotion:"no-preference"});
  await click("Launch Settings app");
  const panel = label => find(".settings-sidebar").getByText(label,{exact:true}).click();
  await panel("Appearance");
  const motion = find('input[aria-label="Reduce Motion"]');
  await motion.locator("..").click();
  await panel("Accessibility");
  assert.ok(await motion.isChecked());
  await noMotion();
  await motion.locator("..").click();
  await panel("Appearance");
  assert.ok(!await motion.isChecked());
  console.log("PASS minimize ends on icon, restore returns bounds, OS and both in-app Reduce Motion switches");
  await page.emulateMedia({reducedMotion:"reduce"});
  await click("Launch Finder app");
  const finder = find('[data-window-id=finder]');
  const handle = finder.locator(".resize-handle");
  const corner = await handle.boundingBox();
  await page.mouse.move(corner.x+4,corner.y+4);
  await page.mouse.down();
  await page.mouse.move(corner.x-260,corner.y);
  await page.mouse.up();
  const toolbar = find(".finder-toolbar");
  await find(".finder-search-input").focus();
  assert.ok(await toolbar.evaluate(el => el.scrollWidth <= el.clientWidth));
  await page.mouse.click(40,160);
  await page.setViewportSize({width:812,height:375});
  assert.ok(await find(".dock-container").evaluate(el => {
    const rect = el.getBoundingClientRect();
    return rect.left >= 0 && rect.right <= innerWidth;
  }));
  assert.deepEqual(errors,[]);
  console.log("PASS Finder search at minimum width and landscape Dock, no browser errors");
}

(async () => {
  const browser = await chromium.launch({args:["--mute-audio"]});
  try {
    const page = await browser.newPage({viewport:{width:1440,height:900},reducedMotion:"reduce",locale:"id-ID"});
    await verify(page);
  } finally { await browser.close(); }
})();
