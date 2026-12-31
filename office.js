import { decryptFallback, FALLBACK_FILE } from "./fallback-crypto.js";

const SHAPES = new Set([
  "sphere",
  "rounded_square",
  "cloud",
  "star4",
  "clover",
  "bubble",
  "flower",
  "drop",
  "pill",
  "triangle",
  "hexagon",
]);

const STATUSES = new Set(["working", "idle", "waiting_user", "error", "done"]);

const STATUS_LABEL = {
  working: "Working",
  idle: "Idle",
  waiting_user: "Waiting on you",
  error: "Needs a look",
  done: "Done",
};

const KNOWN_ACCESSORIES = new Set([
  "none",
  "glasses",
  "bow",
  "antenna",
  "stem",
  "torch",
  "wings",
  "hammer",
  "flame",
  "mask",
  "helmet",
  "eyes",
  "spark",
  "wreath",
  "tiara",
  "trident",
]);

const CHAT_RE = /^grokbot:\/\/app\/v1\/agent\?id=[0-9a-f-]+$/;
const TOPIC_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;
const HEX_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
const UNSAFE_TEXT = /[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/;
const UNSAFE_TEXT_G = /[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g;
const DEFAULT_COLOR = "#9aa0a6";
const OPEN_FLOOR = "open floor";
const MAX_BOTS = 80;

const AVATAR_RE = /^a\/[0-9a-f]{12}\.png$/;

const ROOM_ORDER = [
  "research corner",
  "trading floor",
  "writing desk",
  "manager's office",
  "mail room",
  "desk area",
  "project office",
  "kitchen",
  "coffee bar",
  "workshop",
  "claims desk",
  "property office",
  "clinic",
  "lounge",
  "open floor",
];

export function createState() {
  return {
    roster: [],
    looks: Object.create(null),
    rooms: Object.create(null),
    chat: Object.create(null),
    status: Object.create(null),
    usage: null,
  };
}

function isPlainObject(value) {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function isSafeKey(name) {
  return name !== "__proto__" && name !== "prototype" && name !== "constructor";
}

export function isReasonableName(name) {
  return typeof name === "string"
    && name.length > 0
    && name.length <= 80
    && name.trim().length > 0
    && isSafeKey(name)
    && !UNSAFE_TEXT.test(name);
}

export function isSafeChatLink(value) {
  return typeof value === "string" && value.length <= 160 && CHAT_RE.test(value);
}

export function sanitizeColor(value) {
  if (typeof value !== "string" || !HEX_RE.test(value)) return DEFAULT_COLOR;
  let hex = value.slice(1);
  if (hex.length === 3) hex = hex.split("").map((ch) => ch + ch).join("");
  if (hex.length === 8) hex = hex.slice(0, 6);
  return `#${hex.toLowerCase()}`;
}

export function sanitizeAvatar(value) {
  return typeof value === "string" && AVATAR_RE.test(value) ? value : "";
}

export function sanitizeAccessory(value) {
  if (typeof value !== "string") return "none";
  const key = value.trim().toLowerCase();
  if (!key || key === "none") return "none";
  if (!/^[a-z][a-z0-9_-]{0,23}$/.test(key)) return "marker";
  return KNOWN_ACCESSORIES.has(key) ? key : "marker";
}

export function clampStep(value) {
  if (typeof value !== "string") return "";
  const clean = value.replace(UNSAFE_TEXT_G, " ").replace(/\s+/g, " ").trim();
  const chars = Array.from(clean);
  if (chars.length <= 80) return clean;
  return `${chars.slice(0, 79).join("")}…`;
}

function clampRoom(value) {
  const clean = value.replace(UNSAFE_TEXT_G, " ").replace(/\s+/g, " ").trim();
  const chars = Array.from(clean);
  if (chars.length <= 60) return clean;
  return `${chars.slice(0, 59).join("")}…`;
}

function clampPct(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return null;
  return Math.min(100, Math.max(0, number));
}

export function normalizeTime(value) {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) return Math.floor(Date.now() / 1000);
  if (number > 1e12) return Math.floor(number / 1000);
  return Math.floor(number);
}

function normalizeRoster(list) {
  const out = [];
  const seen = new Set();
  for (const name of list) {
    if (out.length >= MAX_BOTS) break;
    if (!isReasonableName(name) || seen.has(name)) continue;
    seen.add(name);
    out.push(name);
  }
  return out;
}

function normalizeLooks(looks) {
  const out = Object.create(null);
  for (const [name, look] of Object.entries(looks)) {
    if (Object.keys(out).length >= MAX_BOTS) break;
    if (!isReasonableName(name) || !isPlainObject(look)) continue;
    out[name] = {
      shape: SHAPES.has(look.shape) ? look.shape : "sphere",
      color: sanitizeColor(look.color),
      accessory: sanitizeAccessory(look.accessory),
      avatar: sanitizeAvatar(look.avatar),
    };
  }
  return out;
}

function normalizeRooms(rooms) {
  const out = Object.create(null);
  for (const [name, room] of Object.entries(rooms)) {
    if (Object.keys(out).length >= MAX_BOTS) break;
    if (!isReasonableName(name) || typeof room !== "string") continue;
    const clean = clampRoom(room);
    if (!clean) continue;
    out[name] = clean;
  }
  return out;
}

function normalizeChat(chat) {
  const out = Object.create(null);
  for (const [name, link] of Object.entries(chat)) {
    if (Object.keys(out).length >= MAX_BOTS) break;
    if (!isReasonableName(name) || !isSafeChatLink(link)) continue;
    out[name] = link;
  }
  return out;
}

function normalizeUsage(payload) {
  const total = clampPct(payload.total_used_pct);
  if (total === null) return null;
  let resetsAt = null;
  if (typeof payload.resets_at === "string" && payload.resets_at.length <= 64) {
    const parsed = Date.parse(payload.resets_at);
    if (Number.isFinite(parsed)) resetsAt = new Date(parsed).toISOString();
  }
  const bots = Object.create(null);
  if (isPlainObject(payload.bots)) {
    for (const [name, pct] of Object.entries(payload.bots)) {
      if (Object.keys(bots).length >= MAX_BOTS) break;
      if (!isReasonableName(name)) continue;
      const value = clampPct(pct);
      if (value === null) continue;
      bots[name] = value;
    }
  }
  return { total, resetsAt, bots };
}

export function applyPayload(state, payload, meta) {
  if (!isPlainObject(payload)) return state;
  if (payload.type === "usage") {
    const usage = normalizeUsage(payload);
    if (usage) state.usage = usage;
    return state;
  }
  if (Array.isArray(payload.roster)) {
    state.roster = normalizeRoster(payload.roster);
    return state;
  }
  if (isPlainObject(payload.looks)) {
    state.looks = normalizeLooks(payload.looks);
    return state;
  }
  if (isPlainObject(payload.rooms)) {
    state.rooms = normalizeRooms(payload.rooms);
    return state;
  }
  if (isPlainObject(payload.chat)) {
    state.chat = normalizeChat(payload.chat);
    return state;
  }
  if (typeof payload.bot === "string" && typeof payload.status === "string") {
    if (!isReasonableName(payload.bot) || !STATUSES.has(payload.status)) return state;
    if (!(payload.bot in state.status) && Object.keys(state.status).length >= MAX_BOTS) return state;
    state.status[payload.bot] = {
      status: payload.status,
      step: clampStep(payload.step),
      time: normalizeTime(meta && meta.time),
    };
  }
  return state;
}

export function parseFeedMessage(message) {
  if (typeof message !== "string" || message.length === 0 || message.length > 200000) return null;
  try {
    const data = JSON.parse(message);
    return isPlainObject(data) ? data : null;
  } catch {
    return null;
  }
}

export function applyNtfyEvent(state, event) {
  if (!isPlainObject(event) || event.event !== "message") return false;
  const payload = parseFeedMessage(event.message);
  if (!payload) return false;
  applyPayload(state, payload, { time: event.time });
  return true;
}

export function applyFallbackIfEmpty(state, payloads) {
  if (!state || state.roster.length > 0) return false;
  if (!Array.isArray(payloads)) return false;
  for (const payload of payloads) applyPayload(state, payload);
  return state.roster.length > 0;
}

async function readFallback(secret) {
  try {
    const response = await fetch(FALLBACK_FILE, {
      cache: "no-store",
      referrerPolicy: "no-referrer",
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) return null;
    const envelope = await response.json();
    return await decryptFallback(secret, envelope);
  } catch {
    return null;
  }
}

async function fillFromFallback(secret, gen) {
  const payloads = await readFallback(secret);
  if (gen !== generation) return false;
  return applyFallbackIfEmpty(state, payloads);
}

export function topicFromHash(hash) {
  const raw = String(hash || "").replace(/^#/, "");
  if (!raw) return { topic: "", error: "" };
  let decoded = raw;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    decoded = raw;
  }
  if (!TOPIC_RE.test(decoded)) return { topic: "", error: "invalid" };
  return { topic: decoded, error: "" };
}

export function isDemoSearch(search) {
  const params = new URLSearchParams(String(search || "").replace(/^\?/, ""));
  return params.get("demo") === "1";
}

export function feedUrls(topic, since) {
  if (!TOPIC_RE.test(topic)) return null;
  const base = `https://ntfy.sh/${encodeURIComponent(topic)}`;
  let sinceValue = String(Math.floor(Date.now() / 1000));
  if (typeof since === "string" && /^[A-Za-z0-9]{1,128}$/.test(since)) sinceValue = since;
  return {
    poll: `${base}/json?poll=1&since=24h`,
    stream: `${base}/sse?since=${encodeURIComponent(sinceValue)}`,
  };
}

export function backoffDelay(attempt) {
  const n = Number.isFinite(attempt) ? Math.max(0, attempt) : 0;
  return Math.min(30000, 1000 * 2 ** Math.min(n, 5));
}

export function idleOpacity(status, unixSec, nowMs) {
  if (status !== "idle" || !unixSec) return 1;
  const minutes = (nowMs / 1000 - unixSec) / 60;
  if (minutes <= 10) return 1;
  if (minutes >= 60) return 0.55;
  return 1 - ((minutes - 10) / 50) * 0.45;
}

export function formatAgo(unixSec, nowMs) {
  const delta = Math.max(0, nowMs / 1000 - unixSec);
  if (delta < 15) return "just now";
  if (delta < 60) return `${Math.floor(delta)}s ago`;
  if (delta < 3600) return `${Math.floor(delta / 60)}m ago`;
  if (delta < 86400) return `${Math.floor(delta / 3600)}h ago`;
  return `${Math.floor(delta / 86400)}d ago`;
}

export function formatReset(iso, now = new Date()) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const time = date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  if (date.toDateString() === now.toDateString()) return `Resets at ${time}`;
  const day = date.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
  return `Resets ${day}, ${time}`;
}

export function formatPct(value) {
  const rounded = Math.round(Number(value) * 10) / 10;
  if (!Number.isFinite(rounded)) return "";
  return Number.isInteger(rounded) ? `${rounded}%` : `${rounded.toFixed(1)}%`;
}

export function roomKind(room) {
  const text = String(room || "").toLowerCase();
  if (text.includes("coffee")) return "coffee";
  if (text.includes("kitchen")) return "kitchen";
  if (text.includes("research") || text.includes("library")) return "research";
  if (text.includes("writing")) return "writing";
  if (text.includes("mail")) return "mail";
  if (text.includes("trad") || text.includes("market")) return "trading";
  if (text.includes("lounge") || text.includes("sofa")) return "lounge";
  if (text.includes("workshop") || text.includes("lab")) return "workshop";
  if (text.includes("clinic") || text.includes("infirmary")) return "clinic";
  if (text.includes("manager")) return "manager";
  if (text.includes("project")) return "project";
  if (text.includes("claim")) return "claims";
  if (text.includes("property")) return "property";
  return "desk";
}

export function formatCountdown(iso, now = new Date()) {
  const target = Date.parse(iso || "");
  if (!Number.isFinite(target)) return "";
  let ms = target - now.getTime();
  if (ms <= 0) return "Resets now";
  const minutes = Math.floor(ms / 60000);
  const days = Math.floor(minutes / (60 * 24));
  const hours = Math.floor((minutes - days * 24 * 60) / 60);
  const mins = minutes % 60;
  if (days > 0) return `Resets in ${days}d ${hours}h`;
  if (hours > 0) return `Resets in ${hours}h ${mins}m`;
  return `Resets in ${mins}m`;
}

export function formatClock(date) {
  return date.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
}

export function groupRoster(state) {
  const buckets = new Map();
  for (const name of state.roster) {
    const room = state.rooms[name] || OPEN_FLOOR;
    if (!buckets.has(room)) buckets.set(room, []);
    buckets.get(room).push(name);
  }
  const rank = (room) => {
    const index = ROOM_ORDER.indexOf(String(room).toLowerCase());
    return index === -1 ? ROOM_ORDER.length : index;
  };
  return [...buckets.entries()].sort((a, b) => {
    const diff = rank(a[0]) - rank(b[0]);
    if (diff !== 0) return diff;
    return String(a[0]).localeCompare(String(b[0]));
  });
}

export function shadeHex(hex, amount) {
  const value = Number.parseInt(hex.slice(1), 16);
  const mix = (channel) => Math.max(0, Math.min(255, channel + amount));
  const r = mix((value >> 16) & 255);
  const g = mix((value >> 8) & 255);
  const b = mix(value & 255);
  return `#${[r, g, b].map((channel) => channel.toString(16).padStart(2, "0")).join("")}`;
}

const STATUS_WORD = {
  working: "Working",
  idle: "Idle",
  waiting_user: "Waiting",
  error: "Error",
  done: "Done",
};

const ui = {};
let state = createState();
let structureKey = "";
let selectedRoom = "";
let activity = [];
let sceneApi = null;
let generation = 0;
let source = null;
let retryTimer = null;
let attempt = 0;
let lastId = "";

function h(tag, className) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  return node;
}

function setConn(mode, text) {
  ui.connText.textContent = text;
  ui.liveDot.dataset.state = mode;
}

function showGate(mode) {
  if (mode === "off") {
    ui.gate.hidden = true;
    ui.stage.hidden = false;
    return;
  }
  ui.stage.hidden = true;
  ui.gate.hidden = false;
  if (mode === "bad-topic") {
    ui.gateTitle.textContent = "That topic name does not work";
    ui.gateBody.textContent = "After the #, use 1 to 64 characters: letters, numbers, dashes, or underscores, starting with a letter or number.";
    return;
  }
  ui.gateTitle.textContent = "Add your topic after #";
  ui.gateBody.textContent = "The topic stays in the link fragment. This page reads it only to reach ntfy.sh, and it never stores the name.";
}

function structureSignature() {
  return JSON.stringify({
    roster: state.roster,
    looks: state.looks,
    rooms: state.rooms,
    chat: state.chat,
  });
}

function pushActivity(name, entry) {
  if (!entry) return;
  activity.unshift({ name, step: entry.step || STATUS_WORD[entry.status] || "", time: entry.time });
  if (activity.length > 8) activity.length = 8;
}

function consume(event) {
  const ok = applyNtfyEvent(state, event);
  if (!ok) return false;
  const payload = parseFeedMessage(event.message);
  if (payload && typeof payload.bot === "string" && state.status[payload.bot]) {
    pushActivity(payload.bot, state.status[payload.bot]);
  }
  return true;
}

function counts() {
  const tally = { working: 0, waiting_user: 0, error: 0, idle: 0, done: 0 };
  for (const name of state.roster) {
    const status = state.status[name]?.status;
    if (status && status in tally) tally[status] += 1;
  }
  return tally;
}

function chooseRoom(groups) {
  if (selectedRoom && groups.some(([room]) => room === selectedRoom)) return selectedRoom;
  const working = groups.find(([, names]) => names.some((name) => state.status[name]?.status === "working"));
  return (working || groups[0] || ["", []])[0];
}

function renderHud() {
  const tally = counts();
  ui.countWork.textContent = String(tally.working);
  ui.countWait.textContent = String(tally.waiting_user);
  ui.countError.textContent = String(tally.error);
  ui.countRest.textContent = String(tally.idle);
  const groups = groupRoster(state);
  selectedRoom = chooseRoom(groups);
  ui.rooms.replaceChildren();
  const head = h("div", "panel-label");
  const headText = h("span");
  headText.textContent = "Rooms";
  const headMeta = h("span");
  headMeta.textContent = `${groups.length} · ${state.roster.length} bots`;
  head.append(headText, headMeta);
  ui.rooms.append(head);
  groups.forEach(([room, names], index) => {
    const button = h("button", "room-btn");
    button.type = "button";
    if (room === selectedRoom) button.setAttribute("aria-current", "true");
    const num = h("span", "room-num");
    num.textContent = String(index + 1);
    const label = h("span", "room-name");
    label.textContent = room;
    const dots = h("span", "room-dots");
    for (const name of names.slice(0, 8)) {
      const dot = h("i");
      dot.style.background = state.looks[name]?.color || "#9aa0a6";
      dots.append(dot);
    }
    const count = h("span", "room-count");
    count.textContent = String(names.length);
    button.append(num, label, dots, count);
    button.addEventListener("click", () => {
      selectedRoom = room;
      renderHud();
      sceneApi?.focus(room);
    });
    ui.rooms.append(button);
  });

  ui.active.replaceChildren();
  const current = groups.find(([room]) => room === selectedRoom);
  const names = current ? current[1] : [];
  const banner = h("div", "active-banner");
  const kicker = h("p", "kicker");
  kicker.textContent = current ? current[0] : "Office";
  const big = h("p", "active-count");
  const activeN = names.filter((name) => state.status[name]?.status === "working").length;
  big.textContent = `${names.length} on this floor`;
  const sub = h("p", "active-sub");
  sub.textContent = activeN ? `${activeN} working` : "Nobody working just now";
  banner.append(kicker, big, sub);
  ui.active.append(banner);
  const list = h("div", "active-list");
  const ordered = [...names].sort((a, b) => rankStatus(state.status[a]?.status) - rankStatus(state.status[b]?.status));
  for (const name of ordered) {
    const entry = state.status[name];
    const row = h("div", "person");
    const dot = h("i");
    dot.style.background = state.looks[name]?.color || "#9aa0a6";
    const copy = h("div");
    const who = h("strong");
    who.textContent = name;
    const meta = h("em");
    meta.textContent = entry ? (STATUS_WORD[entry.status] || "") : "No news yet";
    const step = h("p");
    step.textContent = entry?.step || "";
    copy.append(who, meta, step);
    row.append(dot, copy);
    list.append(row);
  }
  ui.active.append(list);

  ui.activity.replaceChildren();
  const activityTitle = h("div", "panel-label");
  activityTitle.textContent = "Activity";
  ui.activity.append(activityTitle);
  if (!activity.length) {
    const empty = h("p", "empty-note");
    empty.textContent = "Steps will show up here.";
    ui.activity.append(empty);
  }
  for (const item of activity) {
    const row = h("p", "log-row");
    const time = h("time");
    time.textContent = formatClock(new Date(item.time * 1000));
    const who = h("b");
    who.textContent = item.name;
    const step = h("span");
    step.textContent = item.step;
    row.append(time, who, step);
    ui.activity.append(row);
  }

  ui.limit.replaceChildren();
  const limitTitle = h("div", "panel-label");
  const limitName = h("span");
  limitName.textContent = "Weekly limit";
  const limitWhen = h("span");
  limitWhen.textContent = state.usage ? formatCountdown(state.usage.resetsAt) : "";
  limitTitle.append(limitName, limitWhen);
  ui.limit.append(limitTitle);
  if (!state.usage) {
    const empty = h("p", "empty-note");
    empty.textContent = "No usage report yet.";
    ui.limit.append(empty);
    return;
  }
  const figure = h("p", "limit-figure");
  figure.textContent = formatPct(state.usage.total);
  const track = h("span", "limit-track");
  const fill = h("span", "limit-fill");
  fill.style.width = `${state.usage.total}%`;
  track.append(fill);
  ui.limit.append(figure, track);
  const ranked = Object.entries(state.usage.bots)
    .filter(([name]) => state.roster.includes(name))
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4);
  for (const [name, pct] of ranked) {
    const row = h("div", "limit-row");
    const dot = h("i");
    dot.style.background = state.looks[name]?.color || "#9aa0a6";
    const who = h("span");
    who.textContent = name;
    const bar = h("span", "mini-track");
    const mini = h("span", "mini-fill");
    mini.style.width = `${pct}%`;
    bar.append(mini);
    const num = h("b");
    num.textContent = formatPct(pct);
    row.append(dot, who, bar, num);
    ui.limit.append(row);
  }
}

