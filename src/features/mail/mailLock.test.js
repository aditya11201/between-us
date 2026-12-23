import { after, afterEach, before, test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "vite";
import { Window } from "happy-dom";
import { encryptMailJson } from "../../../scripts/encrypt-mail.mjs";
import { formatMessageDetailTime, loadSentMessages } from "./mailModel.js";
import { getLockedMailState } from "./mailLock.js";

const TEST_MAIL_PASSWORD = "test-mail-pass";
const TEST_IMPORTANT_MESSAGES = [
  {
    id: "test-important-message",
    mailbox: "important",
    category: "primary",
    sender: "Test Sender",
    senderEmail: "test@example.com",
    time: "Today",
    subject: "A Test Subject for Important",
    preview: "A test preview for the Important mailbox.",
    body: "This is a synthetic test message body.",
    to: "someone@example.com",
    toName: "Someone",
    unread: true,
    flagged: false,
  },
];

const projectRoot = new URL("../../../", import.meta.url).pathname;
const browserWindow = new Window({ url: "http://localhost/" });
const { document } = browserWindow;

Object.assign(globalThis, {
  window: browserWindow,
  document,
  Element: browserWindow.Element,
  HTMLElement: browserWindow.HTMLElement,
  Event: browserWindow.Event,
  KeyboardEvent: browserWindow.KeyboardEvent,
  MouseEvent: browserWindow.MouseEvent,
  requestAnimationFrame: (callback) => setTimeout(callback, 0),
  cancelAnimationFrame: (id) => clearTimeout(id),
  IS_REACT_ACT_ENVIRONMENT: true,
});

let vite;
let React;
let act;
let createRoot;
let MailContent;
let WindowContext;
let WindowManagerProvider;
let useWindowManager;
const mountedRoots = [];

function queryByRole(container, role, { name } = {}) {
  return [...container.querySelectorAll("*")].find((element) => {
    const hasRole = element.getAttribute("role") === role
      || (role === "button" && element.tagName === "BUTTON");
    if (!hasRole) return false;
    if (name === undefined) return true;
    const accessibleName = element.getAttribute("aria-label") || element.textContent.trim();
    return typeof name === "function" ? name(accessibleName) : name instanceof RegExp
      ? name.test(accessibleName)
      : accessibleName === name;
  }) || null;
}

function getByRole(container, role, options) {
  const element = queryByRole(container, role, options);
  assert.ok(element, `Expected ${role} to be present`);
  return element;
}

function queryByText(container, text) {
  return [...container.querySelectorAll("*")].find((element) => element.textContent === text) || null;
}

function getByText(container, text) {
  const element = queryByText(container, text);
  assert.ok(element, `Expected text ${text} to be present`);
  return element;
}

function getByLabelText(container, text) {
  const label = [...container.querySelectorAll("label")]
    .find((element) => element.textContent.trim() === text);
  assert.ok(label, `Expected label ${text} to be present`);
  const input = container.querySelector(`#${label.htmlFor}`);
  assert.ok(input, `Expected control for ${text} to be present`);
  return input;
}

async function click(element) {
  await act(async () => {
    element.dispatchEvent(new browserWindow.MouseEvent("click", { bubbles: true }));
  });
}

async function fill(input, value) {
  const prototype = input instanceof browserWindow.HTMLTextAreaElement
    ? browserWindow.HTMLTextAreaElement.prototype
    : browserWindow.HTMLInputElement.prototype;
  const setInputValue = Object.getOwnPropertyDescriptor(prototype, "value").set;
  await act(async () => {
    setInputValue.call(input, value);
    input.dispatchEvent(new browserWindow.Event("input", { bubbles: true }));
    input.dispatchEvent(new browserWindow.Event("change", { bubbles: true }));
  });
}

async function pressEscape() {
  await act(async () => {
    document.dispatchEvent(new browserWindow.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  });
}

async function renderMail({ onClose, onMinimize, active = false, openApp } = {}) {
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  const callbacks = { close: 0, minimize: 0 };
  let manager;
  function ManagerProbe() {
    manager = useWindowManager();
    return null;
  }
  const mount = { container, root, callbacks, getManager: () => manager };
  mountedRoots.push(mount);

  await act(async () => {
    root.render(
      React.createElement(
        WindowManagerProvider,
        null,
        React.createElement(ManagerProbe),
        React.createElement(
          WindowContext.Provider,
          { value: { onTitlePointerDown() {} } },
          React.createElement(MailContent, {
            onClose: () => {
              callbacks.close += 1;
              onClose?.();
            },
            onMinimize: () => {
              callbacks.minimize += 1;
              onMinimize?.();
            },
            onMaximize() {},
            openApp,
          }),
        ),
      ),
    );
  });

  if (active && manager) {
    await act(async () => {
      manager.openApp("mail");
    });
  }

  return mount;
}

async function settle() {
  // PBKDF2 + GCM resolve on the libuv thread pool; give the async chain a beat.
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 50));
  });
}

