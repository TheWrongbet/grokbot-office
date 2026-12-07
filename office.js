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

const ROOM_ORDER = [
  "desk area",
  "research corner",
  "coffee bar",
  "kitchen",
  "workshop",
  "trading floor",
  "lounge",
  "mail room",
  "manager's office",
  "clinic",
  "open floor",
];

const FACE_Y = {
  sphere: 50,
  rounded_square: 52,
  cloud: 54,
  star4: 50,
  clover: 48,
  bubble: 46,
  flower: 52,
  drop: 58,
  pill: 50,
  triangle: 62,
  hexagon: 52,
};

const SVG_NS = "http://www.w3.org/2000/svg";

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
  if (text.includes("coffee") || text.includes("kitchen")) return "coffee";
  if (text.includes("research") || text.includes("library") || text.includes("writing")) return "research";
  if (text.includes("mail")) return "mail";
  if (text.includes("trad") || text.includes("market")) return "trading";
  if (text.includes("lounge") || text.includes("sofa")) return "lounge";
  if (text.includes("workshop") || text.includes("lab")) return "workshop";
  if (text.includes("clinic") || text.includes("infirmary")) return "clinic";
  if (text.includes("manager")) return "manager";
  return "desk";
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

function svgEl(name, attrs) {
  const node = document.createElementNS(SVG_NS, name);
  for (const [key, value] of Object.entries(attrs || {})) {
    if (value === undefined || value === null) continue;
    node.setAttribute(key, String(value));
  }
  return node;
}

function paint(parent, items) {
  for (const [tag, attrs] of items) parent.append(svgEl(tag, attrs));
}

const SHELL = [
  ["rect", { width: 360, height: 110, class: "scene-wall" }],
  ["rect", { y: 64, width: 360, height: 46, class: "scene-floor" }],
  ["rect", { y: 62, width: 360, height: 4, class: "scene-trim" }],
];

function windowAt(x) {
  return [
    ["rect", { x, y: 14, width: 52, height: 34, rx: 3, class: "scene-glass" }],
    ["path", { d: `M${x + 26} 14 V48 M${x} 31 H${x + 52}`, class: "scene-mullion" }],
  ];
}

function plantAt(x) {
  return [
    ["ellipse", { cx: x + 8, cy: 70, rx: 7, ry: 5, class: "scene-leaf sway" }],
    ["ellipse", { cx: x + 18, cy: 66, rx: 8, ry: 6, class: "scene-leaf-deep" }],
    ["ellipse", { cx: x + 12, cy: 74, rx: 11, ry: 6, class: "scene-leaf" }],
    ["rect", { x: x + 6, y: 78, width: 14, height: 12, rx: 2, class: "scene-pot" }],
  ];
}

