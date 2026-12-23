import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "vite";

test("MiniPlayer drags independently and restores the previous Music layout", async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: "custom" });
  try {
    const { windowReducer } = await vite.ssrLoadModule("/src/core/providers/WindowManagerProvider.jsx");
    const { fitWindow } = await vite.ssrLoadModule("/src/windows/AppWindow/windowGeometry.js");
    const viewport = { width: 1440, height: 900 };
    for (const layout of [undefined, "right", "full"]) {
      const win = { id: "music", x: 102, y: 96, width: 800, height: 580, layout, isMaximized: Boolean(layout) };
      const initial = fitWindow(win, viewport);
      const mini = windowReducer({ windows: [win] }, { type: "LAYOUT", payload: { appId: "music", layout: "mini" } });
      const moved = windowReducer(mini, { type: "UPDATE_RECT", payload: { appId: "music", rect: { x: 820, y: 600 } } });
      const rect = fitWindow(moved.windows[0], viewport);
      assert.deepEqual([rect.x, rect.y, rect.width, rect.height], [820, 600, 420, 92]);
      const restored = windowReducer(moved, { type: "LAYOUT", payload: { appId: "music", layout: null } });
      assert.deepEqual(fitWindow(restored.windows[0], viewport), initial);
    }
  } finally {
    await vite.close();
  }
});