async function unlockImportant(mount) {
  await click(getByRole(mount.container, "button", { name: /^Important/ }));
  await fill(getByLabelText(mount.container, "Mail password"), TEST_MAIL_PASSWORD);
  await click(getByRole(mount.container, "button", { name: "Unlock Important" }));
  await settle();
}

async function unmount(mount) {
  await act(async () => mount.root.unmount());
  mount.container.remove();
  const index = mountedRoots.indexOf(mount);
  if (index >= 0) mountedRoots.splice(index, 1);
}

before(async () => {
  vite = await createServer({
    configFile: `${projectRoot}vite.config.js`,
    server: { hmr: false, middlewareMode: true, ws: false },
    appType: "custom",
  });
  ({ default: React } = await import("react"));
  ({ act } = React);
  ({ createRoot } = await import("react-dom/client"));
  ({ MailContent } = await vite.ssrLoadModule("/src/features/mail/MailContent.jsx"));
  ({ WindowContext } = await vite.ssrLoadModule("/src/windows/index.js"));
  ({ WindowManagerProvider, useWindowManager } = await vite.ssrLoadModule("/src/core/providers/WindowManagerProvider.jsx"));
  const testEnvelope = await encryptMailJson(TEST_IMPORTANT_MESSAGES, TEST_MAIL_PASSWORD, 1000);
  globalThis.fetch = async () => ({
    ok: true,
    status: 200,
    json: async () => testEnvelope,
  });
});

afterEach(async () => {
  for (const mount of mountedRoots.splice(0)) await unmount(mount);
  document.body.replaceChildren();
  browserWindow.localStorage.clear();
});

after(async () => {
  await vite.close();
  browserWindow.close();
});

test("locked Important view hides protected content and exposes a labelled form", async () => {
  const mount = await renderMail();
  await click(getByRole(mount.container, "button", { name: /^Important/ }));

  assert.equal(getByRole(mount.container, "dialog").getAttribute("aria-modal"), "true");
  assert.equal(getByLabelText(mount.container, "Mail password").getAttribute("type"), "password");
  assert.equal(queryByText(mount.container, "A test preview for the Important mailbox."), null);
  assert.equal(queryByText(mount.container, "A Test Subject for Important"), null);
});

