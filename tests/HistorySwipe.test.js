import test from "node:test";
import assert from "node:assert/strict";
import { setupHarness } from "./testUtils/harness.js";
import { useHistorySwipe } from "../src/core/hooks/useHistorySwipe.js";

test("trackpad history consumes a horizontal burst once and leaves native scrolling alone", async () => {
  const { browserWindow, document } = setupHarness();
  const { act, createElement } = await import("react");
  const { createRoot } = await import("react-dom/client");
  const mount = document.createElement("div");
  document.body.append(mount);
  const root = createRoot(mount);
  const actions = [];
  function History({ enabled, tab, folder }) {
    const ref = useHistorySwipe(enabled, tab, (direction) => actions.push([folder, direction]));
    return createElement("section", { ref }, createElement("input"));
  }
  const render = (enabled, tab, folder) =>
    act(() => root.render(createElement(History, { enabled, tab, folder })));
  function wheel(timeStamp, deltaX, props = {}, target = mount.firstChild) {
    const event = new Event("wheel", { bubbles: true, cancelable: true });
    Object.assign(event, { deltaX, deltaY: 0, deltaMode: 0, ...props });
    Object.defineProperty(event, "timeStamp", { value: timeStamp });
    target.dispatchEvent(event);
    return event.defaultPrevented;
  }

  try {
    await render(true, 1, "Downloads");
    assert.ok(wheel(0, -40));
    assert.deepEqual(actions, []);
    wheel(20, -60);
    await render(true, 1, "Applications");
    wheel(40, -180);
    assert.deepEqual(actions, [["Downloads", "back"]]);
    wheel(400, 100);
    assert.deepEqual(actions, [
      ["Downloads", "back"],
      ["Applications", "forward"],
    ]);
    assert.equal(wheel(700, 100, { deltaY: 200 }), false);
    assert.equal(wheel(710, 110), false);
    assert.equal(wheel(1000, 110, { ctrlKey: true }), false);
    assert.equal(wheel(1300, 110, {}, mount.querySelector("input")), false);
    const strip = document.createElement("div");
    strip.style.overflowX = "auto";
    Object.defineProperty(strip, "scrollWidth", { value: 500 });
    mount.firstChild.append(strip);
    assert.equal(wheel(1500, 110, {}, strip), false);
    mount.setAttribute("inert", "");
    assert.equal(wheel(1600, 110), false);
    mount.removeAttribute("inert");
    wheel(2000, 50);
    await render(true, 2);
    wheel(2020, 50);
    await render(false, 2);
    assert.equal(wheel(2400, -200), false);
    assert.deepEqual(actions, [
      ["Downloads", "back"],
      ["Applications", "forward"],
    ]);
  } finally {
    await act(() => root.unmount());
    await browserWindow.happyDOM.close();
  }
});