const SCENES = {
  desk: [
    ...windowAt(18),
    ...plantAt(312),
    ["rect", { x: 86, y: 78, width: 170, height: 14, rx: 3, class: "scene-wood" }],
    ["rect", { x: 108, y: 80, width: 40, height: 10, class: "scene-wood-deep" }],
    ["rect", { x: 148, y: 40, width: 46, height: 28, rx: 3, class: "scene-metal" }],
    ["rect", { x: 152, y: 44, width: 38, height: 18, rx: 2, class: "scene-glass" }],
    ["rect", { x: 168, y: 68, width: 6, height: 12, class: "scene-metal" }],
    ["circle", { cx: 236, cy: 76, r: 7, class: "scene-lamp lamp-glow" }],
    ["rect", { x: 230, y: 82, width: 12, height: 8, rx: 2, class: "scene-pot" }],
  ],
  research: [
    ...windowAt(250),
    ["rect", { x: 24, y: 28, width: 92, height: 64, rx: 2, class: "scene-wood-deep" }],
    ["rect", { x: 30, y: 36, width: 10, height: 22, class: "book-a" }],
    ["rect", { x: 42, y: 34, width: 8, height: 24, class: "book-b" }],
    ["rect", { x: 52, y: 38, width: 12, height: 20, class: "book-c" }],
    ["rect", { x: 66, y: 33, width: 9, height: 25, class: "book-d" }],
    ["rect", { x: 78, y: 37, width: 11, height: 21, class: "book-e" }],
    ["rect", { x: 32, y: 66, width: 14, height: 18, class: "book-b" }],
    ["rect", { x: 48, y: 68, width: 16, height: 16, class: "book-a" }],
    ["rect", { x: 66, y: 64, width: 12, height: 20, class: "book-c" }],
    ["rect", { x: 140, y: 72, width: 70, height: 16, rx: 2, class: "scene-wood" }],
    ["circle", { cx: 168, cy: 64, r: 10, class: "scene-lamp lamp-glow" }],
    ["rect", { x: 164, y: 74, width: 8, height: 14, class: "scene-wood-deep" }],
    ...plantAt(206),
  ],
  coffee: [
    ["rect", { x: 20, y: 70, width: 250, height: 18, rx: 3, class: "scene-wood" }],
    ["rect", { x: 20, y: 64, width: 250, height: 8, class: "scene-wood-deep" }],
    ["circle", { cx: 58, cy: 60, r: 10, class: "scene-paper" }],
    ["circle", { cx: 86, cy: 62, r: 8, class: "scene-paper" }],
    ["rect", { x: 112, y: 50, width: 18, height: 22, rx: 4, class: "scene-pot" }],
    ["circle", { cx: 160, cy: 58, r: 9, class: "scene-lamp" }],
    ["circle", { cx: 184, cy: 60, r: 7, class: "scene-wait" }],
    ["rect", { x: 210, y: 54, width: 28, height: 16, rx: 8, class: "scene-paper" }],
    ["rect", { x: 292, y: 24, width: 46, height: 58, rx: 4, class: "scene-metal" }],
    ["rect", { x: 298, y: 30, width: 34, height: 16, rx: 2, class: "scene-glass" }],
    ["circle", { cx: 308, cy: 62, r: 4, class: "scene-lamp lamp-glow" }],
  ],
  lounge: [
    ["ellipse", { cx: 130, cy: 98, rx: 78, ry: 8, class: "scene-wood" }],
    ["rect", { x: 34, y: 72, width: 168, height: 20, rx: 10, class: "scene-done" }],
    ["rect", { x: 46, y: 62, width: 40, height: 16, rx: 6, class: "scene-glass" }],
    ["rect", { x: 94, y: 62, width: 40, height: 16, rx: 6, class: "scene-glass" }],
    ["rect", { x: 142, y: 62, width: 40, height: 16, rx: 6, class: "scene-glass" }],
    ["rect", { x: 26, y: 66, width: 16, height: 28, rx: 6, class: "scene-done" }],
    ["rect", { x: 194, y: 66, width: 16, height: 28, rx: 6, class: "scene-done" }],
    ["circle", { cx: 248, cy: 86, r: 14, class: "scene-wood" }],
    ["circle", { cx: 248, cy: 70, r: 5, class: "scene-lamp lamp-glow" }],
    ...windowAt(286),
    ...plantAt(318),
  ],
  mail: [
    ["rect", { x: 28, y: 22, width: 150, height: 70, rx: 3, class: "scene-wood" }],
    ["rect", { x: 36, y: 30, width: 40, height: 24, class: "scene-paper" }],
    ["rect", { x: 82, y: 30, width: 40, height: 24, class: "scene-paper" }],
    ["rect", { x: 128, y: 30, width: 40, height: 24, class: "scene-paper" }],
    ["rect", { x: 36, y: 60, width: 40, height: 24, class: "scene-paper" }],
    ["rect", { x: 82, y: 60, width: 40, height: 24, class: "scene-paper" }],
    ["rect", { x: 128, y: 60, width: 40, height: 24, class: "scene-paper" }],
    ["rect", { x: 200, y: 58, width: 46, height: 28, rx: 2, class: "scene-paper" }],
    ["path", { d: "M200 58 L223 74 L246 58", class: "scene-mullion" }],
    ["rect", { x: 260, y: 48, width: 36, height: 36, rx: 2, class: "scene-paper" }],
    ["path", { d: "M260 48 L278 64 L296 48", class: "scene-mullion" }],
    ...plantAt(312),
  ],
  trading: [
    ["rect", { x: 24, y: 24, width: 200, height: 68, rx: 4, class: "scene-wood-deep" }],
    ["rect", { x: 40, y: 58, width: 16, height: 24, class: "scene-good" }],
    ["rect", { x: 64, y: 44, width: 16, height: 38, class: "scene-done" }],
    ["rect", { x: 88, y: 50, width: 16, height: 32, class: "scene-wait" }],
    ["rect", { x: 112, y: 36, width: 16, height: 46, class: "scene-good" }],
    ["rect", { x: 136, y: 48, width: 16, height: 34, class: "scene-bad" }],
    ["rect", { x: 160, y: 40, width: 16, height: 42, class: "scene-done" }],
    ["rect", { x: 240, y: 70, width: 90, height: 18, rx: 3, class: "scene-wood" }],
    ["rect", { x: 258, y: 46, width: 54, height: 24, rx: 2, class: "scene-metal" }],
    ["rect", { x: 262, y: 50, width: 46, height: 14, class: "scene-glass" }],
  ],
  manager: [
    ...windowAt(24),
    ["rect", { x: 100, y: 74, width: 160, height: 16, rx: 3, class: "scene-wood-deep" }],
    ["rect", { x: 118, y: 48, width: 70, height: 26, rx: 2, class: "scene-paper" }],
    ["rect", { x: 200, y: 56, width: 28, height: 18, rx: 2, class: "scene-lamp" }],
    ["circle", { cx: 250, cy: 66, r: 14, class: "scene-wood" }],
    ["rect", { x: 242, y: 78, width: 16, height: 12, class: "scene-metal" }],
    ["circle", { cx: 154, cy: 40, r: 8, class: "scene-lamp lamp-glow" }],
    ...plantAt(300),
  ],
  workshop: [
    ["rect", { x: 16, y: 30, width: 70, height: 52, rx: 2, class: "scene-wood" }],
    ["circle", { cx: 32, cy: 44, r: 3, class: "scene-metal" }],
    ["circle", { cx: 48, cy: 44, r: 3, class: "scene-metal" }],
    ["circle", { cx: 64, cy: 44, r: 3, class: "scene-metal" }],
    ["circle", { cx: 32, cy: 60, r: 3, class: "scene-metal" }],
    ["circle", { cx: 48, cy: 60, r: 3, class: "scene-metal" }],
    ["rect", { x: 110, y: 72, width: 150, height: 16, rx: 2, class: "scene-wood-deep" }],
    ["rect", { x: 150, y: 58, width: 34, height: 8, rx: 1, class: "ink" }],
    ["rect", { x: 162, y: 64, width: 6, height: 14, class: "ink" }],
    ["circle", { cx: 210, cy: 46, r: 12, class: "scene-lamp lamp-glow" }],
    ["rect", { x: 206, y: 18, width: 8, height: 28, class: "scene-metal" }],
    ...plantAt(300),
  ],
  clinic: [
    ...windowAt(250),
    ["rect", { x: 36, y: 70, width: 120, height: 18, rx: 8, class: "scene-paper" }],
    ["rect", { x: 36, y: 62, width: 40, height: 12, rx: 4, class: "scene-done" }],
    ["rect", { x: 180, y: 36, width: 8, height: 28, rx: 2, class: "scene-bad" }],
    ["rect", { x: 170, y: 46, width: 28, height: 8, rx: 2, class: "scene-bad" }],
    ...plantAt(300),
  ],
};