test("Favorites and account Inbox shortcuts show the same unified mailbox", async () => {
  const mount = await renderMail();
  const inboxInGroup = (label) => {
    const group = [...mount.container.querySelectorAll(".mail__group")]
      .find((section) => section.querySelector(".mail__group-label")?.textContent === label);
    assert.ok(group, `Expected ${label} group`);
    const button = [...group.querySelectorAll(".mail__nav-item")]
      .find((item) => item.querySelector(".mail__nav-label")?.textContent === "Inbox");
    assert.ok(button, `Expected Inbox in ${label}`);
    return button;
  };
  const favoritesInbox = inboxInGroup("Favorites");
  const accountInbox = inboxInGroup("Mail Account");
  const visibleMessageIds = () => [...mount.container.querySelectorAll(".mail__message")]
    .map((message) => message.dataset.messageId);

  await click(favoritesInbox);
  const favoritesMessageIds = visibleMessageIds();
  const favoritesCount = favoritesInbox.querySelector(".mail__nav-count")?.textContent;
  await click(accountInbox);

  assert.deepEqual(visibleMessageIds(), favoritesMessageIds);
  assert.ok(favoritesMessageIds.includes("happy-one-year-anniversary"));
  assert.ok(favoritesMessageIds.includes("favorite-stranger-first-times"));
  assert.ok(favoritesMessageIds.includes("message-for-you"));
  assert.equal(favoritesCount, "9");
  assert.equal(accountInbox.querySelector(".mail__nav-count")?.textContent, "9");
  assert.equal(favoritesInbox.getAttribute("aria-current"), "page");
  assert.equal(accountInbox.getAttribute("aria-current"), "page");
});

test("message keeps the photo attachment without a voice player", async () => {
  const mount = await renderMail();
  await click(getByRole(mount.container, "option", {
    name: "user11201: Always Happies",
  }));

  const image = mount.container.querySelector(".mail__reader-image");
  assert.ok(image);
  assert.equal(image.alt, "Person holding a green dinosaur plush.");
  assert.equal(mount.container.querySelector("audio"), null);
});

test("saves composed mail to Sent with a persistent local timestamp", async () => {
  browserWindow.localStorage.clear();
  const startedAt = Date.now();
  let mount = await renderMail();

  await click(getByRole(mount.container, "button", { name: "Compose new message" }));
  await fill(getByLabelText(mount.container, "To"), "friend@example.com");
  await fill(getByLabelText(mount.container, "Subject"), "Local timestamp check");
  await fill(getByLabelText(mount.container, "Message"), "Created from the composer.");
  await click(getByRole(mount.container, "button", { name: "Save to Sent" }));

  const savedMessage = loadSentMessages(browserWindow.localStorage)[0];
  assert.ok(savedMessage);
  assert.ok(Date.parse(savedMessage.sentAt) >= startedAt);
  assert.ok(Date.parse(savedMessage.sentAt) <= Date.now());
  assert.equal(savedMessage.senderEmail, "user11201@gmail.com");
  assert.equal(savedMessage.to, "friend@example.com");
  assert.equal(savedMessage.body, "Created from the composer.");
  getByRole(mount.container, "option", {
    name: "user11201@gmail.com: Local timestamp check",
  });
  getByText(mount.container, formatMessageDetailTime(savedMessage));

  await unmount(mount);
  mount = await renderMail();
  await click(getByRole(mount.container, "button", { name: /^Sent/ }));
  await click(getByRole(mount.container, "option", {
    name: "user11201@gmail.com: Local timestamp check",
  }));
  getByText(mount.container, "Created from the composer.");
  getByText(mount.container, formatMessageDetailTime(savedMessage));
});

test("masks only the locked Important mailbox count", async () => {
  const mount = await renderMail();
  const getMailboxCountText = (label) => {
    const item = [...mount.container.querySelectorAll(".mail__nav-item")]
      .find((candidate) => candidate.querySelector(".mail__nav-label")?.textContent === label);
    return item?.querySelector(".mail__nav-count")?.textContent ?? null;
  };

  assert.equal(getMailboxCountText("Important"), null);
  assert.equal(getMailboxCountText("Inbox"), "9");
  assert.equal(getMailboxCountText("Flagged"), "1");

  await unlockImportant(mount);
  assert.equal(getMailboxCountText("Important"), "1");
});

test("cancelling the unlock dialog closes it and keeps the user outside Important", async () => {
  const mount = await renderMail();
  await click(getByRole(mount.container, "button", { name: /^Important/ }));
  assert.ok(queryByRole(mount.container, "dialog"));

  await click(getByRole(mount.container, "button", { name: "Cancel" }));
  assert.equal(queryByRole(mount.container, "dialog"), null);
  assert.equal(queryByText(mount.container, "A test preview for the Important mailbox."), null);
  assert.equal(queryByText(mount.container, "A Test Subject for Important"), null);
});

