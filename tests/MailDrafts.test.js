import assert from "node:assert/strict";
import { after, test } from "node:test";
import { createServer } from "vite";
import { Window } from "happy-dom";

const window = new Window({ url: "http://localhost/" });
const { document } = window;
Object.assign(globalThis, { window, document, IS_REACT_ACT_ENVIRONMENT: true });
const { createElement: h, act } = await import("react");
const { createRoot } = await import("react-dom/client");
const vite = await createServer({
  server: { hmr: false, middlewareMode: true, ws: false },
  appType: "custom",
});
const { MailContent } = await vite.ssrLoadModule("/src/features/mail/MailContent.jsx");
const { WindowManagerProvider } = await vite.ssrLoadModule("/src/core/providers/index.js");
const root = createRoot(document.body.appendChild(document.createElement("div")));
const mount = () => act(() => root.render(h(WindowManagerProvider, null, h(MailContent))));
const click = node => act(() => node.click());
const find = selector => document.querySelector(selector);
const compose = () => click(find('[aria-label="Compose new message"]'));
const field = name => find(`[name="${name}"]`);
const fill = async (name, value) => {
  const input = field(name);
  const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), "value").set;
  setter.call(input, value);
  await act(() => input.dispatchEvent(new window.Event("input", { bubbles: true })));
};

after(async () => {
  await act(() => root.unmount());
  await vite.close();
  window.close();
});

test("restores edits and independently saved local Mail drafts after reopening", async () => {
  await mount();
  await compose();
  await fill("to", "one@example.com");
  await fill("subject", "First draft");
  await fill("body", "Local body");
  const save = find('.mail__compose button[type="submit"]');
  assert.equal(save.textContent, "Save Draft");
  await click(save);
  await compose();
  await fill("subject", "Second draft");
  await act(() => root.render(null));
  await mount();
  assert.equal(field("subject").value, "Second draft");
  await click(find('[title="Drafts"]'));
  await click(find('[role="option"][aria-label*="First draft"]'));
  assert.equal(field("to").value, "one@example.com");
  assert.equal(field("body").value, "Local body");
  assert.equal(field("subject").value, "First draft");
  assert.ok(find('[role="option"][aria-label*="Second draft"]'));
});

test("keeps Reply, Reply All and Forward drafts separate from each other", async () => {
  await mount();
  for (const action of ["Reply", "Reply all", "Forward"]) {
    await click(find('[title="Inbox"]'));
    await click(find('[role="option"]'));
    await click(find(`[aria-label="${action}"]`));
    await fill("body", action);
    await click(find('.mail__compose [type="submit"]'));
  }
  for (const action of ["Reply", "Reply All", "Forward"]) {
    const row = [...document.querySelectorAll('[role="option"]')].find(item =>
      item.querySelector(".mail__message-time").textContent === action);
    await click(row);
    assert.equal(field("body").value.toLowerCase(), action.toLowerCase());
    assert.equal(find(".mail__compose-heading h2").textContent, action);
  }
});

test("retains local edits in memory when browser storage is blocked", async () => {
  const descriptor = Object.getOwnPropertyDescriptor(window, "sessionStorage");
  Object.defineProperty(window, "sessionStorage", {
    configurable: true,
    get() { throw new Error("Blocked storage"); },
  });
  try {
    await mount();
    await compose();
    await fill("body", "only on this page");
    assert.match(find(".mail__save-status").textContent, /unavailable/i);
    await act(() => root.render(null));
    await mount();
    assert.equal(field("body").value, "only on this page");
  } finally {
    if (descriptor) Object.defineProperty(window, "sessionStorage", descriptor);
    else delete window.sessionStorage;
  }
});

test("compact Mail returns to the selected row and keeps a draft accessible", async () => {
  await act(() => root.render(null));
  const saved = globalThis.ResizeObserver;
  let resize;
  globalThis.ResizeObserver = class {
    constructor(callback) { resize = callback; }
    observe() {}
    disconnect() {}
  };
  try {
    await mount();
    await act(() => resize([{ contentRect: { width: 580 } }]));
    await click(find('[title="Inbox"]'));
    const row = find('[role="option"]');
    await click(row);
    assert.ok(find(".mail--reading"));
    await click(find('[aria-label="Back to messages"]'));
    assert.equal(find(".mail--reading"), null);
    assert.equal(row.getAttribute("aria-selected"), "true");
    await compose();
    await fill("subject", "Compact mode example");
    await click(find('[aria-label="Back to messages"]'));
    const savedDraft = find('[role="option"][aria-label*="Compact mode example"]');
    assert.equal(savedDraft.getAttribute("aria-selected"), "true");
    await click(savedDraft);
    assert.ok(find(".mail--reading"));
    assert.equal(field("subject").value, "Compact mode example");
  } finally {
    await act(() => root.render(null));
    globalThis.ResizeObserver = saved;
  }
});