function rankStatus(status) {
  return { working: 0, waiting_user: 1, error: 2, done: 3, idle: 4 }[status] ?? 5;
}

function renderAll() {
  const signature = structureSignature();
  const structural = signature !== structureKey;
  if (structural) structureKey = signature;
  renderHud();
  sceneApi?.sync(state, { structural, selected: selectedRoom });
}

function resetOffice() {
  state = createState();
  structureKey = "";
  selectedRoom = "";
  activity = [];
  lastId = "";
}

function stopNet() {
  generation += 1;
  attempt = 0;
  if (retryTimer) {
    clearTimeout(retryTimer);
    retryTimer = null;
  }
  if (source) {
    source.close();
    source = null;
  }
}

function ingestNdjson(text) {
  for (const line of String(text).split("\n")) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    let event;
    try {
      event = JSON.parse(trimmed);
    } catch {
      continue;
    }
    if (event && typeof event.id === "string" && /^[A-Za-z0-9]{1,128}$/.test(event.id)) lastId = event.id;
    consume(event);
  }
}

function schedule(fn, gen) {
  const wait = backoffDelay(attempt) + Math.floor(Math.random() * 400);
  attempt += 1;
  retryTimer = setTimeout(() => {
    retryTimer = null;
    if (gen !== generation) return;
    fn();
  }, wait);
}

