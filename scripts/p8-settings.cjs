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
  const launch = () => page.getByRole("button", { name: "Launch Settings app" }).click();
  const settings = page.locator(".settings-container");
  const button = name => settings.getByRole("button", { name, exact: true });
  const tab = name => settings.getByRole("tab", { name, exact: true });
  const panel = name => settings.getByRole("tabpanel", { name, exact: true }).waitFor();
  const size = settings.getByLabel("Dock size");
  const search = settings.getByLabel("Search settings");
  const dockSize = () => page.locator(".dock-container").evaluate(el => el.style.getPropertyValue("--dock-size"));
  await launch();
  await panel("General");
  assert.ok(await button("Back").isDisabled());
  await button("Storage").click();
  await panel("Storage");
  await settings.getByText("Macintosh HD").waitFor();
  await settings.locator(".settings-content").hover();
  await page.mouse.wheel(-110, 0);
  await panel("General");
  await tab("General").press("Control+BracketRight");
  await panel("Storage");
  await button("Back").click();
  await button("Language & Region").click();
  assert.ok(await button("Forward").isDisabled());
  await settings.getByLabel("Language", { exact: true }).selectOption("id");
  await button("Back").click();
  await button("Forward").click();
  assert.equal(await settings.getByLabel("Language", { exact: true }).inputValue(), "id");
  await tab("General").press("Control+f");
  assert.ok(await search.evaluate(input => document.activeElement === input));
  await search.fill("unknown panel");
  await settings.getByText("No results").waitFor();
  await search.press("Escape");
  assert.equal(await search.inputValue(), "");
  await search.fill("dark");
  await search.press("Enter");
  await panel("Appearance");
  assert.equal(await search.inputValue(), "");
  await button("Light").click();
  await page.locator("html.light-theme").waitFor({ state: "attached" });
  await tab("Desktop & Dock").click();
  await size.press("End");
  assert.equal(await dockSize(), "68px");
  await size.press("ArrowLeft");
  assert.equal(await dockSize(), "67px");
  await button("Back").click();
  await panel("Appearance");
  await tab("General").click();
  assert.ok(await button("Forward").isDisabled());
  await page.reload({ waitUntil: "domcontentloaded" });
  await require("./enter-desktop.cjs")(page);
  assert.equal(await dockSize(), "67px");
  await page.locator("html.light-theme").waitFor({ state: "attached" });
  await launch();
  await tab("Appearance").click();
  assert.equal(await button("Light").getAttribute("aria-pressed"), "true");
  await tab("Desktop & Dock").click();
  assert.equal(await size.inputValue(), "67");
  await tab("General").click();
  await button("Language & Region").click();
  assert.equal(await settings.getByLabel("Language", { exact: true }).inputValue(), "id");
  assert.deepEqual(errors, []);
  console.log("PASS Settings history, branching, search, theme, Dock size and regional preferences after reload");
}

(async () => {
  const browser = await (process.argv[3] === "webkit" ? webkit : chromium).launch();
  try {
    await verify(await browser.newPage({ viewport: { width: 1440, height: 900 } }));
  } finally {
    await browser.close();
  }
})();
