#!/usr/bin/env node
// Signs the catalog index: writes index.signed.json, the file the app verifies.
// It holds the exact text of index.json, the public key, a minisign signature of that
// text and, when the key changes, the new key signed by the previous one.
// The secret key is never read here: only its path is handed to minisign, which asks
// for the passphrase in the terminal.
//
//   node scripts/sign-index.mjs --key <secret key file> --public-key <.pub file>
//        [--expect-key <base64>] [--previous-key <secret key file> --previous-public-key <.pub file>]
//        [--dir <catalog folder>]
//   node scripts/sign-index.mjs --check [--expect-key <base64>] [--dir <catalog folder>]
//
// --dir is the folder that holds index.json (default: the root of personal-skills).
// --check only compares index.signed.json with index.json, with --expect-key and with
// origin/main as it is locally (git fetch first to update it); it does not verify the
// signature (an app test does).

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const USAGE =
  "Uso: sign-index.mjs --key <chiave segreta> --public-key <file .pub> [--expect-key <base64>] " +
  "[--previous-key <chiave segreta> --previous-public-key <file .pub>] [--dir <cartella>]\n" +
  "     sign-index.mjs --check [--expect-key <base64>] [--dir <cartella>]";
const RFC3339 = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(\.\d+)?(Z|[+-](\d{2}):(\d{2}))$/;
// The limits of the app: a larger index, or a .pub file, is refused before reading it.
const MAX_INDEX = 2 * 1024 * 1024;
const MAX_PUB = 1024;

function die(msg) {
  console.error(msg);
  process.exit(1);
}

// ---- arguments ----
const VALUE_OPTIONS = ["--key", "--public-key", "--expect-key", "--previous-key", "--previous-public-key", "--dir"];
const opts = {};
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === "--check") opts.check = true;
  else if (VALUE_OPTIONS.includes(a) && i + 1 < argv.length) opts[a.slice(2)] = argv[++i];
  else die(`Opzione non valida: ${a}\n${USAGE}`);
}
if (!!opts["previous-key"] !== !!opts["previous-public-key"]) die(`--previous-key e --previous-public-key vanno insieme.\n${USAGE}`);
if (opts.check && opts.key) die(`--check non si usa con --key.\n${USAGE}`);
if (!opts.check && (!opts.key || !opts["public-key"])) die(`Servono --key e --public-key.\n${USAGE}`);

const dir = path.resolve(opts.dir ?? root);
const indexPath = path.join(dir, "index.json");
const signedPath = path.join(dir, "index.signed.json");

function generatedAt(text) {
  try {
    const v = JSON.parse(text)?.generatedAt;
    const m = typeof v === "string" ? RFC3339.exec(v) : null;
    if (!m) return null;
    // As strict as the app: a real calendar day and time (Date.parse accepts 30 February).
    const [y, mo, d, h, mi, sec] = m.slice(1, 7).map(Number);
    const days = new Date(Date.UTC(y, mo, 0)).getUTCDate();
    const offsetOk = m[8] === "Z" || (Number(m[9]) < 24 && Number(m[10]) < 60);
    if (mo < 1 || mo > 12 || d < 1 || d > days || h > 23 || mi > 59 || sec > 59 || !offsetOk) return null;
    const t = Date.parse(v);
    return Number.isNaN(t) ? null : t;
  } catch {
    return null;
  }
}

function readSigned() {
  try {
    const doc = JSON.parse(fs.readFileSync(signedPath, "utf8"));
    return doc && typeof doc === "object" && typeof doc.index === "string" ? doc : null;
  } catch {
    return null;
  }
}

// ---- --check ----
if (opts.check) {
  if (!fs.existsSync(signedPath)) die("da firmare: manca index.signed.json");
  const doc = readSigned();
  let indexText = null;
  try { indexText = fs.readFileSync(indexPath, "utf8"); } catch {}
  if (!doc || doc.schema !== 1 || indexText === null || doc.index !== indexText)
    die("da firmare: index.signed.json non corrisponde a index.json");
  if (opts["expect-key"] !== undefined && doc.publicKey !== opts["expect-key"])
    die("index.signed.json non è firmato con la chiave attesa (--expect-key)");

  const git = (...args) => spawnSync("git", ["-C", dir, ...args], { encoding: "utf8", maxBuffer: 2 * MAX_INDEX + 1024 * 1024 });
  if (git("rev-parse", "--verify", "--quiet", "origin/main").status !== 0) {
    console.log("origin/main non c'è: confronto con origin/main saltato");
  } else if (git("cat-file", "-e", "origin/main:./index.signed.json").status !== 0) {
    console.log("index.signed.json non è ancora su origin/main: confronto con origin/main saltato");
  } else {
    const shown = git("show", "origin/main:./index.signed.json");
    if (shown.status !== 0) die(`index.signed.json di origin/main non si legge: ${shown.error?.message ?? shown.stderr}`);
    let remoteIndex = null;
    try { remoteIndex = JSON.parse(shown.stdout).index; } catch {}
    const remote = typeof remoteIndex === "string" ? generatedAt(remoteIndex) : null;
    const mine = generatedAt(doc.index);
    if (remote === null || mine === null) die("generatedAt di index.signed.json o di quello su origin/main non valido");
    if (mine < remote)
      die("generatedAt più vecchio di quello su origin/main: un catalogo non si annulla con git revert, si torna indietro in avanti");
    if (mine === remote && doc.index !== remoteIndex)
      die("generatedAt uguale a quello su origin/main con un indice diverso: rigenera index.json e firma di nuovo");
  }
  console.log("index.signed.json corrisponde a index.json");
  process.exit(0);
}