function openStream(topic, gen) {
  if (source) {
    source.close();
    source = null;
  }
  const urls = feedUrls(topic, lastId);
  if (!urls || gen !== generation) return;
  const stream = new EventSource(urls.stream);
  source = stream;
  stream.onopen = () => {
    if (gen !== generation) return;
    attempt = 0;
    setConn("live", "Live");
  };
  stream.onmessage = (ev) => {
    if (gen !== generation) return;
    let event;
    try {
      event = JSON.parse(ev.data);
    } catch {
      return;
    }
    if (event && typeof event.id === "string" && /^[A-Za-z0-9]{1,128}$/.test(event.id)) lastId = event.id;
    if (consume(event)) renderAll();
  };
  stream.onerror = () => {
    stream.close();
    if (source === stream) source = null;
    if (gen !== generation) return;
    setConn("wait", "Reconnecting…");
    schedule(() => openStream(topic, gen), gen);
  };
}

async function openTopic(topic, gen) {
  const urls = feedUrls(topic);
  if (!urls || gen !== generation) return;
  setConn("wait", "Loading…");
  try {
    const response = await fetch(urls.poll, {
      cache: "no-store",
      referrerPolicy: "no-referrer",
      signal: AbortSignal.timeout(20000),
    });
    if (gen !== generation) return;
    if (!response.ok) {
      if (await fillFromFallback(topic, gen)) {
        if (gen !== generation) return;
        showGate("off");
        await ensureScene();
        renderAll();
      }
      if (gen !== generation) return;
      setConn("bad", response.status === 401 || response.status === 403 ? "Topic is not public" : "Could not open the topic");
      schedule(() => openTopic(topic, gen), gen);
      return;
    }
    ingestNdjson(await response.text());
    if (gen !== generation) return;
    await fillFromFallback(topic, gen);
    if (gen !== generation) return;
    showGate("off");
    await ensureScene();
    renderAll();
    attempt = 0;
    openStream(topic, gen);
  } catch {
    if (gen !== generation) return;
    if (await fillFromFallback(topic, gen)) {
      if (gen !== generation) return;
      showGate("off");
      await ensureScene();
      renderAll();
    }
    if (gen !== generation) return;
    setConn("wait", "Reconnecting…");
    schedule(() => openTopic(topic, gen), gen);
  }
}

