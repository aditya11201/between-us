import assert from "node:assert/strict";
import { after, afterEach, before, test } from "node:test";
import { createServer } from "vite";
import { setupHarness, unmountMount } from "./testUtils/harness.js";
import { createDom } from "./testUtils/dom.js";

const { browserWindow, document, projectRoot } = setupHarness();
const mountedRoots = [];

let vite;
let React;
let act;
let createRoot;
let CalculatorContent;
let WindowContext;
let dom;

async function renderCalculator(props) {
  const desktop = document.createElement("div");
  desktop.className = "desktop";
  document.body.append(desktop);
  const container = document.createElement("div");
  container.className = "app-window";
  desktop.append(container);
  const mount = { container, root: createRoot(container) };
  mountedRoots.push(mount);
  const render = isActive => act(async () => mount.root.render(
    React.createElement(WindowContext.Provider, { value: { isActive } },
      React.createElement(CalculatorContent, props)),
  ));
  await render(true);
  const find = selector => container.querySelector(selector);
  return {
    render, find,
    key: name => find(`[data-key="${name}"]`),
    value: () => find(".calculator__value").textContent,
    line: () => find(".calculator__history").textContent,
    tool: name => find(`[aria-label="${name}"]`),
    type: async keys => { for (const key of keys) await press(container, key); },
  };
}

function press(target, key) {
  return act(async () => dom.dispatch(target, "keydown", { key }));
}

function pointer(target, type) {
  return act(async () => target.dispatchEvent(new browserWindow.PointerEvent(type, { bubbles: true, button: 0, isPrimary: true })));
}

const wait = ms => act(async () => new Promise(resolve => setTimeout(resolve, ms)));
const menuItem = name => [...document.querySelectorAll("[role=menuitem]")].find(item => item.textContent === name);

before(async () => {
  vite = await createServer({
    configFile: `${projectRoot}vite.config.js`,
    server: { hmr: false, middlewareMode: true, ws: false },
    appType: "custom",
  });
  ({ default: React } = await import("react"));
  ({ act } = React);
  ({ createRoot } = await import("react-dom/client"));
  ({ CalculatorContent } = await vite.ssrLoadModule("/src/features/calculator/CalculatorContent.jsx"));
  ({ WindowContext } = await vite.ssrLoadModule("/src/windows/index.js"));
  dom = createDom(act, browserWindow, document);
});

afterEach(async () => {
  for (const mount of mountedRoots.splice(0)) await unmountMount(act, mount);
  document.body.replaceChildren();
});

after(async () => {
  await vite.close();
  browserWindow.close();
});

test("the keyboard types a whole expression and Enter repeats the last operation", async () => {
  const calculator = await renderCalculator();
  await calculator.type("(2+3)*4");
  assert.equal(calculator.value(), "(2+3)×4");
  assert.equal(calculator.line(), "");
  await calculator.type(["Enter"]);
  assert.equal(calculator.line(), "(2+3)×4");
  assert.equal(calculator.value(), "20");
  await calculator.type("=");
  assert.equal(calculator.line(), "20×4");
  assert.equal(calculator.value(), "80");
  await calculator.type(["Escape", ..."2^10="]);
  assert.equal(calculator.find(".calculator__history sup").textContent, "10");
  assert.equal(calculator.value().replace(/\D/g, ""), "1024");
  await calculator.type("50%=");
  assert.equal(Number(calculator.value().replace(",", ".")), 0.5);
});

test("the clear key reads C while an entry can be taken back, and AC otherwise", async () => {
  const calculator = await renderCalculator();
  const clear = calculator.key("clear");
  assert.equal(clear.textContent, "AC");
  assert.equal(clear.getAttribute("aria-label"), "All Clear");
  await calculator.type("12+3");
  assert.equal(clear.textContent, "C");
  assert.equal(clear.getAttribute("aria-label"), "Clear");
  await dom.click(clear);
  assert.equal(calculator.value(), "12+");
  assert.equal(clear.textContent, "AC");
  await calculator.type(["Escape"]);
  assert.equal(calculator.value(), "0");
});

test("Delete goes back one key, holding it clears, and leaving the key or the window cancels", async () => {
  const calculator = await renderCalculator();
  const key = calculator.key("delete");
  await calculator.type("12+3");
  await dom.click(key);
  assert.equal(calculator.value(), "12+");
  for (const cancel of [
    () => pointer(key, "pointerup"),
    () => pointer(key, "pointercancel"),
    () => act(async () => browserWindow.dispatchEvent(new browserWindow.Event("blur"))),
    () => act(async () => browserWindow.dispatchEvent(new browserWindow.Event("between-us:lock"))),
    () => calculator.render(false),
  ]) {
    await pointer(key, "pointerdown");
    await cancel();
  }
  await wait(560);
  assert.equal(calculator.value(), "12+");
  await calculator.render(true);
  await pointer(key, "pointerdown");
  await wait(560);
  await pointer(key, "pointerup");
  await dom.click(key);
  assert.equal(calculator.value(), "0");
});