test("Escape key dismisses the unlock dialog in an unmaximized active Mail window", async () => {
  const mount = await renderMail({ active: true });
  await click(getByRole(mount.container, "button", { name: /^Important/ }));
  assert.ok(queryByRole(mount.container, "dialog"));

  await pressEscape();

  assert.equal(queryByRole(mount.container, "dialog"), null);
  assert.equal(queryByText(mount.container, "A test preview for the Important mailbox."), null);
  assert.equal(queryByText(mount.container, "A Test Subject for Important"), null);
});

test("minimizing Mail clears a pending Important unlock dialog", async () => {
  const mount = await renderMail();

  await click(getByRole(mount.container, "button", { name: /^Important/ }));
  await fill(getByLabelText(mount.container, "Mail password"), "wrong-password");
  await click(getByRole(mount.container, "button", { name: "Unlock Important" }));
  await settle();
  assert.ok(getByRole(mount.container, "alert"));

  await click(getByRole(mount.container, "button", { name: "Minimize Mail window" }));

  assert.equal(queryByRole(mount.container, "dialog"), null);
  await click(getByRole(mount.container, "button", { name: /^Important/ }));
  assert.equal(getByLabelText(mount.container, "Mail password").value, "");
  assert.equal(queryByRole(mount.container, "alert"), null);
});

test("Important is locked until the exact password is submitted", async () => {
  const mount = await renderMail();

  await click(getByRole(mount.container, "button", { name: /^Important/ }));
  assert.equal(getByRole(mount.container, "dialog").hidden, false);
  assert.equal(queryByText(mount.container, "A Test Subject for Important"), null);

  await fill(getByLabelText(mount.container, "Mail password"), "wrong-password");
  await click(getByRole(mount.container, "button", { name: "Unlock Important" }));
  await settle();
  assert.match(getByRole(mount.container, "alert").textContent, /incorrect password/i);
  assert.equal(queryByText(mount.container, "A Test Subject for Important"), null);

  await fill(getByLabelText(mount.container, "Mail password"), TEST_MAIL_PASSWORD);
  await click(getByRole(mount.container, "button", { name: "Unlock Important" }));
  await settle();
  assert.equal(queryByRole(mount.container, "dialog"), null);
  assert.ok(getByText(mount.container, "A Test Subject for Important"));
});

test("leaving Important relocks it before it can be selected again", async () => {
  const mount = await renderMail();
  await unlockImportant(mount);

  await click(getByRole(mount.container, "button", { name: /^Inbox/ }));
  await click(getByRole(mount.container, "button", { name: /^Important/ }));

  assert.ok(queryByRole(mount.container, "dialog"));
  assert.equal(queryByText(mount.container, "A Test Subject for Important"), null);
});

test("explicit lock resets Important access and its selected message", async () => {
  const mount = await renderMail();
  await unlockImportant(mount);

  await click(getByRole(mount.container, "option", { name: /A Test Subject for Important/i }));
  await click(getByRole(mount.container, "button", { name: "Lock Important mailbox" }));

  assert.equal(queryByText(mount.container, "A Test Subject for Important"), null);
  await click(getByRole(mount.container, "button", { name: /^Important/ }));
  assert.ok(queryByRole(mount.container, "dialog"));
});

test("a protected forward stays out of session drafts and clears on desktop lock", async () => {
  const mount = await renderMail();
  await unlockImportant(mount);
  await click(getByRole(mount.container, "option", { name: /A Test Subject for Important/i }));
  await click(getByRole(mount.container, "button", { name: "Forward" }));
  assert.match(getByLabelText(mount.container, "Subject").value, /A Test Subject for Important/);
  assert.doesNotMatch(browserWindow.sessionStorage.getItem("between-us.mail.drafts.v1") || "", /A Test Subject for Important/);
  await act(async () => browserWindow.dispatchEvent(new browserWindow.Event("between-us:lock")));
  assert.equal(mount.container.querySelector(".mail__compose"), null);
  await click(getByRole(mount.container, "button", { name: /^Important/ }));
  assert.ok(queryByRole(mount.container, "dialog"));
});

