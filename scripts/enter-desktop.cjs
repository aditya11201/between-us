// Drive the same chat, startup and demo login that visitors see.
module.exports = async function enterDesktop(page, duringBoot) {
  const { DEMO_LOGIN_PASSWORD } = await import("../src/ui/LockScreen/loginLock.js");
  await page.getByRole("button", {name:/Can I open it/}).click({timeout:60000});
  await page.locator(".intro-chat__enter").click();
  await page.locator(".boot-logo--show").waitFor();
  await duringBoot?.();
  await page.locator(".lock-screen").click({position:{x:200,y:200}});
  await page.locator("#password").fill(DEMO_LOGIN_PASSWORD);
  await page.locator("#password").press("Enter");
  await page.locator(".desktop:not([inert])").waitFor();
};
