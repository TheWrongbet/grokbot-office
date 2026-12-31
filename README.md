# Live office

An isometric office for a fleet of assistants, drawn in the browser with a vendored copy of three.js. It subscribes to a public [ntfy.sh](https://ntfy.sh) topic and stands each bot in the room the feed assigns. There is no build step. GitHub Pages can serve these files as they are.

## The topic stays in the link

The topic name is not in this repository. Put it in the URL fragment:

```
https://thewrongbet.github.io/grokbot-office/#your-topic
```

The fragment is not sent to GitHub Pages. The page does not write it to `localStorage`, `sessionStorage`, or a cookie, and it does not put it in the document title. Live feed calls go to `https://ntfy.sh/<topic>`. The page also reads `office-fallback.json` from this site. With no fragment, the page asks you to add one.

Anyone who knows the topic can publish to it. Every message is untrusted text. A bot becomes a link only when `chat` is exactly `grokbot://app/v1/agent?id=` followed by lowercase hex digits and dashes. Anything else is dropped. Colors must be hex. Status text is clipped to 80 characters.

## Preview

Open `?demo=1` for an invented office. That mode does not call ntfy.

```
https://thewrongbet.github.io/grokbot-office/?demo=1
```

Modules do not load from `file://`. Use Pages, or any static server, from this directory.

## Feed

1. `GET https://ntfy.sh/<topic>/json?poll=1&since=24h` (ntfy keeps roughly the last 12 hours).
2. `EventSource` at `https://ntfy.sh/<topic>/sse`, resumed with backoff after an error.

Each event's `message` field is a JSON string. Anything that does not parse is ignored. The latest message of each kind wins:

| Kind | Shape |
| --- | --- |
| Roster | `{"roster":["name"]}` |
| Looks | `{"looks":{"name":{"shape":"sphere","color":"#888888","accessory":"none","avatar":"a/0123456789ab.png"}}}` |
| Rooms | `{"rooms":{"name":"desk area"}}` |
| Chat | `{"chat":{"name":"grokbot://app/v1/agent?id=..."}}` |
| Status | `{"bot":"name","status":"working","step":"..."}` |
| Usage | `{"type":"usage","total_used_pct":37,"resets_at":"...","bots":{"name":4}}` |

Status is one of `working`, `idle`, `waiting_user`, `error`, `done`. An `avatar` is used only when it matches `a/` plus 12 lowercase hex characters and `.png`. Anything else is dropped and the bot gets an initials disc in its color. Portrait files live in `a/` under those opaque names. One furnished zone is drawn per distinct room, inside a single office shell. Day, Night, and Tour sit in the top bar. Drag orbits the camera and the scroll wheel zooms.

Topic names have to match ntfy's public topic rules: 1–64 characters, starting with a letter or number, then letters, numbers, `_`, or `-`.

## Encrypted fallback

ntfy keeps about 12 hours of messages, and the anonymous daily read limit can run out. When the live feed has no roster, the page loads `office-fallback.json`, decrypts it in the browser with the URL fragment, and renders through the same payload path as the feed. If the feed later delivers a roster, that live data wins. A missing file, a missing fragment, or a decrypt failure leaves the page as it was, with no extra error.

The file is JSON:

```json
{
  "v": 1,
  "alg": "AES-GCM",
  "kdf": "PBKDF2",
  "hash": "SHA-256",
  "iter": 210000,
  "salt": "<base64>",
  "iv": "<base64>",
  "data": "<base64 ciphertext>"
}
```

The browser derives an AES-GCM key from the fragment with PBKDF2-SHA-256, using the salt and iteration count in the file. The plaintext is `{"payloads":[...]}` where each item is a feed payload (`roster`, `looks`, `rooms`, `chat`, a status object, or usage). The page still sanitizes those payloads the same way it sanitizes ntfy messages.

Write a new file with a local plaintext JSON document and the fragment secret in `OFFICE_SECRET`. Do not commit the plaintext roster or the secret.

```
OFFICE_SECRET='your-topic' node encrypt-fallback.mjs roster.json office-fallback.json
```

`roster.json` can be either an array of feed payloads or an object with `roster`, and optionally `looks`, `rooms`, `chat`, `status`, and `usage`. Example with fake names:

```json
{
  "roster": ["Sample Alpha", "Sample Beta"],
  "looks": {
    "Sample Alpha": { "shape": "sphere", "color": "#e07a5f", "accessory": "glasses" }
  },
  "rooms": {
    "Sample Alpha": "desk area",
    "Sample Beta": "lounge"
  }
}
```

The `office-fallback.json` in this repository is sample ciphertext for the fake secret `test-office-secret`. Replace it with a file encrypted from the real fragment before relying on the fallback on the live site.

## Pages

`.github/workflows/pages.yml` deploys the site when it is on `main`. In the repository settings, set **Pages → Build and deployment → Source** to **GitHub Actions**.

To publish from the branch instead, set **Source** to **Deploy from a branch**, branch **main**, folder **/ (root)**. A `.nojekyll` file is included so Jekyll does not rewrite the site.

## Tests

```
node --test test/office.test.mjs test/fallback.test.mjs
```

No install and no build.
