#!/usr/bin/env node
import { readFileSync, writeFileSync } from "node:fs";
import { encryptFallback, FALLBACK_FILE } from "./fallback-crypto.js";

function isPlainObject(value) {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function usage() {
  return [
    "Write an encrypted office fallback file.",
    "",
    "  OFFICE_SECRET='your-topic' node encrypt-fallback.mjs roster.json [office-fallback.json]",
    "",
    "roster.json is a local plaintext file. Do not commit it.",
    "OFFICE_SECRET is the same string that goes after # in the office URL.",
  ].join("\n");
}

export function payloadsFromInput(input) {
  if (Array.isArray(input)) {
    const payloads = input.filter(isPlainObject);
    if (!payloads.length) throw new Error("input array has no payload objects");
    return payloads;
  }
  if (!isPlainObject(input)) throw new Error("input must be a JSON object or an array of payloads");
  if (Array.isArray(input.payloads)) {
    const payloads = input.payloads.filter(isPlainObject);
    if (!payloads.length) throw new Error("payloads array is empty");
    return payloads;
  }

  const payloads = [];
  if (Array.isArray(input.roster)) payloads.push({ roster: input.roster });
  if (isPlainObject(input.looks)) payloads.push({ looks: input.looks });
  if (isPlainObject(input.rooms)) payloads.push({ rooms: input.rooms });
  if (isPlainObject(input.chat)) payloads.push({ chat: input.chat });
  if (Array.isArray(input.status)) {
    for (const row of input.status) {
      if (isPlainObject(row)) payloads.push(row);
    }
  } else if (isPlainObject(input.status)) {
    for (const [bot, entry] of Object.entries(input.status)) {
      if (!isPlainObject(entry)) continue;
      payloads.push({ bot, status: entry.status, step: entry.step });
    }
  }
  if (isPlainObject(input.usage)) {
    payloads.push({
      type: "usage",
      total_used_pct: input.usage.total_used_pct,
      resets_at: input.usage.resets_at,
      bots: input.usage.bots,
    });
  }
  if (!payloads.some((payload) => Array.isArray(payload.roster))) {
    throw new Error("input needs a roster array, or a payloads array that includes one");
  }
  return payloads;
}

async function main(argv) {
  if (argv.includes("-h") || argv.includes("--help")) {
    console.log(usage());
    return;
  }
  const inputPath = argv[0];
  const outputPath = argv[1] || FALLBACK_FILE;
  const secret = process.env.OFFICE_SECRET;
  if (!inputPath) {
    console.error(usage());
    process.exitCode = 1;
    return;
  }
  if (typeof secret !== "string" || secret.length === 0) {
    console.error("Set OFFICE_SECRET to the URL fragment secret.");
    process.exitCode = 1;
    return;
  }
  const input = JSON.parse(readFileSync(inputPath, "utf8"));
  const payloads = payloadsFromInput(input);
  const envelope = await encryptFallback(secret, payloads);
  writeFileSync(outputPath, `${JSON.stringify(envelope, null, 2)}\n`);
}

const invoked = process.argv[1] && process.argv[1].endsWith("encrypt-fallback.mjs");
if (invoked) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(error && error.message ? error.message : "encrypt failed");
    process.exitCode = 1;
  });
}