test("minimizing and closing Mail relock Important", async () => {
  const minimized = await renderMail();
  await unlockImportant(minimized);
  await click(getByRole(minimized.container, "button", { name: "Minimize Mail window" }));
  assert.equal(minimized.callbacks.minimize, 1);
  assert.equal(queryByText(minimized.container, "A Test Subject for Important"), null);
  await click(getByRole(minimized.container, "button", { name: /^Important/ }));
  assert.ok(queryByRole(minimized.container, "dialog"));

  const closed = await renderMail();
  await unlockImportant(closed);
  await click(getByRole(closed.container, "button", { name: "Close Mail window" }));
  assert.equal(closed.callbacks.close, 1);
  assert.equal(queryByText(closed.container, "A Test Subject for Important"), null);
  await click(getByRole(closed.container, "button", { name: /^Important/ }));
  assert.ok(queryByRole(closed.container, "dialog"));
});

test("minimizing Mail outside Important preserves the current message state", async () => {
  const mount = await renderMail();

  await fill(mount.container.querySelector('[name="search"]'), "Pwetty");
  await click(getByRole(mount.container, "option", { name: /^user11201:/ }));
  await click(getByRole(mount.container, "button", { name: "Compose new message" }));

  assert.equal(mount.container.querySelector(".mail__compose") !== null, true);
  assert.equal(mount.container.querySelector('[name="search"]').value, "Pwetty");

  await click(getByRole(mount.container, "button", { name: "Minimize Mail window" }));

  assert.equal(mount.callbacks.minimize, 1);
  assert.equal(mount.container.querySelector(".mail__compose") !== null, true);
  assert.equal(mount.container.querySelector('[name="search"]').value, "Pwetty");

  await click(getByRole(mount.container, "button", { name: "Discard" }));
  assert.ok(mount.container.querySelector(".mail__reader"));
});