test("a History entry puts its result back, Clear History empties the panel, Escape keeps the sum", async () => {
  const calculator = await renderCalculator();
  const history = calculator.tool("History");
  await dom.click(history);
  assert.match(calculator.find(".calculator__sidebar").textContent, /No calculations yet/);
  await calculator.type("12+3=1+1=7*");
  const entries = calculator.find(".calculator__sidebar").querySelectorAll(".calculator__entry");
  assert.deepEqual([...entries].map(entry => entry.textContent), ["1+12", "12+315"]);
  entries[1].focus();
  await press(entries[1], "Escape");
  assert.equal(document.activeElement, history);
  assert.equal(calculator.value(), "7×");
  await dom.click(entries[1]);
  assert.equal(calculator.value(), "15");
  await calculator.type("*2=");
  assert.equal(calculator.value(), "30");
  await dom.click([...calculator.find(".calculator__sidebar").querySelectorAll("button")].at(-1));
  assert.match(calculator.find(".calculator__sidebar").textContent, /No calculations yet/);
  assert.ok(calculator.find(".calculator").contains(document.activeElement));
  await dom.click(history);
  assert.equal(calculator.find(".calculator__sidebar"), null);
});

test("the mode menu and History tell the window how wide it is", async () => {
  const rects = [];
  const onResize = rect => rects.push(rect);
  const calculator = await renderCalculator({ onResize });
  const mode = calculator.tool("Calculator Mode");
  await dom.click(mode);
  assert.ok(menuItem("Basic").querySelector(".calculator__check svg"));
  assert.equal(menuItem("Scientific").querySelector(".calculator__check svg"), null);
  await dom.click(menuItem("Scientific"));
  assert.equal(document.querySelector("[role=menu]"), null);
  assert.equal(document.activeElement, mode);
  assert.equal(calculator.find(".calculator__buttons").querySelectorAll("button").length, 50);
  await dom.click(calculator.tool("History"));
  await dom.click(mode);
  await press(menuItem("Basic"), "Escape");
  assert.equal(document.activeElement, mode);
  assert.ok(calculator.key("sin"));
  await dom.click(mode);
  await dom.click(menuItem("Basic"));
  await dom.click(calculator.tool("History"));
  assert.deepEqual(rects, [232, 676, 904, 460, 232].map(width => ({ width })));
});

test("the window takes the reported width and keeps its height and left edge", async () => {
  const { fitWindow } = await vite.ssrLoadModule("/src/windows/AppWindow/windowGeometry.js");
  const { getInitialWindowBounds } = await vite.ssrLoadModule("/src/core/constants/positions.jsx");
  const { x, y, w, h } = getInitialWindowBounds("calculator", 1440, 900);
  assert.deepEqual([w, h], [232, 410]);
  for (const width of [232, 676, 460, 904]) {
    const win = fitWindow({ id: "calculator", x: 100, y, width, height: 999 }, { width: 1440, height: 900 });
    assert.deepEqual([win.x, win.width, win.height], [100, width, 410]);
  }
  assert.equal(x, 604);
});

test("the function keys show their second function, memory and angle unit", async () => {
  const calculator = await renderCalculator();
  await dom.click(calculator.tool("Calculator Mode"));
  await dom.click(menuItem("Scientific"));
  const tap = async (...names) => { for (const name of names) await dom.click(calculator.key(name)); };
  await tap("2nd");
  assert.equal(calculator.key("2nd").getAttribute("aria-pressed"), "true");
  assert.equal(calculator.key("sin").textContent, "sin-1");
  assert.equal(calculator.key("sin").getAttribute("aria-label"), "Inverse Sine");
  await tap("2nd", "Rad", "1", "sin", "=");
  assert.equal(calculator.key("Rad").textContent, "Deg");
  assert.equal(calculator.find(".calculator__angle").textContent, "Rad");
  assert.match(calculator.value(), /^0.84147098$/);
  await tap("clear", "5", "m+");
  assert.ok(calculator.key("mr").classList.contains("calc__btn--active"));
  await tap("clear", "mr", "x!", "=");
  assert.equal(calculator.value(), "120");
});
