import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import {
  applyFallbackIfEmpty,
  applyNtfyEvent,
  applyPayload,
  backoffDelay,
  clampStep,
  createState,
  feedUrls,
  formatAgo,
  formatReset,
  groupRoster,
  idleOpacity,
  isSafeChatLink,
  roomKind,
  sanitizeAccessory,
  sanitizeAvatar,
  sanitizeColor,
  topicFromHash,
} from "../office.js";
import { LONG_STEP, buildFixture } from "../fixture.js";

const root = new URL("../", import.meta.url);

function read(name) {
  return readFileSync(new URL(name, root), "utf8");
}

describe("privacy surface", () => {
  it("keeps scripts, styles, and connections on this site and ntfy.sh", () => {
    const html = read("index.html");
    const css = read("office.css");
    const js = read("office.js");
    assert.match(html, /connect-src 'self' https:\/\/ntfy\.sh/);
    assert.match(html, /script-src 'self'/);
    assert.match(html, /style-src 'self'/);
    assert.doesNotMatch(html, /unsafe-inline|unsafe-eval/);
    const scene = read("scene.js");
    const crypto = read("fallback-crypto.js");
    for (const file of [html, css, js, scene, crypto]) {
      assert.doesNotMatch(file, /\.innerHTML\b|insertAdjacentHTML|document\.write|\.outerHTML\b|\beval\s*\(/);
      assert.doesNotMatch(file, /localStorage|sessionStorage|indexedDB/);
    }
    const sceneUrls = scene.match(/https?:\/\/[^\s"'`)]+/g) || [];
    assert.deepEqual(sceneUrls, []);
    const cryptoUrls = crypto.match(/https?:\/\/[^\s"'`)]+/g) || [];
    assert.deepEqual(cryptoUrls, []);
    const jsUrls = js.match(/https?:\/\/[^\s"'`)]+/g) || [];
    for (const url of jsUrls) {
      assert.ok(url.startsWith("https://ntfy.sh") || url === "http://www.w3.org/2000/svg", url);
    }
    assert.doesNotMatch(html, /<(?:script|link|img)\b[^>]+(?:src|href)="https?:/i);
    assert.doesNotMatch(css, /url\(\s*["']?https?:/i);
  });
});

describe("topic fragment", () => {
  it("reads a topic only from the hash", () => {
    assert.deepEqual(topicFromHash(""), { topic: "", error: "" });
    assert.deepEqual(topicFromHash("#"), { topic: "", error: "" });
    assert.deepEqual(topicFromHash("#desk-north"), { topic: "desk-north", error: "" });
    assert.deepEqual(topicFromHash("#my%2Dtopic"), { topic: "my-topic", error: "" });
    assert.equal(topicFromHash(`#${"b".repeat(64)}`).topic, "b".repeat(64));
    assert.equal(topicFromHash(`#${"a".repeat(65)}`).error, "invalid");
    for (const bad of ["#../etc", "#my topic", "#-abc", "#javascript:alert(1)", "#a/b", "#https://evil.example"]) {
      assert.equal(topicFromHash(bad).error, "invalid", bad);
      assert.equal(topicFromHash(bad).topic, "");
    }
  });

  it("builds ntfy urls only for a valid topic", () => {
    const urls = feedUrls("desk-north", "abc123");
    assert.equal(urls.poll, "https://ntfy.sh/desk-north/json?poll=1&since=24h");
    assert.equal(urls.stream, "https://ntfy.sh/desk-north/sse?since=abc123");
    assert.equal(feedUrls("a/b"), null);
    assert.equal(feedUrls("https://evil.example"), null);
  });
});

describe("untrusted messages", () => {
  it("allows only exact grokbot agent links", () => {
    assert.equal(isSafeChatLink("grokbot://app/v1/agent?id=cfdd5734-21c4-47c7-aaea-bf421508e89f"), true);
    assert.equal(isSafeChatLink("grokbot://app/v1/agent?id=ab"), true);
    for (const bad of [
      "https://evil.example/phish",
      "javascript:alert(1)",
      "grokbot://app/v1/agent?id=ABC",
      "grokbot://app/v1/agent?id=ab&next=https://evil.example",
      "grokbot://app/v1/agent?id=",
      "grokbot://app/v1/agent?id=ab/../../x",
      "GROKBOT://app/v1/agent?id=ab",
    ]) {
      assert.equal(isSafeChatLink(bad), false, bad);
    }
  });

  it("accepts hex colors and drops the rest", () => {
    assert.equal(sanitizeColor("#abc"), "#aabbcc");
    assert.equal(sanitizeColor("#B9A498"), "#b9a498");
    assert.equal(sanitizeColor("#aabbccdd"), "#aabbcc");
    for (const bad of ["red", "#gg0000", "#fff;background:url(//x)", "expression(alert(1))", ""]) {
      assert.equal(sanitizeColor(bad), "#9aa0a6", bad);
    }
  });

  it("clamps step text to 80 characters", () => {
    assert.equal(clampStep("hello"), "hello");
    assert.equal(clampStep("a\nb\tc"), "a b c");
    const long = clampStep("x".repeat(120));
    assert.equal([...long].length, 80);
    assert.ok(long.endsWith("…"));
    assert.equal(clampStep(LONG_STEP).length <= 80, true);
  });

  it("accepts only hashed avatar files", () => {
    assert.equal(sanitizeAvatar("a/0123456789ab.png"), "a/0123456789ab.png");
    for (const bad of [
      "a/0123456789AB.png",
      "a/0123456789abc.png",
      "a/0123456789ab.jpg",
      "../a/0123456789ab.png",
      "https://evil.example/a/0123456789ab.png",
      "a/0123456789ab.png?x=1",
    ]) {
      assert.equal(sanitizeAvatar(bad), "", bad);
    }
  });

  it("maps unknown accessories to a generic marker", () => {
    assert.equal(sanitizeAccessory("Glasses"), "glasses");
    assert.equal(sanitizeAccessory("torch"), "torch");
    assert.equal(sanitizeAccessory("compass"), "marker");
    assert.equal(sanitizeAccessory("none"), "none");
    assert.equal(sanitizeAccessory("<script>"), "marker");
  });

  it("lets the latest valid message of each kind win", () => {
    const state = createState();
    applyPayload(state, { roster: ["Pip", "Pip", 3, "Nimbus"] });
    applyPayload(state, { roster: ["Quill"] });
    assert.deepEqual(state.roster, ["Quill"]);

    applyPayload(state, {
      looks: {
        Quill: { shape: "nope", color: "red", accessory: "compass" },
        Ghost: { shape: "sphere", color: "#ffffff", accessory: "none" },
      },
    });
    assert.equal(state.looks.Quill.shape, "sphere");
    assert.equal(state.looks.Quill.color, "#9aa0a6");
    assert.equal(state.looks.Quill.accessory, "marker");
    assert.equal(groupRoster(state).some(([, names]) => names.includes("Ghost")), false);

    applyPayload(state, {
      chat: {
        Quill: "grokbot://app/v1/agent?id=abc",
        Nimbus: "javascript:alert(1)",
      },
    });
    assert.equal(state.chat.Quill, "grokbot://app/v1/agent?id=abc");
    assert.equal(state.chat.Nimbus, undefined);

    applyPayload(state, { bot: "Quill", status: "working", step: "<b>hi</b>" }, { time: 100 });
    assert.equal(state.status.Quill.step, "<b>hi</b>");
    applyPayload(state, { bot: "Quill", status: "pwned", step: "nope" }, { time: 200 });
    applyPayload(state, { bot: "Quill", status: "done", step: "Filed" }, { time: 300 });
    assert.equal(state.status.Quill.status, "done");
    assert.equal(state.status.Quill.step, "Filed");
    assert.equal(state.status.Quill.time, 300);

    applyPayload(state, {
      type: "usage",
      total_used_pct: 140,
      resets_at: "2026-12-07T15:00:00.000Z",
      bots: { Quill: -4, Nimbus: "nope" },
    });
    assert.equal(state.usage.total, 100);
    assert.equal(state.usage.bots.Quill, 0);
    assert.equal(state.usage.bots.Nimbus, undefined);
    applyPayload(state, { type: "usage", total_used_pct: "nope" });
    assert.equal(state.usage.total, 100);
  });

  it("ignores events that are not message json", () => {
    const state = createState();
    assert.equal(applyNtfyEvent(state, { event: "keepalive", message: "{\"roster\":[\"Ghost\"]}" }), false);
    assert.equal(applyNtfyEvent(state, { event: "message", message: "hello" }), false);
    assert.equal(applyNtfyEvent(state, { event: "message", message: "[1,2]" }), false);
    assert.deepEqual(state.roster, []);
  });

  it("uses fallback payloads only when the live roster is empty", () => {
    const empty = createState();
    assert.equal(applyFallbackIfEmpty(empty, [
      { roster: ["Sample Alpha"] },
      { looks: { "Sample Alpha": { shape: "sphere", color: "#e07a5f", accessory: "none" } } },
      { rooms: { "Sample Alpha": "desk area" } },
    ]), true);
    assert.deepEqual(empty.roster, ["Sample Alpha"]);
    assert.equal(empty.looks["Sample Alpha"].color, "#e07a5f");
    assert.equal(empty.rooms["Sample Alpha"], "desk area");

    const live = createState();
    applyPayload(live, { roster: ["Live Bot"] });
    applyPayload(live, { looks: { "Live Bot": { shape: "cloud", color: "#8ecae6", accessory: "none" } } });
    assert.equal(applyFallbackIfEmpty(live, [
      { roster: ["Sample Alpha"] },
      { looks: { "Sample Alpha": { shape: "sphere", color: "#e07a5f", accessory: "none" } } },
    ]), false);
    assert.deepEqual(live.roster, ["Live Bot"]);
    assert.equal(live.looks["Live Bot"].color, "#8ecae6");
    assert.equal(live.looks["Sample Alpha"], undefined);
  });
});

describe("office layout", () => {
  it("groups bots by room and fades a long idle", () => {
    const state = createState();
    applyPayload(state, { roster: ["Pip", "Moss"] });
    applyPayload(state, { rooms: { Pip: "Desk area" } });
    const groups = groupRoster(state);
    assert.deepEqual(groups, [["Desk area", ["Pip"]], ["open floor", ["Moss"]]]);
    assert.equal(roomKind("manager's office"), "manager");
    assert.equal(roomKind("coffee bar"), "coffee");
    assert.equal(roomKind("kitchen"), "kitchen");
    assert.equal(roomKind("claims desk"), "claims");
    assert.equal(roomKind("property office"), "property");
    const now = 1_700_000_000_000;
    assert.equal(idleOpacity("idle", now / 1000 - 60, now), 1);
    assert.equal(idleOpacity("working", now / 1000 - 7200, now), 1);
    assert.ok(idleOpacity("idle", now / 1000 - 40 * 60, now) < 1);
    assert.equal(idleOpacity("idle", now / 1000 - 3 * 3600, now), 0.55);
    assert.equal(formatAgo(now / 1000 - 5, now), "just now");
    assert.equal(formatAgo(now / 1000 - 120, now), "2m ago");
  });

  it("formats the reset in the viewer's local calendar", () => {
    const now = new Date(2026, 11, 7, 12, 0, 0);
    const sameDay = new Date(2026, 11, 7, 15, 30, 0).toISOString();
    assert.match(formatReset(sameDay, now), /^Resets at /);
    const otherDay = new Date(2026, 11, 10, 9, 0, 0).toISOString();
    assert.match(formatReset(otherDay, now), /^Resets /);
    assert.equal(formatReset("not-a-date", now), "");
  });

  it("backs off and then caps the wait", () => {
    assert.equal(backoffDelay(0), 1000);
    assert.ok(backoffDelay(1) > backoffDelay(0));
    assert.equal(backoffDelay(8), 30000);
  });
});

describe("fixture", () => {
  it("renders an invented office and drops hostile records", () => {
    const state = createState();
    for (const event of buildFixture(1_700_000_000_000)) applyNtfyEvent(state, event);
    assert.equal(state.roster.includes("Ghost"), false);
    assert.equal(state.roster.includes("Pebble"), true);
    assert.equal(state.looks.Pebble, undefined);
    assert.equal(state.chat.Sable, undefined);
    assert.equal(isSafeChatLink(state.chat.Pip), true);
    assert.equal(state.status.Pip.status, "working");
    assert.equal([...state.status.Juniper.step].length, 80);
    assert.equal(state.status.Fenn.step, "Could not read the last slip");
    assert.equal(state.looks.Fenn.accessory, "marker");
    const shapes = new Set(Object.values(state.looks).map((look) => look.shape));
    for (const shape of ["sphere", "rounded_square", "cloud", "star4", "clover", "bubble", "flower", "drop", "pill", "triangle", "hexagon"]) {
      assert.equal(shapes.has(shape), true, shape);
    }
    assert.equal(state.usage.total, 37);
    assert.equal(groupRoster(state).length >= 7, true);
  });
});