test("anniversary email gates both memory photos and Open Surprise launcher behind independent Reveal controls", async () => {
  const openedCalls = [];
  const mount = await renderMail({
    openApp: (...args) => openedCalls.push(args),
  });

  await click(getByRole(mount.container, "option", {
    name: /user11201: Do you know what day and date it is today\?/,
  }));

  const reader = mount.container.querySelector(".mail__reader");
  const photoGates = [...mount.container.querySelectorAll(".mail__spoiler-photo")];
  const cards = [...mount.container.querySelectorAll(".mail__surprise-card")];
  assert.ok(reader);
  assert.equal(photoGates.length, 2);
  assert.equal(cards.length, 1);
  assert.ok(
    Boolean(photoGates[0].compareDocumentPosition(photoGates[1]) & browserWindow.Node.DOCUMENT_POSITION_FOLLOWING),
    "Expected first memory photo to render before second memory photo",
  );
  assert.ok(
    Boolean(photoGates[1].compareDocumentPosition(cards[0]) & browserWindow.Node.DOCUMENT_POSITION_FOLLOWING),
    "Expected second memory photo to render before .mail__surprise-card",
  );

  // Before reveal: both photos are blurred and Open Surprise is hidden behind card Reveal.
  const photoImgs = photoGates.map((gate) => gate.querySelector("img"));
  for (const [index, gate] of photoGates.entries()) {
    assert.equal(gate.classList.contains("is-revealed"), false);
    assert.ok(photoImgs[index]);
    assert.equal(photoImgs[index].getAttribute("aria-hidden"), "true");
    assert.equal(photoImgs[index].getAttribute("alt"), "");
  }

  assert.equal(cards[0].classList.contains("is-revealed"), false);
  assert.equal(queryByRole(mount.container, "button", { name: "Open Surprise" }), null);
  assert.equal(queryByText(mount.container, "1st Anniversary Gift Box"), null);
  assert.equal(queryByText(mount.container, "Open interactive ASCII surprise with Love Me Not"), null);
  assert.equal(queryByRole(mount.container, "button", { name: "Bonus for You" }), null);

  const photo1RevealBtn = getByRole(mount.container, "button", { name: "Reveal hidden photo 1" });
  const photo2RevealBtn = getByRole(mount.container, "button", { name: "Reveal hidden photo 2" });
  const cardRevealBtn = getByRole(mount.container, "button", { name: "Reveal surprise action" });
  assert.equal(photo1RevealBtn.textContent.trim(), "Reveal");
  assert.equal(photo2RevealBtn.textContent.trim(), "Reveal");
  assert.equal(cardRevealBtn.textContent.trim(), "Reveal");

  // Revealing photo 1 uncovers photo 1 independently without revealing photo 2 or Open Surprise.
  await click(photo1RevealBtn);
  assert.equal(photoGates[0].classList.contains("is-revealed"), true);
  assert.equal(photoImgs[0].getAttribute("aria-hidden"), null);
  assert.equal(photoImgs[0].getAttribute("alt"), "First met memory screenshot from 18 November 2025");
  assert.equal(queryByRole(mount.container, "button", { name: "Reveal hidden photo 1" }), null);
  assert.equal(photoGates[1].classList.contains("is-revealed"), false);
  assert.equal(photoImgs[1].getAttribute("aria-hidden"), "true");
  assert.equal(photoImgs[1].getAttribute("alt"), "");
  assert.ok(queryByRole(mount.container, "button", { name: "Reveal hidden photo 2" }));
  assert.equal(cards[0].classList.contains("is-revealed"), false);
  assert.equal(queryByRole(mount.container, "button", { name: "Open Surprise" }), null);
  assert.ok(queryByRole(mount.container, "button", { name: "Reveal surprise action" }));

  // Revealing photo 2 uncovers photo 2 independently without revealing Open Surprise.
  await click(photo2RevealBtn);
  assert.equal(photoGates[1].classList.contains("is-revealed"), true);
  assert.equal(photoImgs[1].getAttribute("aria-hidden"), null);
  assert.equal(
    photoImgs[1].getAttribute("alt"),
    "Roblox profile showing sassy (@yoursweeteners) Friends Since Nov 18, 2025",
  );
  assert.equal(queryByRole(mount.container, "button", { name: "Reveal hidden photo 2" }), null);
  assert.equal(cards[0].classList.contains("is-revealed"), false);
  assert.equal(queryByRole(mount.container, "button", { name: "Open Surprise" }), null);
  assert.ok(queryByRole(mount.container, "button", { name: "Reveal surprise action" }));

  // Revealing the surprise card exposes Open Surprise and launches Music + Terminal.
  await click(cardRevealBtn);
  assert.equal(cards[0].classList.contains("is-revealed"), true);
  assert.equal(queryByRole(mount.container, "button", { name: "Reveal surprise action" }), null);
  getByText(mount.container, "1st Anniversary Gift Box");
  getByText(mount.container, "Open interactive ASCII surprise with Love Me Not");

  const button = getByRole(mount.container, "button", { name: "Open Surprise" });
  await click(button);
  await click(button);

  assert.equal(openedCalls.length, 4);
  assert.deepEqual(openedCalls[0].slice(0, 2), ["music", "Music"]);
  assert.equal(openedCalls[0][2].action, "bonus-play-from-start");
  assert.equal(openedCalls[0][2].songId, "ravyn-lenae-love-me-not");
  assert.equal(openedCalls[0][2].volume, 0.4);
  assert.equal(openedCalls[0][2].autoOpenTerminal, false);
  assert.equal(openedCalls[0][2].armLyrics, true);
  assert.equal(typeof openedCalls[0][2].runId, "number");

  assert.deepEqual(openedCalls[1].slice(0, 2), ["terminal", "Terminal"]);
  assert.equal(openedCalls[1][2].action, "anniversary-gift");
  assert.equal(openedCalls[1][2].maximize, true);
  assert.equal(openedCalls[1][2].syncWithMusic, true);
  assert.equal(openedCalls[1][2].songId, "ravyn-lenae-love-me-not");
  assert.equal(openedCalls[1][2].runId, openedCalls[0][2].runId);

  assert.equal(openedCalls[2][0], "music");
  assert.equal(openedCalls[3][0], "terminal");
  assert.equal(openedCalls[2][2].runId, openedCalls[3][2].runId);
  assert.ok(openedCalls[2][2].runId > openedCalls[0][2].runId);
});

