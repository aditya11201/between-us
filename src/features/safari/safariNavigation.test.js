import test from "node:test";
import assert from "node:assert/strict";
import { getSafariShareUrl, resolveSafariNavigation } from "./safariNavigation.js";

test("recognizes existing local Safari commands", () => {
  assert.deepEqual(resolveSafariNavigation("  GAMES "), {
    kind: "local",
    command: "games",
    title: "Games",
  });
});

test("accepts the glad-you-were-born root URL", () => {
  assert.deepEqual(resolveSafariNavigation("https://aditya11201.github.io/glad-you-were-born/"), {
    kind: "iframe",
    url: "https://aditya11201.github.io/glad-you-were-born/",
    title: "https://aditya11201.github.io/glad-you-were-born/",
  });
});

test("canonicalizes a target URL without a trailing slash", () => {
  assert.equal(
    resolveSafariNavigation("https://aditya11201.github.io/glad-you-were-born").url,
    "https://aditya11201.github.io/glad-you-were-born/",
  );
});

const APOLOGY_URL = "https://aditya11201.github.io/apology-web-app/";
const UNSENT_URL = "https://aditya11201.github.io/unsent/";
const ALLOWLISTED_PATHS = ["/glad-you-were-born/", "/apology-web-app/", "/unsent/"];

test("Share uses the canonical page URL and preserves deep links", () => {
  for (const path of ALLOWLISTED_PATHS) {
    const url = `https://aditya11201.github.io${path}`;
    assert.equal(getSafariShareUrl({ kind: "iframe", url: url.slice(0, -1) }), url);
    const deepLink = `${url}section?scene=finale#message`;
    assert.equal(getSafariShareUrl({ kind: "iframe", url: deepLink }), deepLink);
  }
});

test("Share stays unavailable on start, local and blocked pages even with a valid URL", () => {
  assert.equal(getSafariShareUrl(null), null);
  assert.equal(getSafariShareUrl({ kind: "iframe", isStart: true, url: UNSENT_URL }), null);
  assert.equal(getSafariShareUrl({ kind: "local", url: "games" }), null);
  assert.equal(getSafariShareUrl({ kind: "blocked", url: APOLOGY_URL }), null);
});

test("Share rejects iframe URLs outside the Safari navigation allowlist", () => {
  for (const url of [
    "", "games", "https://[", "javascript:void(0)",
    "http://aditya11201.github.io/unsent/",
    "https://user:pass@aditya11201.github.io/unsent/",
    "https://example.com/unsent/",
    "https://aditya11201.github.io/unsent-fake/",
  ]) {
    assert.equal(getSafariShareUrl({ kind: "iframe", url }), null);
  }
});

test("accepts the apology-app root URL", () => {
  assert.deepEqual(resolveSafariNavigation(APOLOGY_URL), {
    kind: "iframe",
    url: APOLOGY_URL,
    title: APOLOGY_URL,
  });
});

test("canonicalizes the apology-app root without a trailing slash", () => {
  assert.equal(
    resolveSafariNavigation("https://aditya11201.github.io/apology-web-app").url,
    APOLOGY_URL,
  );
});

test("accepts apology-app descendants with query and hash values", () => {
  const result = resolveSafariNavigation(
    "https://aditya11201.github.io/apology-web-app/section?scene=finale#message",
  );

  assert.equal(result.kind, "iframe");
  assert.equal(
    result.url,
    "https://aditya11201.github.io/apology-web-app/section?scene=finale#message",
  );
});

test("rejects a lookalike apology-app path", () => {
  assert.equal(
    resolveSafariNavigation("https://aditya11201.github.io/apology-web-app-attacker/").kind,
    "blocked",
  );
});

test("accepts the unsent root URL", () => {
  assert.deepEqual(resolveSafariNavigation(UNSENT_URL), {
    kind: "iframe",
    url: UNSENT_URL,
    title: UNSENT_URL,
  });
});

