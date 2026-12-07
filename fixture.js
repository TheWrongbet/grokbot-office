const ROSTER = [
  "Pip",
  "Nimbus",
  "Cinder",
  "Moss",
  "Quill",
  "Bramble",
  "Lumen",
  "Pebble",
  "Sable",
  "Juniper",
  "Cricket",
  "Harbor",
  "Tilda",
  "Wisp",
  "Marlowe",
  "Fenn",
  "Dot",
  "Hearth",
  "Ledger",
  "Maple",
];

const LOOKS = {
  Pip: { shape: "sphere", color: "#e07a5f", accessory: "glasses", avatar: "a/120d93aebe67.png" },
  Nimbus: { shape: "cloud", color: "#8ecae6", accessory: "none" },
  Cinder: { shape: "drop", color: "#e85d04", accessory: "torch", avatar: "a/ce4b27c95b33.png" },
  Moss: { shape: "clover", color: "#588157", accessory: "stem" },
  Quill: { shape: "rounded_square", color: "#6d597a", accessory: "none" },
  Bramble: { shape: "star4", color: "#bc6c25", accessory: "bow" },
  Lumen: { shape: "flower", color: "#f4a261", accessory: "antenna", avatar: "a/03775c286fff.png" },
  Sable: { shape: "bubble", color: "#457b9d", accessory: "glasses" },
  Juniper: { shape: "pill", color: "#2a9d8f", accessory: "none" },
  Cricket: { shape: "triangle", color: "#9b2226", accessory: "wings" },
  Harbor: { shape: "hexagon", color: "#1d3557", accessory: "hammer", avatar: "a/ad2f041f4f15.png" },
  Tilda: { shape: "sphere", color: "#f2cc8f", accessory: "none" },
  Wisp: { shape: "cloud", color: "#c9ada7", accessory: "antenna" },
  Marlowe: { shape: "rounded_square", color: "#81b29a", accessory: "none" },
  Fenn: { shape: "flower", color: "#e9c46a", accessory: "compass" },
  Dot: { shape: "pill", color: "#adb5bd", accessory: "none" },
  Hearth: { shape: "drop", color: "#d4a373", accessory: "flame" },
  Ledger: { shape: "hexagon", color: "#40916c", accessory: "glasses" },
  Maple: { shape: "clover", color: "#b5838d", accessory: "bow" },
};

const ROOMS = {
  Pip: "desk area",
  Dot: "desk area",
  Fenn: "desk area",
  Tilda: "desk area",
  Lumen: "research corner",
  Moss: "research corner",
  Quill: "research corner",
  Juniper: "coffee bar",
  Hearth: "coffee bar",
  Pebble: "coffee bar",
  Cinder: "workshop",
  Harbor: "workshop",
  Sable: "trading floor",
  Marlowe: "trading floor",
  Ledger: "trading floor",
  Nimbus: "lounge",
  Wisp: "lounge",
  Maple: "lounge",
  Cricket: "mail room",
  Bramble: "manager's office",
};

const LONG_STEP = "Pulling espresso, wiping the counter, and leaving a note about the afternoon roast for the next person";

function chatLink(n) {
  const tail = n.toString(16).padStart(12, "0");
  return `grokbot://app/v1/agent?id=aaaaaaa${n}-bbbb-4ccc-8ddd-${tail}`;
}

export function buildFixture(now = Date.now()) {
  const at = (secondsAgo) => Math.floor(now / 1000) - secondsAgo;
  const events = [];
  const push = (id, secondsAgo, payload, event = "message") => {
    events.push({
      id,
      time: at(secondsAgo),
      event,
      message: JSON.stringify(payload),
    });
  };

  events.push({ id: "fx-noise", time: at(9000), event: "message", message: "not-json{" });
  events.push({
    id: "fx-keep",
    time: at(8990),
    event: "keepalive",
    message: JSON.stringify({ roster: ["Ghost"] }),
  });

  push("fx-roster", 8000, { roster: ROSTER });
  push("fx-looks", 7900, { looks: LOOKS });
  push("fx-rooms", 7800, { rooms: ROOMS });

  const chat = {};
  ROSTER.forEach((name, index) => {
    if (name === "Sable" || name === "Pebble") return;
    chat[name] = chatLink(index + 1);
  });
  chat.Sable = "https://evil.example/phish";
  push("fx-chat", 7700, { chat });

  push("fx-usage", 7600, {
    type: "usage",
    total_used_pct: 37,
    resets_at: new Date(now + 5 * 60 * 60 * 1000).toISOString(),
    bots: {
      Pip: 12,
      Lumen: 22,
      Juniper: 8,
      Cinder: 41,
      Sable: 4,
      Moss: 1,
      Marlowe: 16,
      Wisp: 9,
    },
  });

  const statuses = [
    ["Pip", "idle", "Still stretching", 4000],
    ["Pip", "working", "Sorting the morning notes", 40],
    ["Nimbus", "idle", "Watching the lounge light", 90],
    ["Cinder", "working", "Warming the workshop lamps", 25],
    ["Moss", "idle", "Dozing by the window", 3 * 60 * 60],
    ["Quill", "waiting_user", "Needs a yes on the draft", 180],
    ["Bramble", "done", "Left a summary on the desk", 600],
    ["Lumen", "working", "Cross-checking a citation", 15],
    ["Pebble", "idle", "Waiting by the cups", 50 * 60],
    ["Sable", "error", "The feed returned an error", 70],
    ["Juniper", "working", LONG_STEP, 12],
    ["Cricket", "waiting_user", "Holding the outgoing pile", 240],
    ["Harbor", "done", "Hung the tools back up", 800],
    ["Tilda", "idle", "Quiet at the side desk", 20 * 60],
    ["Wisp", "working", "Listening for the next ping", 8],
    ["Marlowe", "done", "Closed the day's ledger", 1200],
    ["Fenn", "error", "Could not read the last slip", 100],
    ["Dot", "idle", "Resting a pencil", 30],
    ["Hearth", "working", "Keeping the kettle warm", 55],
    ["Ledger", "done", "Filed the green slips", 400],
    ["Maple", "idle", "Curled up on the sofa", 6 * 60],
  ];
  statuses.forEach(([name, status, step, ago], index) => {
    push(`fx-st-${index}`, ago, { bot: name, status, step });
  });
  push("fx-bad-status", 5, { bot: "Pip", status: "pwned", step: "<img src=x>" });
  return events;
}

export { LONG_STEP };