test("clicking Open Surprise without an openApp handler is safely guarded", async () => {
  const mount = await renderMail();
  await click(getByRole(mount.container, "option", {
    name: /user11201: Do you know what day and date it is today\?/,
  }));
  await click(getByRole(mount.container, "button", { name: "Reveal surprise action" }));
  await click(getByRole(mount.container, "button", { name: "Open Surprise" }));
  assert.ok(mount.container.querySelector(".mail__surprise-card"));
});

test("locking Mail resets spoiler photo and surprise reveal state", async () => {
  assert.deepEqual(getLockedMailState(), {
    importantUnlocked: false,
    selectedId: null,
    draft: null,
    view: "message",
    query: "",
    unlockError: "",
    revealedSpoilerPhotos: {},
    revealedSurprises: {},
    revealedPreviews: {},
  });

  const mount = await renderMail();
  await click(getByRole(mount.container, "option", {
    name: /user11201: Do you know what day and date it is today\?/,
  }));
  await click(getByRole(mount.container, "button", { name: "Reveal hidden photo 1" }));
  await click(getByRole(mount.container, "button", { name: "Reveal hidden photo 2" }));
  await click(getByRole(mount.container, "button", { name: "Reveal surprise action" }));
  assert.ok(queryByRole(mount.container, "button", { name: "Open Surprise" }));

  await unlockImportant(mount);
  await click(getByRole(mount.container, "button", { name: "Lock Important mailbox" }));
  await click(getByRole(mount.container, "button", { name: /^Inbox/ }));
  await click(getByRole(mount.container, "option", {
    name: /user11201: Do you know what day and date it is today\?/,
  }));

  const photoGates = [...mount.container.querySelectorAll(".mail__spoiler-photo")];
  assert.equal(photoGates.length, 2);
  assert.equal(photoGates[0].classList.contains("is-revealed"), false);
  assert.equal(photoGates[1].classList.contains("is-revealed"), false);
  assert.equal(mount.container.querySelector(".mail__surprise-card")?.classList.contains("is-revealed"), false);
  assert.ok(queryByRole(mount.container, "button", { name: "Reveal hidden photo 1" }));
  assert.ok(queryByRole(mount.container, "button", { name: "Reveal hidden photo 2" }));
  assert.ok(queryByRole(mount.container, "button", { name: "Reveal surprise action" }));
  assert.equal(queryByRole(mount.container, "button", { name: "Open Surprise" }), null);
});