test("canonicalizes the unsent root without a trailing slash", () => {
  assert.equal(
    resolveSafariNavigation("https://aditya11201.github.io/unsent").url,
    UNSENT_URL,
  );
});

test("accepts unsent descendants with query and hash values", () => {
  const result = resolveSafariNavigation(
    "https://aditya11201.github.io/unsent/section?scene=finale#message",
  );

  assert.equal(result.kind, "iframe");
  assert.equal(
    result.url,
    "https://aditya11201.github.io/unsent/section?scene=finale#message",
  );
});

test("rejects a lookalike unsent path", () => {
  assert.equal(
    resolveSafariNavigation("https://aditya11201.github.io/unsent-attacker/").kind,
    "blocked",
  );
});

test("preserves allowed target query and hash values", () => {
  const result = resolveSafariNavigation(
    "https://aditya11201.github.io/glad-you-were-born/?scene=finale#message",
  );

  assert.equal(result.kind, "iframe");
  assert.equal(result.url, "https://aditya11201.github.io/glad-you-were-born/?scene=finale#message");
});

test("accepts a descendant of the target path", () => {
  assert.equal(
    resolveSafariNavigation("https://aditya11201.github.io/glad-you-were-born/section").kind,
    "iframe",
  );
});

test("rejects the parent project path even on the same host", () => {
  assert.equal(
    resolveSafariNavigation("https://aditya11201.github.io/between-us/").kind,
    "blocked",
  );
});

test("rejects a lookalike path", () => {
  assert.equal(
    resolveSafariNavigation("https://aditya11201.github.io/glad-you-were-born-attacker/").kind,
    "blocked",
  );
});

test("rejects another origin for every allowlisted path prefix", () => {
  for (const path of ALLOWLISTED_PATHS) {
    assert.equal(resolveSafariNavigation(`https://evil.example${path}`).kind, "blocked");
  }
});

test("rejects non-HTTPS and executable protocols", () => {
  for (const path of ALLOWLISTED_PATHS) {
    assert.equal(
      resolveSafariNavigation(`http://aditya11201.github.io${path}`).kind,
      "blocked",
    );
  }

  for (const value of ["javascript:alert(1)", "data:text/html,hello", "file:///etc/passwd"]) {
    assert.equal(resolveSafariNavigation(value).kind, "blocked");
  }
});

test("rejects embedded credentials for every allowlisted path prefix", () => {
  for (const path of ALLOWLISTED_PATHS) {
    assert.equal(
      resolveSafariNavigation(`https://user:secret@aditya11201.github.io${path}`).kind,
      "blocked",
    );
  }
});

test("redacts credentials from blocked navigation results", () => {
  const result = resolveSafariNavigation(
    "https://user:secret@aditya11201.github.io/glad-you-were-born/?scene=finale#message",
  );

  assert.deepEqual(result, {
    kind: "blocked",
    url: "https://aditya11201.github.io/glad-you-were-born/?scene=finale#message",
    title: "https://aditya11201.github.io/glad-you-were-born/?scene=finale#message",
    reason: "credentials",
  });
  assert.equal(JSON.stringify(result).includes("secret"), false);
});

test("keeps plain search text out of the iframe", () => {
  const result = resolveSafariNavigation("birthday wishes");

  assert.equal(result.kind, "blocked");
  assert.equal(result.url, "https://www.google.com/search?q=birthday%20wishes");
});

test("blocks lone UTF-16 surrogates without exposing malformed input", () => {
  const result = resolveSafariNavigation("\uD800");

  assert.deepEqual(result, { kind: "blocked", reason: "invalid-url" });
  assert.equal(JSON.stringify(result).includes("\uD800"), false);
});

test("does not echo credentials from malformed URLs", () => {
  const result = resolveSafariNavigation("https://user:secret@");

  assert.deepEqual(result, { kind: "blocked", reason: "invalid-url" });
  assert.equal(JSON.stringify(result).includes("secret"), false);
});