function connectFromHash() {
  stopNet();
  resetOffice();
  const parsed = topicFromHash(location.hash);
  if (!parsed.topic && !parsed.error) {
    setConn("idle", "Add a topic");
    showGate("need-topic");
    return;
  }
  if (parsed.error) {
    setConn("bad", "Check the topic");
    showGate("bad-topic");
    return;
  }
  showGate("off");
  const gen = generation;
  ensureScene().then(() => {
    if (gen !== generation) return;
    renderAll();
  });
  openTopic(parsed.topic, gen);
}

async function startDemo() {
  stopNet();
  resetOffice();
  showGate("off");
  setConn("demo", "Demo");
  const fixture = await import("./fixture.js");
  for (const event of fixture.buildFixture(Date.now())) consume(event);
  await ensureScene();
  renderAll();
}

async function ensureScene() {
  if (sceneApi) return sceneApi;
  const mod = await import("./scene.js");
  sceneApi = mod.createScene(ui.view, ui.labels);
  sceneApi.setMode(ui.mode);
  sceneApi.setTour(ui.tour);
  return sceneApi;
}

export function applyExternalEvents(events) {
  if (!ui.stage) return;
  stopNet();
  resetOffice();
  showGate("off");
  setConn("demo", "Preview");
  for (const event of events) consume(event);
  return ensureScene().then(() => renderAll());
}