test("blurs only the 1st anniversary email preview until opened and resets on lock or close", async () => {
  const getPreview = (container, messageId) => container.querySelector(
    `[data-message-id="${messageId}"] .mail__message-preview`,
  );

  let mount = await renderMail();
  const anniversaryPreview = getPreview(mount.container, "happy-one-year-anniversary");
  const firstExpPreview = getPreview(mount.container, "favorite-stranger-first-times");
  const apologyPreview = getPreview(mount.container, "apology-to-my-favorite-stranger");

  assert.ok(anniversaryPreview);
  assert.ok(firstExpPreview);
  assert.ok(apologyPreview);
  assert.equal(anniversaryPreview.classList.contains("is-blurred"), true);
  assert.equal(anniversaryPreview.getAttribute("aria-hidden"), "true");
  assert.equal(firstExpPreview.classList.contains("is-blurred"), false);
  assert.equal(firstExpPreview.getAttribute("aria-hidden"), null);
  assert.equal(apologyPreview.classList.contains("is-blurred"), false);
  assert.equal(apologyPreview.getAttribute("aria-hidden"), null);

  await click(getByRole(mount.container, "option", {
    name: /user11201: Do you know what day and date it is today\?/,
  }));
  assert.equal(anniversaryPreview.classList.contains("is-blurred"), false);
  assert.equal(anniversaryPreview.getAttribute("aria-hidden"), null);

  // Switching to another email during the session keeps the preview revealed.
  await click(getByRole(mount.container, "option", {
    name: /user11201: First Experience/,
  }));
  assert.equal(
    getPreview(mount.container, "happy-one-year-anniversary").classList.contains("is-blurred"),
    false,
  );
  assert.equal(
    getPreview(mount.container, "happy-one-year-anniversary").getAttribute("aria-hidden"),
    null,
  );

  // Locking Important resets revealedPreviews so the preview is blurred again.
  await unlockImportant(mount);
  await click(getByRole(mount.container, "button", { name: "Lock Important mailbox" }));
  await click(getByRole(mount.container, "button", { name: /^Inbox/ }));
  assert.equal(
    getPreview(mount.container, "happy-one-year-anniversary").classList.contains("is-blurred"),
    true,
  );
  assert.equal(
    getPreview(mount.container, "happy-one-year-anniversary").getAttribute("aria-hidden"),
    "true",
  );

  // Reveal again, then close & reopen Mail to verify fresh session starts blurred.
  await click(getByRole(mount.container, "option", {
    name: /user11201: Do you know what day and date it is today\?/,
  }));
  assert.equal(
    getPreview(mount.container, "happy-one-year-anniversary").classList.contains("is-blurred"),
    false,
  );

  await click(getByRole(mount.container, "button", { name: "Close Mail window" }));
  assert.equal(mount.callbacks.close, 1);
  await unmount(mount);
  mount = await renderMail();

  assert.equal(
    getPreview(mount.container, "happy-one-year-anniversary").classList.contains("is-blurred"),
    true,
  );
  assert.equal(
    getPreview(mount.container, "happy-one-year-anniversary").getAttribute("aria-hidden"),
    "true",
  );
});

test("renders **bold** as strong and *italic* as em in MailContent", async () => {
  const mount = await renderMail();

  await click(getByRole(mount.container, "option", {
    name: /user11201: Do you know what day and date it is today\?/,
  }));

  const body = mount.container.querySelector(".mail__reader-body");
  assert.ok(body);

  const strongTexts = Array.from(body.querySelectorAll("strong")).map((el) => el.textContent);
  const emTexts = Array.from(body.querySelectorAll("em")).map((el) => el.textContent);

  assert.deepEqual(strongTexts, [
    "one year since the very first time we met and talked to each other!",
    "the day we first met will always be one of the most beautiful and precious memories I've ever had.",
  ]);
  assert.deepEqual(emTexts, [
    "Happy one year since the day we first met, my pwetty girl.",
    "AK bener-bener bersyukur karena Tuhan pernah mempertemukan kita. No matter where life takes us, that day will always have a special place in my heart. ❤️",
  ]);
});

test("clearing a selected flag moves to the next row and closing the last one clears the reader", async () => {
  const { container } = await renderMail({ active: true });
  const button = name => getByRole(container, "button", { name });
  const rows = () => [...container.querySelectorAll('[role="option"]')];
  await click(rows()[0]);
  await click(button("Flag message"));
  await click(button(/^Flagged/));
  assert.equal(rows().length, 2);
  await click(rows()[0]);
  const next = rows()[1];
  await click(button("Unflag message"));
  assert.equal(rows().length, 1);
  assert.equal(next.getAttribute("aria-selected"), "true");
  await click(button("Flag color"));
  await click(getByRole(container, "menuitem", { name: "Clear Flag" }));
  assert.equal(rows().length, 0);
  assert.equal(button("Flag message").disabled, true);
  assert.equal(container.querySelector('[role="menu"]'), null);
});
