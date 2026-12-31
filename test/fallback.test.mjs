import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { describe, it } from "node:test";
import { decryptFallback, encryptFallback } from "../fallback-crypto.js";
import { payloadsFromInput } from "../encrypt-fallback.mjs";
import { applyFallbackIfEmpty, applyPayload, createState } from "../office.js";

const FAKE_SECRET = "test-office-secret";
const WRONG_SECRET = "wrong-office-secret";

const SAMPLE_INPUT = {
  roster: ["Sample Alpha", "Sample Beta", "Sample Gamma"],
  looks: {
    "Sample Alpha": { shape: "sphere", color: "#e07a5f", accessory: "glasses" },
    "Sample Beta": { shape: "cloud", color: "#8ecae6", accessory: "none" },
    "Sample Gamma": { shape: "drop", color: "#2a9d8f", accessory: "antenna" },
  },
  rooms: {
    "Sample Alpha": "desk area",
    "Sample Beta": "lounge",
    "Sample Gamma": "workshop",
  },
  chat: {
    "Sample Alpha": "grokbot://app/v1/agent?id=aaaaaaaa-bbbb-4ccc-8ddd-000000000001",
  },
  status: [
    { bot: "Sample Alpha", status: "working", step: "Sample fallback step" },
    { bot: "Sample Beta", status: "idle", step: "Waiting in the sample lounge" },
  ],
};

describe("encrypted fallback", () => {
  it("round-trips encrypt and decrypt with the fragment secret", async () => {
    const payloads = payloadsFromInput(SAMPLE_INPUT);
    const envelope = await encryptFallback(FAKE_SECRET, payloads);
    assert.equal(envelope.v, 1);
    assert.equal(envelope.alg, "AES-GCM");
    assert.equal(envelope.kdf, "PBKDF2");
    assert.equal(typeof envelope.salt, "string");
    assert.equal(typeof envelope.iv, "string");
    assert.equal(typeof envelope.data, "string");
    assert.equal(JSON.stringify(envelope).includes("Sample Alpha"), false);

    const decoded = await decryptFallback(FAKE_SECRET, envelope);
    assert.deepEqual(decoded, payloads);

    const state = createState();
    assert.equal(applyFallbackIfEmpty(state, decoded), true);
    assert.deepEqual(state.roster, SAMPLE_INPUT.roster);
    assert.equal(state.looks["Sample Alpha"].accessory, "glasses");
    assert.equal(state.rooms["Sample Gamma"], "workshop");
    assert.equal(state.chat["Sample Alpha"], SAMPLE_INPUT.chat["Sample Alpha"]);
    assert.equal(state.status["Sample Alpha"].status, "working");
  });

  it("fails cleanly with a wrong key or damaged ciphertext", async () => {
    const envelope = await encryptFallback(FAKE_SECRET, payloadsFromInput(SAMPLE_INPUT));
    assert.equal(await decryptFallback(WRONG_SECRET, envelope), null);
    assert.equal(await decryptFallback("", envelope), null);
    assert.equal(await decryptFallback(FAKE_SECRET, null), null);
    assert.equal(await decryptFallback(FAKE_SECRET, { ...envelope, data: "AAAA" }), null);

    const tampered = { ...envelope, data: envelope.data.slice(0, -4) + "AAAA" };
    assert.equal(await decryptFallback(FAKE_SECRET, tampered), null);

    const live = createState();
    applyPayload(live, { roster: ["Live Bot"] });
    assert.equal(applyFallbackIfEmpty(live, await decryptFallback(WRONG_SECRET, envelope)), false);
    assert.deepEqual(live.roster, ["Live Bot"]);
  });

  it("lets the encrypt script write a file the page can decrypt", async () => {
    const dir = mkdtempSync(join(tmpdir(), "office-fallback-"));
    const inputPath = join(dir, "sample-roster.json");
    const outputPath = join(dir, "office-fallback.json");
    writeFileSync(inputPath, `${JSON.stringify(SAMPLE_INPUT, null, 2)}\n`);

    const result = spawnSync(process.execPath, ["encrypt-fallback.mjs", inputPath, outputPath], {
      cwd: new URL("..", import.meta.url),
      env: { ...process.env, OFFICE_SECRET: FAKE_SECRET },
      encoding: "utf8",
    });
    assert.equal(result.status, 0, result.stderr);
    const envelope = JSON.parse(readFileSync(outputPath, "utf8"));
    const decoded = await decryptFallback(FAKE_SECRET, envelope);
    assert.equal(decoded[0].roster[0], "Sample Alpha");
    assert.equal(await decryptFallback(WRONG_SECRET, envelope), null);

    const missing = spawnSync(process.execPath, ["encrypt-fallback.mjs", inputPath, outputPath], {
      cwd: new URL("..", import.meta.url),
      env: { ...process.env, OFFICE_SECRET: "" },
      encoding: "utf8",
    });
    assert.notEqual(missing.status, 0);
  });
});
