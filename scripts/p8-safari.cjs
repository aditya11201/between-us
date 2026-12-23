const { chromium, webkit } = require("playwright");
const assert = require("node:assert/strict");
const url = new URL(process.argv[2]);
assert.equal(url.hostname, "127.0.0.1");
const sample = "https://aditya11201.github.io/unsent/?test=1#letter";

async function verify(page) {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("response", (r) => {
    if (r.status() >= 400) errors.push(r.status());
  });
  await page.route("https://aditya11201.github.io/**", (r) =>
    r.fulfill({ contentType: "text/html", body: "<p>Sample</p>" }),
  );
  await page.addInitScript(() => {
    window.sent = [];
    Object.defineProperties(navigator, {
      canShare: { configurable: true, value: () => true },
      share: {
        configurable: true,
        value: async (data) => {
          window.sent.push(data);
          throw new DOMException("test", window.denied ? "NotAllowedError" : "AbortError");
        },
      },
      clipboard: {
        configurable: true,
        value: {
          writeText: async (link) => {
            if (window.denied) throw new DOMException("test", "NotAllowedError");
            window.copied = link;
          },
        },
      },
    });
  });
  await page.goto(url.href, { waitUntil: "domcontentloaded" });
  await require("./enter-desktop.cjs")(page);
  await page.locator("[data-dock-app=safari]").click();
  const sf = page.locator(".sf");
  const button = (name) => sf.getByRole("button", { name, exact: true });
  const share = button("Share"),
    address = sf.locator("[aria-label=Address]"),
    panel = sf.locator(".sf-share__panel");
  const key = (k) => page.keyboard.press(k);
  const enter = async (value) => {
    await address.fill(value);
    await key("Enter");
  };
  const shot = async (name) => {
    if (process.env.P8_SHOTS) await sf.screenshot({ path: process.env.P8_SHOTS + "/" + name + ".png" });
  };
  await share.waitFor();
  await shot("start");
  assert.ok(await share.isDisabled());
  await sf.locator('.sf__toolbar-right [aria-label="New Tab"]').click();
  assert.ok(await address.evaluate((el) => el === document.activeElement));
  await enter("games");
  assert.ok(await share.isDisabled());
  await enter("https://example.org/");
  assert.ok(await share.isDisabled());
  await enter(sample);
  await address.fill("unfinished");
  await key("Escape");
  assert.equal(await address.inputValue(), sample);
  await share.click();
  await panel.waitFor();
  await panel.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
  await shot("share");
  await key("ArrowDown");
  assert.equal(await sf.locator(":focus").innerText(), "Copy Link");
  await key("Enter");
  await sf.getByText("Copied", { exact: true }).waitFor();
  assert.equal(await page.evaluate(() => window.copied), sample);
  await key("Escape");
  assert.ok(await share.evaluate((el) => el === document.activeElement));
  console.log("PASS start, internal, blocked, draft, keyboard copy and focus");
  await share.click();
  await button("Share…").click();
  await panel.waitFor({ state: "detached" });
  assert.deepEqual(await page.evaluate(() => window.sent), [{ url: sample }]);
  assert.ok(await share.evaluate((el) => el === document.activeElement));
  await page.evaluate(() => (window.denied = true));
  await share.click();
  await button("Share…").click();
  await sf.getByRole("alert").waitFor();
  await button("Copy Link").click();
  const manual = sf.locator('[aria-label="Link to copy"]');
  await manual.waitFor();
  assert.equal(await manual.evaluate((el) => el.value.slice(el.selectionStart, el.selectionEnd)), sample);
  await key("Escape");
  await page.evaluate(() => {
    Object.defineProperty(navigator, "share", { value: undefined });
    window.denied = false;
    window.copied = null;
  });
  await share.click();
  assert.equal(await button("Share…").count(), 0);
  await button("Copy Link").click();
  await sf.getByText("Copied", { exact: true }).waitFor();
  assert.equal(await page.evaluate(() => window.copied), sample);
  await key("Escape");
  await share.click();
  await button("Add Bookmark").click();
  assert.equal(await button("Bookmark").getAttribute("aria-pressed"), "true");
  console.log("PASS system cancellation, permission denial, manual copy, unavailable Web Share, bookmark");
  await share.click();
  await sf.getByRole("tab").first().click();
  assert.equal(await panel.count(), 0);
  assert.ok(await share.isDisabled());
  await sf.getByRole("tab").first().focus();
  await key("ArrowRight");
  assert.equal(await address.inputValue(), sample);
  await page.emulateMedia({ reducedMotion: "reduce", colorScheme: "light" });
  await share.click();
  assert.equal(await panel.evaluate((el) => getComputedStyle(el).animationName), "none");
  await address.click();
  assert.equal(await panel.count(), 0);
  assert.deepEqual(errors, []);
  console.log("PASS dismissal, tab switching and reduced motion");
}
(async () => {
  const browser = await (process.argv[3] === "webkit" ? webkit : chromium).launch();
  try {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 900 },
      reducedMotion: "no-preference",
    });
    page.setDefaultTimeout(60000);
    await verify(page);
  } finally {
    await browser.close();
  }
})();