function addEye(group, cx, y) {
  const pos = svgEl("g", { transform: `translate(${cx} ${y})` });
  const blink = svgEl("g", { class: "eye" });
  blink.append(svgEl("ellipse", { cx: 0, cy: 0, rx: 5, ry: 5.6, class: "eye-white" }));
  blink.append(svgEl("circle", { cx: 1.1, cy: 0.6, r: 2.1, class: "pupil" }));
  pos.append(blink);
  group.append(pos);
}

function addFace(group, y) {
  addEye(group, 40, y);
  addEye(group, 60, y);
  group.append(svgEl("path", { d: `M43 ${y + 11} Q50 ${y + 17} 57 ${y + 11}`, class: "smile" }));
}

function addHighlight(group, cx, cy) {
  group.append(svgEl("ellipse", { cx, cy, rx: 9, ry: 5.5, class: "gloss" }));
}

function drawShape(group, shape, color) {
  const edge = shadeHex(color, -42);
  const common = { fill: color, stroke: edge, "stroke-width": 2, "stroke-linejoin": "round" };
  if (shape === "sphere" || shape === "bubble") {
    group.append(svgEl("circle", { cx: 50, cy: shape === "bubble" ? 46 : 50, r: 28, ...common }));
    addHighlight(group, 40, shape === "bubble" ? 36 : 40);
    if (shape === "bubble") {
      group.append(svgEl("circle", { cx: 74, cy: 70, r: 8, ...common }));
      group.append(svgEl("circle", { cx: 84, cy: 82, r: 4, ...common }));
    }
    return;
  }
  if (shape === "rounded_square") {
    group.append(svgEl("rect", { x: 22, y: 24, width: 56, height: 56, rx: 16, ...common }));
    addHighlight(group, 38, 36);
    return;
  }
  if (shape === "pill") {
    group.append(svgEl("rect", { x: 18, y: 30, width: 64, height: 42, rx: 21, ...common }));
    addHighlight(group, 36, 42);
    return;
  }
  if (shape === "triangle") {
    group.append(svgEl("polygon", { points: "50,16 88,82 12,82", ...common }));
    return;
  }
  if (shape === "hexagon") {
    const points = [];
    for (let i = 0; i < 6; i += 1) {
      const angle = (Math.PI / 180) * (60 * i - 30);
      points.push(`${(50 + 30 * Math.cos(angle)).toFixed(1)},${(52 + 30 * Math.sin(angle)).toFixed(1)}`);
    }
    group.append(svgEl("polygon", { points: points.join(" "), ...common }));
    addHighlight(group, 40, 40);
    return;
  }
  if (shape === "drop") {
    group.append(svgEl("path", {
      d: "M50 14 C50 14 80 46 80 64 A30 30 0 1 1 20 64 C20 46 50 14 50 14 Z",
      ...common,
    }));
    addHighlight(group, 40, 58);
    return;
  }
  if (shape === "cloud") {
    group.append(svgEl("path", {
      d: "M32 66 C18 66 16 50 30 48 C30 34 46 30 54 40 C64 28 82 34 80 50 C94 52 92 70 76 70 C70 80 38 78 32 66 Z",
      ...common,
    }));
    return;
  }
  if (shape === "star4") {
    group.append(svgEl("path", {
      d: "M50 14 L58 42 L88 50 L58 58 L50 88 L42 58 L12 50 L42 42 Z",
      ...common,
    }));
    return;
  }
  if (shape === "clover") {
    for (const [cx, cy] of [[50, 34], [34, 50], [66, 50], [50, 64]]) {
      group.append(svgEl("circle", { cx, cy, r: 14, ...common }));
    }
    group.append(svgEl("rect", { x: 47, y: 74, width: 6, height: 14, rx: 2, fill: edge }));
    return;
  }
  if (shape === "flower") {
    for (let i = 0; i < 6; i += 1) {
      group.append(svgEl("ellipse", {
        cx: 50,
        cy: 26,
        rx: 8,
        ry: 14,
        fill: color,
        stroke: edge,
        "stroke-width": 1.4,
        transform: `rotate(${i * 60} 50 52)`,
      }));
    }
    group.append(svgEl("circle", { cx: 50, cy: 52, r: 12, fill: shadeHex(color, 28), stroke: edge, "stroke-width": 1.5 }));
  }
}

