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
  await page.getByRole("button", { name: "Launch Mail app" }).click();
  const mail = page.locator(".mail");
  const button = name => mail.getByRole("button", { name, exact: true });
  const rows = mail.getByRole("listbox").getByRole("option");
  const first = rows.first();
  const color = name => mail.getByRole("menuitemradio", { name });
  const menu = mail.getByRole("menu", { name: "Flag", exact: true });
  const badge = mail.locator('[title="Flagged"] .mail__nav-count');
  const initial = Number(await badge.innerText());
  await first.click();
  await button("Flag message").click();
  assert.equal(await badge.innerText(), String(initial + 1));
  await button("Flag color").click();
  assert.equal(await color("Orange").getAttribute("aria-checked"), "true");
  await page.keyboard.press("Escape");
  assert.equal(await menu.count(), 0);
  await button("Flag color").click();
  await color("Blue").click();
  assert.equal(await first.getAttribute("aria-description"), "Blue flag");
  await rows.nth(1).click({ button: "right" });
  await color("Blue").click();
  assert.equal(await first.getAttribute("aria-selected"), "true");
  assert.ok(await rows.nth(1).evaluate(row => row.classList.contains("is-unread")));
  await mail.locator('[title="Flagged"]').click();
  const filter = mail.getByLabel("Filter by flag color");
  await filter.selectOption("Blue");
  assert.equal(await rows.count(), 2);
  await first.click();
  await button("Flag color").click();
  await color("Purple").click();
  assert.equal(await rows.count(), 1);
  assert.equal(await first.getAttribute("aria-selected"), "true");
  await first.click({ button: "right" });
  await mail.getByRole("menuitem", { name: "Clear Flag" }).click();
  assert.equal(await rows.count(), 0);
  assert.equal(await badge.innerText(), String(initial + 1));
  await filter.selectOption("Purple");
  await first.press("Shift+F10");
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  assert.equal(await rows.count(), 0);
  await filter.selectOption("");
  assert.equal(await rows.count(), initial);
  assert.equal(await badge.innerText(), String(initial));
  assert.deepEqual(errors, []);
  console.log("PASS flag toggle, menu, Escape, context target, unread state, filters, selection, keyboard and counts");
}

(async () => {
  const browser = await (process.argv[3] === "webkit" ? webkit : chromium).launch();
  try {
    await verify(await browser.newPage({ viewport: { width: 1440, height: 900 } }));
  } finally {
    await browser.close();
  }
})();