// ---- signing ----
let indexText;
try {
  if (fs.statSync(indexPath).size > MAX_INDEX) die(`index.json supera ${MAX_INDEX} byte: l'app non lo accetterebbe`);
  indexText = fs.readFileSync(indexPath, "utf8");
} catch { die(`index.json non si legge: ${indexPath}`); }
const newDate = generatedAt(indexText);
if (newDate === null) die("index.json non ha un generatedAt valido: rigeneralo con build-index.mjs");

// The public key: second line of the .pub file, base64 of 42 bytes starting with "Ed".
function readPublicKey(file) {
  let line = "";
  // Never more than a .pub file: a secret key given here by mistake is not read.
  try { if (fs.statSync(file).size <= MAX_PUB) line = (fs.readFileSync(file, "utf8").split("\n")[1] ?? "").trim(); } catch {}
  const bytes = Buffer.from(line, "base64");
  if (line.length !== 56 || bytes.length !== 42 || bytes.toString("latin1", 0, 2) !== "Ed" || bytes.toString("base64") !== line)
    die(`chiave pubblica non valida: ${file}`);
  return { line, bytes };
}

const pub = readPublicKey(opts["public-key"]);
const prev = opts["previous-public-key"] ? readPublicKey(opts["previous-public-key"]) : null;
if (opts["expect-key"] !== undefined && opts["expect-key"] !== pub.line) die("la chiave pubblica non è quella attesa (--expect-key)");

const old = readSigned();
const oldDate = old ? generatedAt(old.index) : null;
if (oldDate !== null) {
  if (newDate < oldDate)
    die("generatedAt più vecchio di quello di index.signed.json: un catalogo non si annulla, si torna indietro in avanti");
  if (newDate === oldDate && old.index !== indexText)
    die("generatedAt uguale a quello di index.signed.json con un indice diverso: rigenera index.json");
}

// Signs `file` with the secret key at `secretKey`, checks the result against `publicKey`.
function signAndVerify(file, secretKey, publicKeyFile, publicKey) {
  const sig = `${file}.minisig`;
  const signRun = spawnSync("minisign", ["-S", "-s", secretKey, "-m", file, "-x", sig], { stdio: "inherit" });
  if (signRun.status !== 0) throw new Error("minisign non ha firmato");
  const verifyRun = spawnSync("minisign", ["-V", "-H", "-p", publicKeyFile, "-m", file, "-x", sig], { stdio: ["ignore", "ignore", "inherit"] });
  const text = fs.readFileSync(sig, "utf8");
  const bytes = Buffer.from(text.split("\n")[1] ?? "", "base64");
  if (
    verifyRun.status !== 0 ||
    bytes.length !== 74 ||
    bytes.toString("latin1", 0, 2) !== "ED" ||
    !bytes.subarray(2, 10).equals(publicKey.bytes.subarray(2, 10))
  )
    throw new Error("la firma non verifica con la chiave pubblica data");
  return text;
}

let failure = null;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "personal-firma-"));
try {
  const file = path.join(tmp, "index.json");
  fs.writeFileSync(file, indexText);
  const doc = {
    schema: 1,
    index: indexText,
    publicKey: pub.line,
    signature: signAndVerify(file, opts.key, opts["public-key"], pub),
  };
  if (prev) {
    const keyFile = path.join(tmp, "key.txt");
    fs.writeFileSync(keyFile, pub.line);
    doc.keyChange = {
      publicKey: prev.line,
      signature: signAndVerify(keyFile, opts["previous-key"], opts["previous-public-key"], prev),
    };
  }
  fs.writeFileSync(signedPath, JSON.stringify(doc, null, 2) + "\n");
  // minisign prints the key id as the bytes read backwards, in upper case.
  const id = Buffer.from(pub.bytes.subarray(2, 10)).reverse().toString("hex").toUpperCase();
  console.log(`index.signed.json scritto (chiave ${id})`);
} catch (e) {
  failure = e;
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
// process.exit skips finally blocks, so the error is reported only after the cleanup.
if (failure) die(failure.message);