function addAccessory(group, accessory, faceY) {
  if (!accessory || accessory === "none") return;
  if (accessory === "glasses") {
    group.append(svgEl("circle", { cx: 40, cy: faceY, r: 8, fill: "none", stroke: "#2c241b", "stroke-width": 1.8 }));
    group.append(svgEl("circle", { cx: 60, cy: faceY, r: 8, fill: "none", stroke: "#2c241b", "stroke-width": 1.8 }));
    group.append(svgEl("path", { d: `M48 ${faceY} H52`, stroke: "#2c241b", "stroke-width": 1.8 }));
    group.append(svgEl("path", { d: `M32 ${faceY} H24 M68 ${faceY} H76`, stroke: "#2c241b", "stroke-width": 1.6 }));
    return;
  }
  if (accessory === "bow") {
    group.append(svgEl("ellipse", { cx: 40, cy: 20, rx: 10, ry: 6, class: "bow" }));
    group.append(svgEl("ellipse", { cx: 60, cy: 20, rx: 10, ry: 6, class: "bow" }));
    group.append(svgEl("circle", { cx: 50, cy: 20, r: 3.4, class: "bow-knot" }));
    return;
  }
  if (accessory === "antenna") {
    group.append(svgEl("path", { d: "M50 24 V8", stroke: "#2c241b", "stroke-width": 2, "stroke-linecap": "round" }));
    group.append(svgEl("circle", { cx: 50, cy: 7, r: 4, class: "flame" }));
    return;
  }
  if (accessory === "stem") {
    group.append(svgEl("path", { d: "M50 28 V10", stroke: "#2c241b", "stroke-width": 2, "stroke-linecap": "round" }));
    group.append(svgEl("ellipse", { cx: 58, cy: 14, rx: 7, ry: 4, class: "leaf-bit" }));
    return;
  }
  if (accessory === "torch" || accessory === "flame") {
    group.append(svgEl("rect", { x: 76, y: 40, width: 4, height: 22, rx: 1, class: "ink" }));
    group.append(svgEl("ellipse", { cx: 78, cy: 34, rx: 6, ry: 8, class: "flame" }));
    group.append(svgEl("ellipse", { cx: 78, cy: 36, rx: 3, ry: 4, class: "flame-core" }));
    return;
  }
  if (accessory === "wings") {
    group.append(svgEl("path", { d: "M24 50 C8 40 8 62 22 66 C14 54 16 46 24 50 Z", class: "wing" }));
    group.append(svgEl("path", { d: "M76 50 C92 40 92 62 78 66 C86 54 84 46 76 50 Z", class: "wing" }));
    return;
  }
  if (accessory === "hammer") {
    group.append(svgEl("rect", { x: 74, y: 36, width: 16, height: 7, rx: 1.5, class: "ink" }));
    group.append(svgEl("rect", { x: 80, y: 42, width: 4, height: 20, rx: 1, class: "ink" }));
    return;
  }
  if (accessory === "mask") {
    group.append(svgEl("rect", { x: 28, y: faceY - 7, width: 44, height: 14, rx: 7, class: "mask-band" }));
    group.append(svgEl("circle", { cx: 40, cy: faceY, r: 3, class: "mask-slit" }));
    group.append(svgEl("circle", { cx: 60, cy: faceY, r: 3, class: "mask-slit" }));
    return;
  }
  if (accessory === "helmet") {
    group.append(svgEl("path", {
      d: "M26 46 Q50 12 74 46",
      fill: "none",
      stroke: "#2c241b",
      "stroke-width": 5,
      "stroke-linecap": "round",
    }));
    group.append(svgEl("rect", { x: 46, y: 16, width: 8, height: 10, rx: 2, class: "ink" }));
    return;
  }
  if (accessory === "eyes") {
    for (const cx of [32, 50, 68]) {
      group.append(svgEl("circle", { cx, cy: faceY - 16, r: 4.2, class: "eye-white" }));
      group.append(svgEl("circle", { cx: cx + 1, cy: faceY - 15, r: 1.7, class: "pupil" }));
    }
    return;
  }
  if (accessory === "spark") {
    group.append(svgEl("path", { d: "M78 18 L81 26 L89 28 L81 30 L78 38 L75 30 L67 28 L75 26 Z", class: "flame" }));
    return;
  }
  if (accessory === "wreath") {
    group.append(svgEl("path", {
      d: "M30 34 Q50 8 70 34",
      fill: "none",
      stroke: "#4f6b46",
      "stroke-width": 4,
      "stroke-linecap": "round",
    }));
    return;
  }
  if (accessory === "tiara") {
    group.append(svgEl("path", { d: "M30 28 H70 L62 16 L50 26 L38 14 L30 28 Z", class: "bow-knot" }));
    return;
  }
  if (accessory === "trident") {
    group.append(svgEl("path", {
      d: "M80 20 V62 M72 20 V32 M88 20 V32 M72 32 H88",
      fill: "none",
      stroke: "#2c241b",
      "stroke-width": 2,
      "stroke-linecap": "round",
    }));
    return;
  }
  group.append(svgEl("circle", { cx: 78, cy: 22, r: 8, class: "pin-face" }));
  group.append(svgEl("circle", { cx: 78, cy: 22, r: 2.4, class: "pin-dot" }));
}

