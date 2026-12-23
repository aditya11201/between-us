const { chromium, webkit } = require("playwright");
const assert = require("node:assert/strict");
const url = new URL(process.argv[2]);
assert.equal(url.hostname, "127.0.0.1");

async function verify(page) {
  await require("./drive-fixture.cjs")(page);
  await page.goto(url.href, { waitUntil: "domcontentloaded" });
  await require("./enter-desktop.cjs")(page);
  const button = name => page.getByRole("button", { name, exact: true });
  const open = () => button("Launch Notes app").click();
  await open();
  const notes = page.locator(".notes");
  const zoom = () => notes.getByTitle("Zoom").click();
  const editor = notes.locator("textarea");
  const folders = notes.locator(".notes-folders");
  const search = notes.getByRole("searchbox");
  await button("Add Folder").click();
  const field = notes.getByLabel("Folder Name");
  await field.fill("Travel");
  await field.press("Enter");
  await folders.waitFor({ state: "hidden" });
  await button("New Note").click();
  const draft = "Itinerary\nKyoto";
  await editor.fill(draft);
  await zoom();
  await folders.waitFor();
  assert.equal(await notes.locator(".notes-folder.active span").innerText(), "Travel");
  const heading = await notes.locator(".notes-heading").boundingBox();
  const list = await notes.locator(".notes-sidebar").boundingBox();
  assert.ok(Math.abs(heading.x - list.x) < 1 && Math.abs(heading.width - list.width) < 1);
  await zoom();
  await folders.waitFor({ state: "hidden" });
  await search.fill("Kyoto");
  assert.equal(await notes.locator(".notes-item-title").innerText(), "Itinerary");
  await search.press("Escape");
  assert.equal(await search.inputValue(), "");
  await zoom();
  await folders.waitFor();
  assert.equal(await editor.inputValue(), draft);
  await notes.getByTitle("Close", { exact: true }).click();
  await notes.waitFor({ state: "hidden" });
  await open();
  assert.equal(await editor.inputValue(), draft);
  console.log("PASS folder, new note, resize, search, Escape and reopen");
}

(async () => {
  const browser = await (process.argv[3] === "webkit" ? webkit : chromium).launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
    page.setDefaultTimeout(120000);
    await verify(page);
  } finally {
    await browser.close();
  }
})();
