# WCala's skills

**English** · [Italiano](README.it.md)

The skill catalog for [Personal](https://github.com/WCala/personal-app), an app that hosts
small programs (skills) downloaded from GitHub repositories and opened inside the app. The
app already uses this catalog as its default repository. If you removed it, add it again in
the app's Settings: `WCala/personal-skills`.

This file is also the guide for anyone who wants to write a skill or publish a catalog.

## The skills in this catalog

| Skill | What it does | Permissions |
| --- | --- | --- |
| [Blocco note](skills/blocco-note) | Quick notes, saved in the app. | None |
| [Lista desideri](skills/lista-desideri) | The games you want to buy, on every platform, with the cheapest offer on Allkeyshop you can use in your country. Settings: shops (official, preferred, avoided), threshold for the official store. Needs Personal 0.1.7. | Network: `www.allkeyshop.com`, `cdn.allkeyshop.com`. Site opened inside the app: `www.allkeyshop.com` |

The skills' interface and their README files (which the app shows as the description) are
in Italian.

## How a catalog repository is organized

Any repository laid out like this one can be a catalog:

```
catalog.json            name of the catalog and who maintains it (optional)
index.json              the list the app reads (generated: do not edit it by hand)
index.signed.json       index.json signed by the maintainer (see «Signing a catalog»)
skills/<id>/            one folder per skill: manifest.json, README.md, icon, page
scripts/build-index.mjs the script that generates index.json
scripts/sign-index.mjs  the script that signs it
.gitattributes          * -text: files reach the app byte for byte
```

- **`catalog.json`**: `{ "name": "…", "maintainer": "…" }`, each up to 80 characters. The
  app shows them next to the skills.
- **`index.json`**: for every skill, its manifest plus the list of its files with size and
  sha256. The app reads it first, and after each download it checks every file against
  it: a file that does not match cancels the installation, and the previous version stays.
  Generate it with `node scripts/build-index.mjs`; `node scripts/build-index.mjs --check`
  only checks, and exits with an error if it needs regenerating. The script reads the
  folder, not the commit, and skips file names that start with a dot.
- **`index.signed.json`**: `index.json` signed by whoever maintains the catalog. When it is
  there, the app (from 0.1.5, on Linux and Android) reads only that: see «Signing a catalog».
- **`.gitattributes`**: `* -text` stops git from changing line endings. The hashes are
  computed on the exact bytes, so a converted file would no longer match.
- **Adding the catalog to the app**: in Settings, field «Repository delle skill», type
  `owner/repo` (or `owner/repo@branch` for a branch other than `main`) and press
  «Aggiungi». The app reads `index.json` and the files from `raw.githubusercontent.com`.
  The same field also accepts an https address of the catalog's root folder, or the
  absolute path of a folder on the computer. The app adds up the skills of all the
  catalogs in the list; if two publish a skill with the same id, the one listed first wins,
  but a skill already in use stays tied to the catalog it came from.
  Add only catalogs whose maintainers you trust: they decide which skills you are offered.

## Signing a catalog

From 0.1.5, on Linux and Android, the app trusts a catalog only as far as its signature goes.
The maintainer signs `index.json` with a [minisign](https://jedisct1.github.io/minisign/) key
kept only on their own computer, and publishes the result next to it as `index.signed.json`.
Whoever gets write access to the repository (a stolen GitHub account or token) can change the
files and `index.json`, but cannot sign them: the app installs and updates only what the key
signed. `index.json` stays as it is: the apps up to 0.1.4 read only that.

### The file

```json
{
  "schema": 1,
  "index": "<the exact text of index.json>",
  "publicKey": "RWR4BfTypiEQlIXBfJfA9xVsU57u7X/2YNY/i7xERC0/uHScSAT7lnxa",
  "signature": "untrusted comment: …\n<base64>\ntrusted comment: …\n<base64>\n",
  "keyChange": {
    "publicKey": "<the previous key>",
    "signature": "<minisign signature, made with the previous key, of the new key's text>"
  }
}
```

- `schema`: 1; any other value rejects the file. Unknown fields are ignored.
- `index`: the exact text of `index.json`, as a JSON string. Its UTF-8 bytes are what is
  signed, and the only thing the app reads, after verifying the signature. Inside it,
  `generatedAt` is required (RFC 3339).
- `publicKey`: the minisign public key, the 56-character base64 line of the `.pub` file.
- `signature`: the whole text of the `.minisig` file. Only prehashed signatures are accepted
  (the minisign default, without `-l`).
- `keyChange` (optional, to change key): `publicKey` is the previous key, and `signature`
  signs, with the previous key, the 56 characters of the new `publicKey`, with no newline. One
  change per file.
- Size: at most 4 MiB + 64 KiB for the file, 2 MiB for `index` once read.

### Signing

You need `minisign` (0.12 or later) and Node 22 or later. Copy `scripts/sign-index.mjs` from
this repository into your catalog's `scripts/`.

1. Once, create a key with a passphrase: `minisign -G -p <name>.pub -s <name>.key`. Keep the
   secret key and its passphrase out of the repository, with a copy in a safe place: without
   them you cannot publish anything the apps that trust you will accept. Publish the public
   key (the second line of the `.pub` file) where your users can compare it, for example in
   the catalog's README.
2. After every `node scripts/build-index.mjs`:
   `node scripts/sign-index.mjs --key <name>.key --public-key <name>.pub`. minisign asks for
   the passphrase; the script checks the signature with the public key, checks that
   `generatedAt` is a real date, not older than in the `index.signed.json` it replaces (nor
   the same with another text), and writes the file. The script never reads the secret key:
   it only hands its path to minisign. `--expect-key <base64>` also checks that the key is the
   expected one.
3. Commit `index.json` and `index.signed.json` together.
   `node scripts/sign-index.mjs --check` tells whether `index.signed.json` matches the
   current `index.json` and is not older than the one on `origin/main` (as it is locally:
   `git fetch` first), nor the same date with another text; with `--expect-key` it also
   compares the key. It does not verify the signature.

To change key, sign with the new key and add
`--previous-key <old>.key --previous-public-key <old>.pub` (minisign asks for both
passphrases): the apps that trusted the old key move to the new one.

**Do not undo a publication with `git revert`.** The app refuses an index older than one it
has already accepted, so a reverted `index.signed.json` blocks the catalog for everyone who saw
the newer one. Go back forward: the files of before with a higher version, the index
regenerated and signed again.

### What the app does

- **This catalog** (`WCala/personal-skills`, on any branch, written as
  `WCala/personal-skills[@branch]` or as its `raw.githubusercontent.com` address): its key is
  built into the app, the `publicKey` above. A missing or broken `index.signed.json`, another
  key, or an older index blocks it, at the first opening too.
- **Any other catalog, local folders included**: the first valid `index.signed.json` pins its
  key (trust on first use). If a skill from that catalog is already installed on the device,
  the key is not pinned by itself: the Settings show «firma da confermare», and updates wait
  for the user until they press «Fidati di questa chiave».
- **A pinned catalog** whose file is missing, broken, signed by another key without a valid
  `keyChange`, or older than the last one accepted is **blocked**: nothing is installed or
  updated from it, the skills already installed still open, and the app says why. When the
  key changed without `keyChange`, the Settings may offer «Fidati della chiave nuova», with
  both keys to compare: never for this catalog, nor for a key the catalog already left, a
  key that imitates the pinned one, or an older index.
- An `index.signed.json` that is there but not valid blocks a catalog even if it was never
  pinned; only a missing file means «not signed».
- **A catalog that never signed** works as before, marked «non firmato»; its updates are
  never automatic.
- The card shows a skill's README, and the catalog its icon, only if their sha256 matches the
  index (the signed one, when there is one).
- Before installing, the app checks that the skill's entry is the one the user saw on the
  card: if the catalog changed in between, it says so and installs nothing.

On Windows nothing changes yet: the app reads `index.json` as before.

## Creating a skill

A skill is a folder with a web page inside. The app shows it in an isolated frame and
offers it a few functions through `window.personal`.

```
skills/my-skill/
  manifest.json     who it is and what it asks for
  README.md         the description shown in the app (up to 512 KB)
  icon.svg          the icon: svg, png, webp or jpg, up to 96 KB
  index.html        the page
  …                 any other files it needs
```

File names: letters, digits, `-`, `_` and `.`, with `/` between folders; no part may start
with a dot; at most 200 characters per path. At most 500 files per skill, 20 MB per file,
60 MB in total.

### manifest.json

```json
{
  "id": "my-skill",
  "name": "My skill",
  "version": "1.0.0",
  "description": "One line that says what it is for.",
  "author": "Your name",
  "kind": "skill",
  "entry": "index.html",
  "icon": "icon.svg",
  "permissions": ["net"],
  "net": { "allow": ["api.example.com", "www.example.com"] },
  "platforms": ["windows", "linux", "android"],
  "settings": [
    { "id": "threshold", "type": "number", "label": "Threshold (€)", "default": 5.99, "min": 0, "max": 50 }
  ]
}
```

| Field | Required | Notes |
| --- | --- | --- |
| `id` | yes | Same as the folder name. Lowercase letters, digits and hyphens, 2–48 characters; starts with a letter, does not end with a hyphen. |
| `name` | yes | Up to 60 bytes, with no line breaks, control characters or hidden characters (for example those that reverse the writing direction). |
| `version` | yes | 1–32 characters: letters, digits, `.`, `-`, `+`. Change it at every release: that is how the app offers the update. |
| `description` | no | Up to 300 bytes. |
| `author` | no | Who created the skill, up to 80 characters. If missing, the app shows who maintains the catalog. |
| `kind` | no | `skill` (default) or `connector`. Connectors are not active yet. |
| `entry` | no | The page to open, an `.html` file inside the skill. Default `index.html`. |
| `icon` | no | Path of the icon inside the skill: `.svg`, `.png`, `.webp`, `.jpg` or `.jpeg`, up to 96 KB. |
| `permissions` | no | `net` (network). `notifications` is accepted but not active yet. The private storage needs no permission. |
| `net.allow` | with `net` | The reachable hosts, each written in full, as lowercase names with at least one dot: no IP addresses, no `*.` (under many names anyone can open a site), no name of this machine or of the home network (`localhost`, `.local`, `.lan`, `.internal`, `.home.arpa`, with or without the final dot: the app does not reach them). Not allowed without the `net` permission. If your skill had `*.example.com`, list the hosts it uses (`www.example.com`, `api.example.com`): a copy already installed loses the pattern, or the home-network name, and keeps its other hosts. |
| `net.pace` | with `net` | The skill's own pace for a site: `{ "example.com": 5 }` means at least 5 seconds between two of its requests to `example.com` or any subdomain. A plain lowercase domain (no `*.`, no name of the home network), whole seconds from 1 to 60, at most 8 domains, never one domain inside another. See «Network» below. |
| `site` | with `net` | The sites the skill can open inside the app, and the pages whose address comes back to it: `{ "hosts": [...], "picks": [...] }`. See «Opening a site inside the app» below. From app 0.1.7: it needs `minAppVersion` at least `"0.1.7"`, otherwise the manifest is rejected. |
| `platforms` | no | Empty or missing = all. Values: `windows`, `linux`, `macos`, `android`. The app does not install a skill on a platform it does not list. |
| `provides` | no | Data the skill will offer to connectors, read-only: `[{ "id": "…", "description": "…" }]`. Not used yet. |
| `requires` | no | Connectors only: the skills whose data they read. |
| `settings` | no | The settings the app shows for the skill: see «Settings» below. |
| `minAppVersion` | no | The oldest app that can run this version of the skill, as 1 to 4 numbers (`"0.1.4"`). An older app does not install it and does not update to it, and the skill's card says «Serve Personal 0.1.4: aggiorna l'app». From app 0.1.4: see «Older versions of the app». |
| `resetDataBelow` | no | A version of the skill, as 1 to 4 numbers, never above `version` (which must be made of numbers too). Updating from a version below it wipes the skill's data, after the user confirms. Only for an update that cannot keep the old data: see «Updating a skill». From app 0.1.4. |

The app checks every manifest. An invalid one does not appear in the catalog: at the bottom
of the list of skills the app says which skills it ignored, and why.
One exception, from app 0.1.6: a manifest that contains the key
`$serde_json::private::RawValue` as the first key of an object, at any depth, makes the whole
index unreadable, and the catalog shows an error instead of its skills.

### The page

The page loads the SDK from the app, at a fixed path: do not copy it into the skill.

```html
<script src="/__sdk__/sdk.js"></script>
```

A complete minimal skill, with storage only. `skills/my-notes/manifest.json`:

```json
{
  "id": "my-notes",
  "name": "My notes",
  "version": "1.0.0",
  "description": "Quick notes, saved in the app.",
  "author": "Your name"
}
```

`skills/my-notes/index.html`:

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>My notes</title>
  </head>
  <body>
    <form id="add">
      <input id="text" required maxlength="500" />
      <button>Add</button>
    </form>
    <ul id="list"></ul>
    <script src="/__sdk__/sdk.js"></script>
    <script>
      (async () => {
        await personal.ready();
        const notes = personal.storage.collection("notes");
        const list = document.getElementById("list");
        const text = document.getElementById("text");

        async function draw() {
          const docs = await notes.list();
          list.replaceChildren(...docs.map(({ data }) => {
            const li = document.createElement("li");
            li.textContent = typeof data.text === "string" ? data.text : "";
            return li;
          }));
        }

        document.getElementById("add").addEventListener("submit", async (event) => {
          event.preventDefault();
          await notes.add({ text: text.value });
          text.value = "";
        });

        notes.onChange(draw); // also when data arrives from a backup or another device
        draw();
      })();
    </script>
  </body>
</html>
```

Then `node scripts/build-index.mjs`, and the skill is in the catalog. The script checks only
part of the manifest: if the app rejects it, the reason is at the bottom of the list of
skills. A `README.md` and an icon are optional, but the app shows them in the skill's card.

On Android the WebView draws a box on every element the user taps. The app removes it from
its own pages, but it does not touch the skill's frame: to remove it there too, put
`-webkit-tap-highlight-color: transparent;` in the skill's `:root`, and keep a visible
`:focus-visible` style for the keyboard.

### README.md

The app shows the skill's `README.md` in its card, as the description. To keep the card
short, end the part for the people who use the skill with this line:

```markdown
<!-- personal:end -->
```

- **Above the line**: what someone needs before installing and while using the skill: what
  it does, how to use it, what it asks for and why.
- **Below the line**: what only a developer needs: the fields of the collections in
  `provides`, how connectors read them, how to build or test the skill, licenses of the files
  you include.
- The line must contain nothing else (spaces at the sides aside), written exactly like that.
  Inside a fenced code block (`` ``` `` or `~~~`) it does not count, so you can show it as an
  example; do not indent it. If it appears more than once, the first one counts. Without it
  the card shows the whole README.
- It is not a way to hide anything: what is below the line stays public in the repository on
  GitHub, and the app downloads the whole file anyway; it only stops showing it there.
- App versions up to 0.1.3 do not know the line and show the whole README.

## Tools you need

- **To write a skill**: nothing but a text editor. No library, no build step: HTML,
  JavaScript and CSS as the browser reads them.
- **To generate `index.json`**: Node 22 or later, for `scripts/build-index.mjs`.
- **To sign it**: [minisign](https://jedisct1.github.io/minisign/) 0.12 or later, for
  `scripts/sign-index.mjs`.
- **To try it in the app**: the development version of
  [personal-app](https://github.com/WCala/personal-app), which needs Node 22+, Rust and the
  [Tauri prerequisites](https://tauri.app/start/prerequisites/) for your system. Then, in
  `personal-app`: `npm ci`, and
  `PERSONAL_REGISTRY="<catalog folder>" npm run tauri dev` (see «Trying a skill» below).

## Working with the app: `window.personal`

Every request to the app returns a promise. When the app refuses, the promise is rejected with an `Error`
whose message says why. The app's messages are in Italian; the main ones are quoted below.

### Ready and limits

```js
const ctx = await personal.ready();
// { sdk, skill: { id, name, version }, theme: { accent, accentInk }, platform, locale, maxInFlight }
```

Call it once at startup; later calls return the same answer, also available as
`personal.context`. `platform` is the app's system (`linux`, `windows`, `android`…),
`locale` the language of the device.

A skill can have **at most 128 requests in progress** (`maxInFlight`) towards the app:
storage, network, settings, country, links (an `openExternal` holds its place while the
user decides). Beyond that, a request fails at once with «Troppe richieste in
corso (al massimo 128): aspetta le risposte prima di mandarne altre» (too many requests in
progress). Do not retry in a loop: wait for the answers (`await`) or write in batches. A
request holds its place until the app answers, even if the page reloads in the meantime.

### Storage

JSON documents grouped in named collections. Each skill sees only its own. No permission
needed.

```js
const expenses = personal.storage.collection("expenses");

const doc = await expenses.add({ amount: -12.5, bank: "Example" }); // generated id, ordered in time
await expenses.put("preferences", { currency: "EUR" });           // id chosen by you
const one = await expenses.get(doc.id);       // { id, data, updated } or null
const all = await expenses.list();            // [{ id, data, updated }] in id order
const some = await expenses.list({ prefix: "2026-11", limit: 100 });
await expenses.delete(doc.id);                // true if it existed

const stop = expenses.onChange(({ collection, id }) => redraw()); // id may be null: see below
```

- Collection names (up to 64 characters), ids and prefixes (up to 128): letters, digits,
  `-`, `_`, `.`, `:`. A document can weigh at most 256 KB as JSON («Documento troppo
  grande (max 256 KB)»). `list()` returns at most 5000 documents.
- `add()` makes ids that sort by creation time, so `list()` returns documents in the order
  they were created.
- **One document per item** (an expense, a note), not one document holding the whole list:
  when two devices change the same document, the last change wins, for the whole document.
- Collections whose name starts with `_` belong to the app: a skill can read them but not
  write them («le raccolte che iniziano con «_» sono riservate all'app»). For the settings,
  use `personal.settings`.
- **`onChange` can arrive without `id`.** Usually `id` is the changed document. When many
  change together (the user imports a backup, data arrives from another device) the app
  sends **one notice per collection, with `id: null`**. Everyday writes are grouped too:
  notices for a collection leave 16 ms after the first change and at most 20 per second; if
  more documents changed in that time, there is one notice without `id`. The last change
  always gets its notice. The rule that always works: at every `onChange`, **read the
  collection again** with `list()` and redraw. Do not count notices: one may mean thousands
  of documents. `onChange` returns a function that stops the notices.
- Redraw from `onChange`, not after each of your own writes: it also fires for changes that
  did not come from the page.
- `localStorage`, `IndexedDB` and cookies are not available in the frame: use the storage.
- The user can export the skill's data to a file and import it back, from the app's menu
  («Altre azioni»): all the collections, settings included. The app does it; there is no
  SDK function. What you read may therefore come from a file written elsewhere or by
  another version of the skill: **check the data before using it** (an address before a
  request, a number before a calculation), as you would with a network response.

### Settings

Declared in the manifest, field `settings`. The app shows them in its Settings, in a
section with the skill's icon and name, draws them with its own components and keeps their
values: the skill's code does not run there.

```json
"settings": [
  { "id": "alerts", "type": "boolean", "label": "Show alerts", "default": true },
  { "id": "threshold", "type": "number", "label": "Threshold (€)", "default": 5.99, "min": 0, "max": 50 },
  { "id": "greeting", "type": "text", "label": "Greeting", "default": "Hello" },
  { "id": "order", "type": "choice", "label": "Order", "default": "price",
    "options": [{ "value": "price", "label": "By price" }, { "value": "date", "label": "By date" }] },
  { "id": "avoided-sites", "type": "list", "label": "Sites to avoid", "default": [] }
]
```

| Field | Notes |
| --- | --- |
| `id` | Like a skill id: lowercase letters, digits and hyphens, 2–48 characters. Different for each entry. |
| `type` | `boolean`, `number`, `text` (up to 200 characters), `choice`, `list` (up to 200 non-empty texts, each up to 200 characters), `marks` (see «Three-state marks» below). Texts cannot contain line breaks, other control characters or hidden characters. |
| `label` | The name shown to the user, 1–60 characters, same rules as texts. Shown as text, never as HTML. |
| `default` | Required for every type but `marks` (which has none), and must be a valid value for the entry. All defaults together: at most 16 KB. |
| `min`, `max` | `number` only, optional. |
| `options` | `choice` only, required: 2 to 30 choices `{ value, label }`, each up to 60 characters. `value` is what is saved. |
| `scope` | Optional, from app 0.1.6. Only `"device"`: the value stays on this device (see «Device settings» below). Not for `marks`. |
| `page` | Optional, from app 0.1.6: the `id` of one of `settingsPages` (see «Pages» below). Without it the entry is on the main page. |
| `platformDefault` | Only with `scope`, optional: an object from platform (`windows`, `linux`, `macos`, `android`) to value, the default on that platform in place of `default`, which stays required. Each value passes the same checks as `default`. |

At most 20 entries. A manifest with a wrong declaration is rejected.

```js
const values = await personal.settings.get();   // { alerts: true, threshold: 5.99, … }
await personal.settings.set("avoided-sites", [...values["avoided-sites"], "EXAMPLE"]);
```

- `get()` returns every declared entry; an entry never changed has its `default`, even
  when a new version of the skill changes it: the app saves only the values the user (or
  the skill) chose.
- `set(id, value)` changes one entry and returns all the values. For a `list`, write the
  whole list. The app rejects an undeclared entry («La skill non ha dichiarato
  l'impostazione …») and a value of the wrong type or out of bounds («Impostazione …: …»).
- In the app's Settings the user can change every entry; of a `list` they see the items
  and can remove them, but not add them: the skill adds them.
- The app warns the user that the skill defined these entries and reads what they write:
  never use them to ask for passwords or other secrets.
- The values live in the skill's storage, in the reserved collection `_impostazioni`, as a
  single document (256 KB at most): they are in the backup, they are deleted with the
  skill's data, and between devices the last change wins for all the entries together.
  Entries with `scope` are the exception: see below.

**Pages (`settingsPages`, from app 0.1.6).** When the entries are many, some can go on a page of
their own. Declare the pages next to `settings`, and give each entry that goes there its `page`:

```json
"settingsPages": [{ "id": "stores", "label": "Stores" }],
"settings": [
  { "id": "threshold", "type": "number", "label": "Threshold (€)", "default": 5.99, "min": 0, "max": 50 },
  { "id": "avoided-sites", "type": "list", "label": "Sites to avoid", "default": [], "page": "stores" }
]
```

- 1 to 6 pages, shown in this order; `id` like an entry's id, `label` like an entry's label
  (1–60 characters). No pages inside pages.
- The app rejects a manifest with a repeated or invalid `id`, a `page` that is not declared, or a
  page with no entries.
- The main page shows the entries without `page`, then a row for each page, then «Novità»,
  the app's own row with the updates recorded on this device (every skill has it, even one
  without settings). The user opens a page from its row, and Back returns to that row.
- Nothing changes for the skill: `get()` and `set()` see every entry, wherever it is shown.
- On Windows, where the app cannot be tried yet, every entry is on one page, as before 0.1.6.

**Device settings (`scope`, from app 0.1.6).** For a choice that belongs to a device rather
than to the user, such as gestures on a phone, an entry can say `"scope": "device"`:

```json
{ "id": "swipe", "type": "boolean", "label": "Swipe on rows", "default": false,
  "scope": "device", "platformDefault": { "android": true } }
```

- The value stays on this device: it does not sync, it is not in the backup, and importing or
  restoring a backup does not change it. Under the entry the app says «Vale solo su questo
  dispositivo.».
- The app never copies the value off the device, but the skill receives it: if the skill saves
  it in its own data, it travels with them. As with every setting, never put a secret in it.
- `get()` and `set()` do not change: the skill reads and writes the entry like any other.
- An entry never changed has its `platformDefault` for the platform the app runs on, otherwise
  its `default`.
- A manifest with `scope` needs `minAppVersion` at least `"0.1.6"`, otherwise it is rejected.
- If a new version gives `scope` to an entry that already exists, its value starts again from
  the default on every device. The value it had before stays in the skill's synced settings, unused: if a later
  version makes the entry a normal one again, that value counts again. If a version moves an
  entry from the device back to normal, the value kept on the device goes, and the entry has
  the synced value from before, if there is one, otherwise the default.
- **On Windows**, where the app cannot be tried yet, an entry with `scope` behaves as a normal
  one: `platformDefault` is ignored, there is no note, and the value syncs and is in the
  backup.
- Deleting the skill's data («Elimina anche i dati», or a reset asked by a new version)
  deletes these values too.

**Three-state marks (`marks`, from app 0.1.4).** For a list of things the user marks one by
one, when the list is not known while you write the manifest (the stores a page mentions, the
tags in the user's notes). The manifest declares the entry and its groups; the skill gives
the elements while it runs; the app shows them in its Settings, each with a three-state
control: yes, no, or nothing.

```json
{ "id": "stores", "type": "marks", "label": "Stores",
  "groups": [
    { "id": "official", "label": "Official stores", "note": "Shown for reference" },
    { "id": "pc", "label": "PC stores", "min": 1 },
    { "id": "keys", "label": "Key shops", "note": "Tick: preferred. Cross: avoided." }
  ] }
```

| Field | Notes |
| --- | --- |
| `groups` | `marks` only, required: 1 to 12 groups, shown in this order. |
| `groups[].id` | 1–64 characters among lowercase letters, digits and hyphens. Different for each group. |
| `groups[].label` | 1–60 characters, plain text. |
| `groups[].note` | Optional: one line, 1–80 characters, shown under the label. Use it to say what yes and no mean. |
| `groups[].min` | Optional, 1–500: how many elements of the group must stay not marked "no". |

```js
await personal.settings.setOptions("stores", [
  { id: "console", label: "Console store IT", group: "official", readOnly: true },
  { id: "store-a", label: "Store A", group: "pc" },
  { id: "61", label: "Shop one", group: "keys" },
]);
const { stores } = await personal.settings.get();          // { "61": "no" }
await personal.settings.set("stores", { ...stores, "store-a": "yes" });
```

- `setOptions(id, elements)` gives the whole list, in the order to show, and returns all the
  values. At most 500 elements; `id` 1–64 characters among lowercase letters, digits and
  hyphens, with no duplicates; `label` 1–80 characters of plain text, with at least one
  letter or digit, single plain spaces only (none at the ends), no line breaks, control or
  hidden characters, at most 4 signs in a row that are neither letters nor digits, and
  different from the other labels of its group (clean what comes from a web page before
  passing it); `group` one of the declared groups; `readOnly: true` for an element that is
  shown but cannot be marked; no other field; 96 KB for the whole list, 256 KB for all the
  lists of the skill together. One element that does not pass refuses the whole call, and
  nothing changes. Call it at start and whenever the list changes: a list equal to the saved
  one writes nothing.
- The value is a map from element id to `"yes"` or `"no"`; an element without a mark is not
  in it. `set(id, map)` writes the marks of all the elements in the list: one left out of
  the map loses its mark. Every key must be an element of the list that is not `readOnly`.
- A write that would leave a group with fewer than `min` elements not marked "no" is refused
  («Impostazione …: in «…» deve restare almeno 1 elemento non escluso»), from the app's
  Settings and from the skill alike. A `readOnly` element is never marked, so it counts among
  those left.
- What yes and no mean is the skill's business: say it in the group's `note`.
- The list is saved with the skill's data, in a second document of `_impostazioni`
  (`opzioni`): it syncs and is in the backup, so a device where the skill was never opened
  shows it at once. `settings.get` does not return it: the skill is the one that gives it.
- The marks of elements that are not in the list, or are `readOnly`, are not returned, but
  they stay saved, and a write does not touch them: give a shorter list by mistake, and the
  user's marks come back with the full one. At most 500 marks are saved for a setting:
  beyond that, those not returned go first.
- An app up to 0.1.7 drops the marks that are not returned at the next write of the marks: a
  skill that removes a group, changes its `id` or makes an element `readOnly` asks for a
  later version with `minAppVersion`.
- In a published skill do not add or raise a `min`, do not move elements to another group,
  and do not replace the elements of a group that has a `min`: the saved marks could leave
  the group under its minimum, and then no mark of that setting is returned.
- The app checks list and marks again at every reading: what does not pass is left out.
- An app before 0.1.4 does not know `marks` and leaves the whole skill out of its catalog
  (the version it has installed stays).

### Network

Needs the `net` permission and the hosts in `net.allow`.

```js
const r = await personal.net.fetch("https://api.example.com/v1/prices?game=x", {
  method: "GET",
  headers: { accept: "application/json" },
});
if (r.ok) {
  const data = await r.json(); // or await r.text()
}
// r = { status, ok, url, headers, text(), json() }
```

- Only https, standard port, no credentials in the address, only hosts in `net.allow`, never
  a name of this machine or of the home network (`localhost`, `.local`, `.lan`, `.internal`,
  `.home.arpa`: refused with `code` `address`); redirects are followed (at most 5) and must respect the same rules. Otherwise the promise
  is rejected (for example «l'host «…» non è tra quelli dichiarati dalla skill»: the host is
  not among the declared ones).
- Methods: `GET`, `POST`, `PUT`, `PATCH`, `DELETE`, `HEAD`; `body` is a string. The app
  drops the headers `host`, `cookie`, `content-length`, `connection`, `proxy-*` and
  `sec-*`. From app 0.1.3, on a redirect to another host only `accept` and `accept-language`
  go on (a token for one host never reaches another); when the redirect drops the body, the
  `content-*` headers go too.
- The request leaves from the app's backend, so the site's CORS rules do not apply. Of the
  response headers only `content-type`, `etag`, `last-modified` and `cache-control` come
  back; the body arrives as text, up to 5 MB. Timeout: 25 seconds.
- From app 0.1.3 the app reaches only public addresses: a declared host that resolves to the
  device itself, the home network or another non-public range is refused (`address`), at the
  first request and at every redirect.
- The browser's `fetch()` works only for the skill's own files and the SDK. Images (`<img>`) and media
  can load from the hosts in `net.allow`.

When the app refuses, the error has, from app 0.1.3, a `code` beside the message (the
message stays the same Italian text):

| `code` | When |
| --- | --- |
| `permission` | No `net` permission, or a host not in `net.allow`. |
| `address` | Not https, a port, credentials, an IP address, an invalid address, or a host that resolves to a non-public address. |
| `network` | No connection, timeout, too many or broken redirects. |
| `too_large` | The response is over the limit (5 MB for `fetch`, 2 MB for `image`). |
| `rate` | The next turn of the site's pace (`net.pace`) is more than 10 seconds away; `error.retryAfterMs` says in how many milliseconds a turn is free. |
| `not_image` | `image`: the bytes are not a JPEG, PNG, GIF or WebP. |

A wrong parameter (for example a method that is not allowed) has no `code`.

```js
try {
  await personal.net.fetch(url);
} catch (e) {
  if (e.code === "rate") setTimeout(retry, e.retryAfterMs);
}
```

**The pace of a site** (`net.pace` in the manifest, app 0.1.3): before every request and every
redirect to a paced domain, the app takes the next turn: it waits for it if it comes within
10 seconds, otherwise it refuses with `rate` and nothing leaves. The turns are per domain on
the device (on Linux shared with the user's other programs that keep the same rule; on
Windows there is no pace yet). When two installed skills declare the same domain, each of them
keeps the stricter number of seconds; only when they spell the domain the same way
(`example.com` and `www.example.com` are two separate paces). Keep your own queue anyway: the app's pace is a floor,
not a scheduler.

**Images** (app 0.1.3):

```js
const img = await personal.net.image("https://cdn.example.com/cover.webp");
// { dataUrl: "data:image/webp;base64,…", type: "image/webp", bytes: 48213 }
```

- The same rules as `fetch` (https, hosts in `net.allow` at every redirect, public addresses,
  the pace); only `GET`, with nothing from the skill but the address. At most 2 MB and 15
  seconds.
- The type comes from the first bytes, not from the name or the `Content-Type`: JPEG, PNG,
  GIF or WebP; anything else is refused (`not_image`). The `data:` address uses that type.
- Use it to keep an image (for example redrawn small on a canvas and saved): a `data:` image
  needs no further request. Treat a saved one as data like any other: check it before you
  show it.

To space out the requests to a site even across closing and reopening the skill:

```js
const ms = await personal.net.sinceLastFetch("https://www.example.com/");
// milliseconds since this skill's last personal.net.fetch to that host on this device;
// if there was none, since the app started
```

- Same rules as `fetch` for the address (only the host counts). The time is measured by the
  app with a clock that does not follow the device's clock, so changing the time does not
  move it; it is not saved and not synced: it starts again when the app restarts.
- Added in app 0.1.2: check that it exists (`typeof personal.net.sinceLastFetch ===
  "function"`) before using it.

### Opening a link

The frame cannot open pages by itself (`<a target="_blank">` and `window.open` do not
work). To send the user to a page:

```js
await personal.app.openExternal("https://www.example.com/product/42");
```

- Needs the `net` permission, with the same rules as `net.fetch`: only https, only the
  hosts in `net.allow`.
- **The app asks the user for confirmation every time**, showing the full address. The
  promise resolves when the link has been opened and is rejected if the user cancels
  («Apertura annullata»): handle the refusal without retrying by yourself.
- One request at a time: while the user is deciding, others are rejected. After a refusal
  wait 3 seconds, after an opening 1 second («Troppe richieste di apertura di seguito»).
  Call it only in response to a tap by the user.
- If the user leaves the skill while the request is open, it counts as a refusal.

### Opening a site inside the app

From app 0.1.7, on Linux and on Android 9 or later. The user browses a site in a view of the
app, and the skill receives the address of the first page they open among those it declared:
for example, the user searches on the site and your skill gets the product they chose.

```json
"permissions": ["net"],
"net": { "allow": ["www.example.com"] },
"site": {
  "hosts": ["www.example.com"],
  "picks": ["https://www.example.com/product/*"]
},
"minAppVersion": "0.1.7"
```

```js
button.hidden = true;
await personal.ready();
button.hidden = !personal.supports("site");

button.addEventListener("click", async () => {
  try {
    const result = await personal.site.pick("https://www.example.com/search?q=lamp");
    if (result.outcome === "picked") showProduct(result.url);
    // otherwise { outcome: "closed", reason }: the user came back without choosing
  } catch (e) {
    if (e.code === "gesture") say("Tap again to open the site.");
  }
});
```

**In the manifest**

- `hosts`: 1 to 4 hosts, written in full, each also in `net.allow`.
- `picks`: 1 to 8 patterns `https://host/path`, up to 200 characters, on one of those hosts,
  without `?` or `#`. `*` stands for one or more characters inside one part of the path: it
  never matches a `/`. Capitals count; one `/` at the end does not.
- The app shows both at installation. An update that adds a host or a pattern, or changes
  one, waits for the user's consent.

**The address you open** must be https, on one of `hosts`, up to 2048 characters, and must not
be a pick already.

**What comes back**

| `outcome` | With | When |
| --- | --- | --- |
| `picked` | `url` | The user reached a page in `picks`. The address has no `?…` and no `#…`: they can carry session codes. |
| `closed` | `reason: "button"` | The user closed the view. |
| `closed` | `reason: "back"` | Android only: Back from the first page. |
| `closed` | `reason: "left"` | The page went to another domain. Subdomains of the same domain are fine. |
| `closed` | `reason: "failed"` | The view ended by itself: for example, on Android the user left the app and came back from its icon. |

Check the address like any other input from outside: the site decides where its pages go. A
pick counts only after the user has touched the page or typed in it: where a site sends the
page by itself, the page shows and nothing comes back.

**When the app refuses**, the error has a `code`:

| `code` | When |
| --- | --- |
| `permission` | The host is not in `site.hosts`. |
| `address` | The address does not follow the rules above. |
| `gesture` | The user did not touch the skill just before. Call `pick` directly in the handler of a tap. Ask for another tap, do not retry by yourself. |
| `busy` | A site is already open: one at a time. |
| `unavailable` | Not on this device: Windows, Android before 9, or a Linux system where the web engine cannot isolate the site. |

- The skill never sees the page, its content, its cookies or the other addresses visited. The
  app adds nothing to the page. The site gets no downloads, files, camera, microphone,
  location, notifications or full screen.
- Cookies of the sites are kept on the device, apart from the skills' data, in one place for
  all the skills: a user who signed in to a site from one skill is signed in there from
  another too. «Cancella i dati dei siti» in the app's Settings deletes them.
- Opening a site marks the pace of its domain (`net.pace`) as a request made now; what the
  user then browses does not follow it.

### Country

```js
const country = await personal.app.paese(); // "IT"
```

The user's country as a two-letter code (ISO 3166-1): the one chosen in the app's Settings,
otherwise the one the app derives from the device's language, otherwise `IT`. No
permission needed, and it does not use location. If the user changes it while the skill is
open, the app reloads the skill, so the value read at startup stays valid. (`paese` is
Italian for country: the name is part of the API and stays as it is.)

### Theme

After `personal.ready()`, the SDK sets two CSS variables and updates them when the user
changes the color:

```css
button { background: var(--gp-accent); color: var(--gp-accent-ink); }
```

```js
personal.app.onThemeChange(({ accent, accentInk }) => { /* for charts and canvas */ });
```

### Back

The arrow in the skill's bar and the Android Back key first ask the skill to go back to its
previous page. Return `true` (or a promise of `true`) if you did; `false` or nothing if the
skill is already on its first page, and the app goes to its Home:

```js
personal.app.onBack(() => {
  if (page === "details") { showList(); return true; }
  return false;
});
```

- The app waits about half a second: with no answer, or a later one, it goes to its Home.
- Without `onBack` the SDK answers «no» at once: Back goes to the app's Home, as before.
- One handler at a time: a new one replaces the old. `onBack` returns a function that
  removes it.
- The app's Home button (at the bottom, or in the sidebar on a PC) never asks the skill.

### Older versions of the app

Settings, country, links, Back, `sinceLastFetch` and `image` came later than storage and
network. To support older versions of the app, check `typeof personal.settings === "object"`,
`typeof personal.app.paese === "function"`,
`typeof personal.app.openExternal === "function"`,
`typeof personal.app.onBack === "function"`,
`typeof personal.net.sinceLastFetch === "function"` and
`typeof personal.net.image === "function"` before using them. Before 0.1.3 errors have no
`code`, and `net.pace` is ignored (the manifest is still accepted). An older app never asks
for Back: the arrow goes to its Home.

`marks` settings, `minAppVersion` and `resetDataBelow` arrived with 0.1.4. **An app before
0.1.4 ignores `minAppVersion` and `resetDataBelow`**: a skill that uses them is installed and
updated there all the same, and nothing is wiped. Only a manifest it cannot read stops it,
such as one with a `marks` setting: then the skill does not appear in its catalog and the
installed version stays. If a new version must not run on an older app, or on the data of the
versions before, also check `typeof personal.settings.setOptions === "function"` at start.

After 0.1.4 the app refuses `*.` and names of this machine or of the home network in
`net.allow` and `net.pace` (see above). The apps up to 0.1.4 still accept them in the manifest
and put them in the skill's policy for images and media; their requests through `net` already
go only to public addresses, since 0.1.3. If a version of your skill must not run there, set
`minAppVersion` to a later version.

The apps up to 0.1.4 read only `index.json` and ignore `index.signed.json`: for them a signed
catalog is like any other.

`settingsPages` and `page` arrived with 0.1.6 too. An app before 0.1.6 ignores them and shows
every entry on one page: a skill that uses them works there all the same.

`scope` and `platformDefault` arrived with 0.1.6. An app before 0.1.6 ignores them, and there
the entry is a normal one. That is why `scope` needs `minAppVersion` 0.1.6: the apps from 0.1.4
to 0.1.5 do not install that version. The apps up to 0.1.3 ignore `minAppVersion` too: on them
the entry is a normal one, which syncs and is in the backup.

`site`, `personal.site` and `personal.supports` arrived with 0.1.7. An app before 0.1.7
ignores `site` in the manifest; from 0.1.4 to 0.1.6 it does not install that version, because
of `minAppVersion`. The apps up to 0.1.3 install it: if your skill must work there too, check
`typeof personal.supports === "function"` before calling it.

## What a skill cannot do, and why

A skill is code downloaded from the Internet, so the app does not trust it:

- **It runs in an isolated frame** (`<iframe sandbox="allow-scripts allow-forms">`, without
  `allow-same-origin`): it has an opaque origin of its own, cannot see or change the app's
  page, cannot read other skills' data, has no `localStorage`, `IndexedDB` or cookies, and
  cannot open windows or navigate the app.
- **It cannot connect anywhere by itself, except to load images and media from the hosts
  in `net.allow`.** Its files arrive with a Content-Security-Policy built from the
  manifest: scripts, styles, fonts and workers only from the skill's own folder and the SDK
  (inline scripts and WebAssembly are allowed), images and media also from the hosts in
  `net.allow`, no other connections, no frames, no plugins, no form submission. Every other
  network request goes through `personal.net.fetch`, which the backend checks. A
  Content-Security-Policy does not cover every channel of every web engine. The app closes
  the ones it knows of; a skill that uses a channel not declared in its manifest has a bug,
  and that channel may disappear with any update of the app.
- **It gets only what the manifest declared**: the app checks every request against the
  manifest saved when the user installed the skill, not against what the page says while
  it runs.
- **It does not run the app's commands.** The app's commands that read or change data
  require a session key that only the app's own page receives; a skill reaches the backend
  only through `window.personal`, on its own behalf.
- **It has no access to the device's files**: it only sees a file the user picks in a file
  field of its page. Backups are made by the app, never by the skill.

## Sync between devices

Personal will sync the skills' data between the user's devices on the local network,
without a server. **Today sync exists only in the development build of the app, on
Linux**; the release build does not have it yet. What matters for a skill author:

- A skill's data passes from one device to another **only if the skill is the same**: same
  `id`, same `version` and same catalog of origin. Any difference and nothing passes, in
  either direction, until the versions match again. A skill installed from a local folder
  never syncs.
- **A new version pauses sync** between two devices with different versions, until they
  match. Do not change `version` without reason; data written in the meantime stays on each
  device and passes when the versions are equal again.
- **Read documents with tolerance**: one may come from an earlier version (written before
  an update) or from another device. Check the fields, do not take them for granted.
- **One document per item**: the last change wins, document by document.
- The user can turn sync off for a skill and back on keeping one device's data: the others
  make an automatic backup and receive that data in full. The skill only sees that its data
  changed (the `storage` notices).

## Trying a skill before publishing it

With a catalog in a local folder:

1. Create a folder with `skills/<id>/` inside, and copy `scripts/build-index.mjs` from this
   repository into its `scripts/`.
2. Run `node scripts/build-index.mjs` in that folder.
3. In `personal-app`, start the app with that folder (absolute path):
   `PERSONAL_REGISTRY="<catalog folder>" npm run tauri dev` (on Windows, in PowerShell:
   `$env:PERSONAL_REGISTRY="<catalog folder>"; npm run tauri dev`). Several folders can be
   separated by `;`. Without the variable, you can add the folder's absolute path in
   Settings instead.
4. Install the skill from the app and open it.

After each change, run step 2 again and raise `version`: the app offers «Aggiorna» (update)
and checks the new files against the new `index.json`.

A folder that has no `index.signed.json` is a catalog «non firmato»: everything works, but
updates always ask. Once you sign it, the app pins the key: from then on sign again after
every step 2, or the app keeps reading the last signed index, and removing
`index.signed.json` blocks the folder. Sign a folder for tests with a key made only for tests.

## Updating a skill, and the rules of this catalog

To update a skill: change the files, **raise `version`** in the manifest, regenerate
`index.json` and sign it, in the same commit. Without the new `index.json` and
`index.signed.json` the app does not see the new version and rejects the changed files.

Rules of this catalog:

- A skill asks only for the permissions it uses, and explains why in its README.
- With the `net` permission, `net.allow` lists only the hosts really needed.
- The README of each skill is in Italian: it is the text the app shows.
- When you add a skill, add a row to the table at the top, in both READMEs.
- Before committing, check with `git status --short --ignored skills/` that the folder
  holds no files outside the commit: the script reads the folder, and a file that does not
  reach GitHub blocks the skill's installation.
- The catalog does not use GitHub workflows: `node scripts/build-index.mjs --check` is run
  by hand (Node 22 or later) before every commit and again after a merge, before pushing
  `main`. If two branches regenerated `index.json`, regenerate it again after the merge
  instead of choosing between the two versions.
- The maintainer signs `index.signed.json` as the last step of every change to `index.json`,
  after review and before the merge; `node scripts/sign-index.mjs --check` is run with
  `build-index.mjs --check`.
- After a merge into `main`, the app sees the change within a few minutes.

How the app installs a new version (from 0.1.2, on Linux and Android): when it starts, and
when a skill is closed, it reads the catalog again. A newer version installs by itself,
without asking, only if it comes from the same repository and asks for nothing more: the same
`permissions`, `net.allow` the same or narrower, nothing new in `requires` and `provides`,
the same `kind`; from 0.1.5, also only from a catalog with a valid signature («Signing a
catalog»). Every file is downloaded and checked against `index.json` before the
installed version is touched; if one does not match, the previous version stays. An open
skill is never updated, and its data is not touched. Any other new version waits for the
user, who sees it on the skill's icon and in the skill, and is asked for the permissions.
The user can turn automatic updates off in the Settings. So a version that asks for a new
host or permission does not reach anyone without their yes; anything else in a new version
does, by itself.

**A version for a newer app** (`minAppVersion`, app 0.1.4): an app older than that version
does not install it and does not update to it, by itself or by hand; the card in the catalog
says which app is needed, and the installed version keeps working.

**A version that wipes the data** (`resetDataBelow`, app 0.1.4): use it only when an update
cannot keep the data of the versions before, instead of reading the old shape too.
`"resetDataBelow": "1.2.0"` means: whoever updates from a version below 1.2.0 loses the
skill's data on that device, all of it, settings included; whoever is at 1.2.0 or above keeps
it. So it applies once, also to those who skip versions, and it can stay in the manifest.
Such an update is never automatic: the app asks the user («<Skill> <version> azzera i suoi
dati») and wipes only after their yes, before the new version opens; the skill's settings
page records it. The same happens when the skill is installed again over data kept from an
older version. It is per device, and it reaches neither backups nor other devices: data in
the old shape can come back from a backup made before, or from a device not updated yet, so
keep checking what you read (see «Storage»). Say it in `NOVITA.md`.

**What changed** (app 0.1.3): a skill can keep a `NOVITA.md` next to its README, in Italian
like the README, written for the people who use the skill, with one section per version:

```markdown
# Novità

## 1.2.0

### Cosa cambia per te
- …

## 1.1.9
…
```

When a skill updates by itself, the app keeps the sections after the old version up to the
new one (at most 8 KB) and shows them in the skill's settings, under «Aggiornamenti», as plain
text: no images, no links. Versions are compared as numbers (`1.1.10` comes after `1.1.9`); a
section whose heading is not a version is skipped.

## License

[Apache License 2.0](LICENSE). Copyright 2026 WCala.

The fonts inside the skills have their own license, written next to the files (for example
`skills/lista-desideri/fonts/LICENZA.txt`).