function appendBotGraphic(parent, look, delay) {
  const svg = svgEl("svg", { viewBox: "0 0 100 100", "aria-hidden": "true", focusable: "false" });
  svg.style.setProperty("--blink", `${(delay * 0.73).toFixed(2)}s`);
  const shape = SHAPES.has(look.shape) ? look.shape : "sphere";
  const color = sanitizeColor(look.color);
  svg.append(svgEl("ellipse", { cx: 50, cy: 92, rx: 22, ry: 5, class: "shadow" }));
  drawShape(svg, shape, color);
  const faceY = FACE_Y[shape] || 50;
  addFace(svg, faceY);
  addAccessory(svg, look.accessory, faceY);
  parent.append(svg);
}

function appendScene(parent, kind) {
  const svg = svgEl("svg", {
    viewBox: "0 0 360 110",
    class: "room-scene",
    "aria-hidden": "true",
    focusable: "false",
  });
  paint(svg, SHELL);
  paint(svg, SCENES[kind] || SCENES.desk);
  parent.append(svg);
}

function htmlEl(tag, className) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  return node;
}

const DEFAULT_LOOK = { shape: "sphere", color: DEFAULT_COLOR, accessory: "none" };

function nameDelay(name) {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) hash = (hash * 33 + name.charCodeAt(i)) >>> 0;
  return (hash % 28) / 10;
}

