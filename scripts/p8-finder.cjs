const { chromium, webkit } = require("playwright");
const assert = require("node:assert/strict");
const url = new URL(process.argv[2]);
assert.equal(url.hostname, "127.0.0.1");

async function verify(page) {
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await require("./drive-fixture.cjs")(page);
  await page.goto(url.href, { waitUntil: "domcontentloaded" });
  await require("./enter-desktop.cjs")(page);
  await page.getByRole("button", { name: "Launch Finder app" }).click();
  const finder = page.locator(".finder");
  const button = name => finder.getByRole("button", { name, exact: true });
  const rows = finder.getByRole("option");
  const names = locator => locator.evaluateAll(items => items.map(item => item.dataset.filename));
  const selected = () => names(finder.getByRole("option", { selected: true }));
  const key = k => page.keyboard.press(k);
  const dialog = finder.getByRole("dialog");
  await rows.first().click();
  const firstThree = (await names(rows)).slice(0, 3);
  await rows.nth(2).click({ modifiers: ["Shift"] });
  assert.deepEqual(await selected(), firstThree);
  await key("Shift+ArrowUp");
  assert.deepEqual(await selected(), firstThree.slice(0, 2));
  await key("Shift+ArrowDown");
  await button("Name").click();
  await button("Name").click();
  const sorted = await names(rows);
  const range = sorted.filter(name => firstThree.includes(name));
  assert.deepEqual(await selected(), range);
  await key("Space");
  const title = dialog.locator("header strong");
  assert.equal(await title.innerText(), firstThree[0]);
  const index = range.indexOf(firstThree[0]);
  await key(index ? "ArrowLeft" : "ArrowRight");
  assert.equal(await title.innerText(), range[index ? index - 1 : 1]);
  await button(index ? "Next file" : "Previous file").click();
  assert.equal(await title.innerText(), firstThree[0]);
  await key("Escape");
  assert.equal(await dialog.count(), 0);
  assert.deepEqual(await selected(), range);
  assert.equal(await page.evaluate(() => document.activeElement.dataset.filename), firstThree[2]);

  await rows.first().click({ button: "right" });
  await page.getByRole("menuitem", { name: "Quick Look" }).click();
  await dialog.waitFor();
  await key("Escape");
  assert.equal(await dialog.count(), 0);
  await finder.locator(".finder-tab-add").click();
  assert.deepEqual(await selected(), []);
  await finder.locator(".finder-sidebar-item").filter({ hasText: "Desktop" }).click();
  await finder.getByRole("option", { name: "Projects" }).click();
  await key("Enter");
  const folder = () => finder.locator(".finder-toolbar-title").innerText();
  await button("Back").click();
  assert.equal(await folder(), "Desktop");
  const search = finder.getByLabel("Search Finder");
  await search.fill("readme");
  assert.deepEqual(await names(rows), ["README.md"]);
  await rows.first().dblclick();
  assert.match(await dialog.innerText(), /Between Us/);
  await key("Escape");
  await button("Icons view").click();
  const tabs = finder.locator(".finder-tab");
  await tabs.first().click();
  assert.deepEqual(await names(rows), sorted);
  assert.deepEqual(await selected(), range);
  assert.equal(await search.inputValue(), "");
  assert.ok(await button("Back").isDisabled());
  await tabs.last().click();
  assert.equal(await search.inputValue(), "readme");
  assert.equal(await button("Icons view").getAttribute("aria-pressed"), "true");
  await button("Forward").click();
  assert.equal(await folder(), "Projects");
  await button("Columns view").click();
  await rows.first().click();
  assert.equal(await finder.locator(".finder-preview-title").innerText(), (await names(rows))[0]);
  await button("Quick Look").click();
  await button("Close Quick Look").click();
  assert.equal(await dialog.count(), 0);
  assert.deepEqual(errors, []);
  console.log("PASS range, sort, preview, Escape focus, tab history, search, icons, columns");
}

(async () => {
  const browser = await (process.argv[3] === "webkit" ? webkit : chromium).launch();
  try {
    await verify(await browser.newPage({ viewport: { width: 1440, height: 900 } }));
  } finally {
    await browser.close();
  }
})();
