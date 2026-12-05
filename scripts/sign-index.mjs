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
//   node scripts/sign-index.mjs --check [--dir <catalog folder>]
//
// --dir is the folder that holds index.json (default: the root of personal-skills).
// --check only compares index.signed.json with index.json (and with origin/main); it
// does not verify the signature (an app test does).

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const USAGE =
  "Uso: sign-index.mjs --key <chiave segreta> --public-key <file .pub> [--expect-key <base64>] " +
  "[--previous-key <chiave segreta> --previous-public-key <file .pub>] [--dir <cartella>]\n" +
  "     sign-index.mjs --check [--dir <cartella>]";
const RFC3339 = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/;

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
    return typeof v === "string" && RFC3339.test(v) && !Number.isNaN(Date.parse(v)) ? Date.parse(v) : null;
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

  const git = spawnSync("git", ["-C", dir, "show", "origin/main:./index.signed.json"], { encoding: "utf8" });
  if (git.status === 0) {
    let remote = null;
    try { remote = generatedAt(JSON.parse(git.stdout).index); } catch {}
    const mine = generatedAt(doc.index);
    if (remote !== null && mine !== null && mine < remote)
      die("generatedAt più vecchio di quello su origin/main: un catalogo non si annulla con git revert, si torna indietro in avanti");
  }
  console.log("index.signed.json corrisponde a index.json");
  process.exit(0);
}

// ---- signing ----
let indexText;
try { indexText = fs.readFileSync(indexPath, "utf8"); } catch { die(`index.json non si legge: ${indexPath}`); }
const newDate = generatedAt(indexText);
if (newDate === null) die("index.json non ha un generatedAt valido: rigeneralo con build-index.mjs");

// The public key: second line of the .pub file, base64 of 42 bytes starting with "Ed".
function readPublicKey(file) {
  let line = "";
  try { line = (fs.readFileSync(file, "utf8").split("\n")[1] ?? "").trim(); } catch {}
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