function tickClock() {
  ui.clock.textContent = formatClock(new Date());
  if (state.usage && ui.limit.querySelector(".panel-label span:last-child")) {
    const when = ui.limit.querySelector(".panel-label span:last-child");
    when.textContent = formatCountdown(state.usage.resetsAt);
  }
}

function boot() {
  ui.stage = document.querySelector("#stage");
  ui.view = document.querySelector("#view");
  ui.labels = document.querySelector("#labels");
  ui.gate = document.querySelector("#gate");
  ui.gateTitle = document.querySelector("#gate-title");
  ui.gateBody = document.querySelector("#gate-body");
  ui.connText = document.querySelector("#conn-text");
  ui.liveDot = document.querySelector("#live-dot");
  ui.clock = document.querySelector("#clock");
  ui.rooms = document.querySelector("#rooms");
  ui.active = document.querySelector("#active");
  ui.activity = document.querySelector("#activity");
  ui.limit = document.querySelector("#limit");
  ui.countWork = document.querySelector("#count-work");
  ui.countWait = document.querySelector("#count-wait");
  ui.countError = document.querySelector("#count-error");
  ui.countRest = document.querySelector("#count-rest");
  ui.mode = "night";
  ui.tour = false;

  document.querySelector("#mode-day").addEventListener("click", () => {
    ui.mode = "day";
    document.querySelector("#mode-day").setAttribute("aria-pressed", "true");
    document.querySelector("#mode-night").setAttribute("aria-pressed", "false");
    sceneApi?.setMode("day");
  });
  document.querySelector("#mode-night").addEventListener("click", () => {
    ui.mode = "night";
    document.querySelector("#mode-night").setAttribute("aria-pressed", "true");
    document.querySelector("#mode-day").setAttribute("aria-pressed", "false");
    sceneApi?.setMode("night");
  });
  document.querySelector("#mode-tour").addEventListener("click", () => {
    ui.tour = !ui.tour;
    document.querySelector("#mode-tour").setAttribute("aria-pressed", ui.tour ? "true" : "false");
    sceneApi?.setTour(ui.tour);
  });

  tickClock();
  window.setInterval(tickClock, 1000);
  window.addEventListener("hashchange", () => {
    if (!isDemoSearch(location.search)) connectFromHash();
  });
  window.addEventListener("pagehide", stopNet);
  if (isDemoSearch(location.search)) startDemo();
  else connectFromHash();
}

if (typeof document !== "undefined") boot();

