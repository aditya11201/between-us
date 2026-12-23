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
  await page.getByRole("button", { name: "Launch Terminal app" }).click();
  const win = page.locator('[data-window-id="terminal"]');
  const input = win.getByRole("textbox", { name: "Terminal command input" });
  const lines = win.locator(".terminal-output-line");
  const key = k => input.press(k);
  const run = async text => {
    await input.fill(text);
    await key("Enter");
  };
  await input.fill("draft");
  await key("ArrowUp");
  assert.equal(await input.inputValue(), "draft");
  await run("echo demo");
  assert.equal(await lines.last().innerText(), "demo");
  await run("not-a-command");
  assert.match(await lines.last().innerText(), /not-a-command: command not found/);
  await input.fill("echo draft");
  await key("ArrowUp");
  await key("ArrowUp");
  assert.equal(await input.inputValue(), "echo demo");
  await key("ArrowDown");
  await key("ArrowDown");
  assert.equal(await input.inputValue(), "echo draft");
  await key("Control+a");
  assert.equal(await input.evaluate(el => el.selectionStart), 0);
  await key("Control+e");
  await key("Shift+ArrowLeft");
  assert.equal(await win.locator(".terminal-caret").count(), 0);
  await key("ArrowRight");
  await key("Control+c");
  assert.equal(await input.inputValue(), "");
  assert.match(await lines.last().textContent(), /echo draft\^C$/);
  await run("clear");
  assert.equal(await lines.count(), 0);
  await key("ArrowUp");
  assert.equal(await input.inputValue(), "clear");
  await run("echo demo");
  const row = await lines.last().boundingBox();
  await page.mouse.move(row.x + 1, row.y + row.height / 2);
  await page.mouse.down();
  await page.mouse.move(row.x + 38, row.y + row.height / 2, { steps: 5 });
  await page.mouse.up();
  assert.equal(await page.evaluate(() => getSelection().toString().trim()), "demo");
  await input.click();
  const command = "echo " + "0123456789".repeat(9);
  await input.fill(command);
  const title = win.locator(".terminal-window-title");
  const initial = await title.innerText();
  const corner = await win.locator(".resize-handle").boundingBox();
  await page.mouse.move(corner.x + 4, corner.y + 4);
  await page.mouse.down();
  await page.mouse.move(corner.x - 125, corner.y + 4, { steps: 10 });
  await page.mouse.up();
  await page.waitForFunction(old => document.querySelector(".terminal-window-title").innerText !== old, initial);
  assert.equal(await input.inputValue(), command);
  const marker = await win.locator(".terminal-caret").boundingBox();
  const field = await input.boundingBox();
  assert.ok(marker.y > field.y && marker.x >= field.x && marker.x < field.x + field.width);
  await key("Enter");
  assert.equal(await lines.last().textContent(), command.slice(5));
  await input.fill("echo restored");
  const zoom = win.getByRole("button", { name: "Zoom Terminal window" });
  await zoom.click();
  await zoom.click();
  assert.ok(await input.evaluate(el => document.activeElement === el));
  await page.keyboard.press("Enter");
  assert.equal(await lines.last().textContent(), "restored");
  assert.deepEqual(errors, []);
  console.log("PASS local echo, unknown command, draft history, editing, interrupt, clear, selection, resize and Zoom focus");
}

(async () => {
  const browser = await (process.argv[3] === "webkit" ? webkit : chromium).launch();
  try {
    await verify(await browser.newPage({ viewport: { width: 1440, height: 900 } }));
  } finally {
    await browser.close();
  }
})();
