# Live office

An isometric office for a fleet of assistants, drawn in the browser with a vendored copy of three.js. It subscribes to a public [ntfy.sh](https://ntfy.sh) topic and stands each bot in the room the feed assigns. There is no build step. GitHub Pages can serve these files as they are.

## The topic stays in the link

The topic name is not in this repository. Put it in the URL fragment:

```
https://thewrongbet.github.io/grokbot-office/#your-topic
```

The fragment is not sent to GitHub Pages. The page does not write it to `localStorage`, `sessionStorage`, or a cookie, and it does not put it in the document title. The only network calls are to `https://ntfy.sh/<topic>`. With no fragment, the page asks you to add one.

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

## Pages

`.github/workflows/pages.yml` deploys the site when it is on `main`. In the repository settings, set **Pages → Build and deployment → Source** to **GitHub Actions**.

To publish from the branch instead, set **Source** to **Deploy from a branch**, branch **main**, folder **/ (root)**. A `.nojekyll` file is included so Jekyll does not rewrite the site.

## Tests

```
node --test test/office.test.mjs
```

No install and no build.