const ui = {
  conn: null,
  connText: null,
  usage: null,
  usageFill: null,
  usagePct: null,
  usageReset: null,
  gate: null,
  gateTitle: null,
  gateBody: null,
  floor: null,
  phase: "idle",
};

const botNodes = new Map();
let state = createState();
let structureKey = "";
let generation = 0;
let source = null;
let retryTimer = null;
let attempt = 0;
let lastId = "";

function setConn(mode, text) {
  ui.conn.dataset.state = mode;
  ui.connText.textContent = text;
}

function showGate(mode) {
  if (mode === "off") {
    ui.gate.hidden = true;
    ui.floor.hidden = false;
    return;
  }
  ui.floor.hidden = true;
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

function buildFloor() {
  botNodes.clear();
  ui.floor.replaceChildren();
  const groups = groupRoster(state);
  if (!groups.length) {
    const note = htmlEl("p", "waiting");
    note.textContent = ui.phase === "loading"
      ? "Loading the last day of messages…"
      : ui.phase === "demo"
        ? "Opening the demo office…"
        : "Waiting for a roster…";
    ui.floor.append(note);
    return;
  }
  for (const [room, names] of groups) {
    const card = htmlEl("article", `room kind-${roomKind(room)}${names.length >= 5 ? " room-wide" : ""}`);
    const sceneWrap = htmlEl("div", "scene-wrap");
    appendScene(sceneWrap, roomKind(room));
    card.append(sceneWrap);

    const head = htmlEl("div", "room-head");
    const title = htmlEl("h2", "room-title");
    title.textContent = room;
    const count = htmlEl("span", "count");
    count.textContent = String(names.length);
    head.append(title, count);
    card.append(head);

    const bots = htmlEl("div", "bots");
    for (const name of names) {
      const link = state.chat[name];
      const linked = isSafeChatLink(link);
      const bot = htmlEl(linked ? "a" : "div", linked ? "bot has-link" : "bot");
      if (linked) {
        bot.setAttribute("href", link);
        bot.rel = "noopener";
      }
      const delay = nameDelay(name);
      const bubble = htmlEl("div", "bubble status-unknown");
      const step = htmlEl("p", "step");
      const ago = htmlEl("time", "ago");
      bubble.append(step, ago);

      const lift = htmlEl("div", "lift");
      const figure = htmlEl("div", "figure");
      figure.style.setProperty("--bob", `${delay.toFixed(2)}s`);
      const look = state.looks[name] || DEFAULT_LOOK;
      appendBotGraphic(figure, look, delay);
      lift.append(figure);

      const plate = htmlEl("div", "nameplate");
      const label = htmlEl("span", "name");
      label.textContent = name;
      label.title = name;
      const pip = htmlEl("span", "usage-pip");
      const pipFill = htmlEl("span", "usage-pip-fill");
      pip.hidden = true;
      pip.append(pipFill);
      plate.append(label, pip);

      bot.append(bubble, lift, plate);
      bots.append(bot);
      botNodes.set(name, { root: bot, bubble, step, ago, pip, pipFill });
    }
    card.append(bots);
    ui.floor.append(card);
  }
}

function patchBots(now = Date.now()) {
  for (const name of state.roster) {
    const node = botNodes.get(name);
    if (!node) continue;
    const entry = state.status[name];
    const status = entry ? entry.status : "unknown";
    node.root.dataset.status = status === "unknown" ? "quiet" : status;
    node.root.style.opacity = String(entry ? idleOpacity(entry.status, entry.time, now) : 1);
    node.bubble.className = `bubble status-${status}`;
    const step = entry && entry.step ? entry.step : (STATUS_LABEL[status] || "No news yet");
    node.step.textContent = step;
    if (entry && entry.time) {
      node.ago.textContent = formatAgo(entry.time, now);
      node.ago.dateTime = new Date(entry.time * 1000).toISOString();
    } else {
      node.ago.textContent = "";
      node.ago.dateTime = "";
    }
    const pct = state.usage ? state.usage.bots[name] : undefined;
    if (pct == null) {
      node.pip.hidden = true;
      node.pip.removeAttribute("title");
    } else {
      node.pip.hidden = false;
      node.pipFill.style.width = `${pct}%`;
      node.pip.title = `Usage ${formatPct(pct)}`;
    }
  }
}

function patchUsage(now = new Date()) {
  if (!state.usage) {
    ui.usage.hidden = true;
    ui.usage.removeAttribute("aria-label");
    return;
  }
  ui.usage.hidden = false;
  ui.usageFill.style.width = `${state.usage.total}%`;
  ui.usagePct.textContent = formatPct(state.usage.total);
  ui.usageReset.textContent = formatReset(state.usage.resetsAt, now);
  ui.usage.setAttribute("aria-label", `Fleet usage ${formatPct(state.usage.total)}`);
}

function render() {
  const signature = structureSignature();
  if (signature !== structureKey) {
    structureKey = signature;
    buildFloor();
  }
  patchBots();
  patchUsage();
}

function resetOffice() {
  state = createState();
  structureKey = "";
  lastId = "";
  botNodes.clear();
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
    applyNtfyEvent(state, event);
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
    ui.phase = "live";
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
    if (applyNtfyEvent(state, event)) render();
  };
  stream.onerror = () => {
    stream.close();
    if (source === stream) source = null;
    if (gen !== generation) return;
    ui.phase = "retry";
    setConn("wait", "Reconnecting…");
    schedule(() => openStream(topic, gen), gen);
  };
}

async function openTopic(topic, gen) {
  const urls = feedUrls(topic);
  if (!urls || gen !== generation) return;
  ui.phase = "loading";
  setConn("wait", "Loading recent messages…");
  render();
  try {
    const response = await fetch(urls.poll, {
      cache: "no-store",
      referrerPolicy: "no-referrer",
      signal: AbortSignal.timeout(20000),
    });
    if (gen !== generation) return;
    if (!response.ok) {
      ui.phase = "retry";
      setConn("bad", response.status === 401 || response.status === 403
        ? "That topic is not public"
        : "Could not open the topic");
      schedule(() => openTopic(topic, gen), gen);
      return;
    }
    ingestNdjson(await response.text());
    if (gen !== generation) return;
    ui.phase = "live";
    render();
    attempt = 0;
    openStream(topic, gen);
  } catch {
    if (gen !== generation) return;
    ui.phase = "retry";
    setConn("wait", "Reconnecting…");
    schedule(() => openTopic(topic, gen), gen);
  }
}

function connectFromHash() {
  stopNet();
  resetOffice();
  const parsed = topicFromHash(location.hash);
  if (!parsed.topic && !parsed.error) {
    ui.phase = "idle";
    setConn("idle", "Add your topic after #");
    showGate("need-topic");
    ui.usage.hidden = true;
    return;
  }
  if (parsed.error) {
    ui.phase = "idle";
    setConn("bad", "Check the topic after #");
    showGate("bad-topic");
    ui.usage.hidden = true;
    return;
  }
  showGate("off");
  const gen = generation;
  openTopic(parsed.topic, gen);
}

async function startDemo() {
  stopNet();
  resetOffice();
  showGate("off");
  ui.phase = "demo";
  setConn("demo", "Demo office");
  render();
  try {
    const fixture = await import("./fixture.js");
    for (const event of fixture.buildFixture(Date.now())) applyNtfyEvent(state, event);
    render();
  } catch {
    setConn("bad", "Demo fixture failed to load");
  }
}

function boot() {
  ui.conn = document.querySelector("#conn");
  ui.connText = document.querySelector("#conn-text");
  ui.usage = document.querySelector("#usage");
  ui.usageFill = document.querySelector("#usage-fill");
  ui.usagePct = document.querySelector("#usage-pct");
  ui.usageReset = document.querySelector("#usage-reset");
  ui.gate = document.querySelector("#gate");
  ui.gateTitle = document.querySelector("#gate-title");
  ui.gateBody = document.querySelector("#gate-body");
  ui.floor = document.querySelector("#floor");

  const demo = isDemoSearch(location.search);
  if (demo) startDemo();
  else connectFromHash();

  window.addEventListener("hashchange", () => {
    if (!isDemoSearch(location.search)) connectFromHash();
  });
  window.addEventListener("pagehide", stopNet);
  window.setInterval(() => {
    if (ui.floor && !ui.floor.hidden) {
      patchBots();
      patchUsage();
    }
  }, 15000);
}

if (typeof document !== "undefined") boot();
