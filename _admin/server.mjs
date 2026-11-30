// Local word editor: `node _admin/server.mjs`, then open the printed address.
// Edits words.js and words-adult.js in place, one line per word, keeping comments and order.
// The leading underscore keeps GitHub Pages (Jekyll) from publishing this folder.
import { createServer } from "node:http";
import { createHash } from "node:crypto";
import { readFile, writeFile, rename } from "node:fs/promises";
import { join } from "node:path";

const ROOT = join(import.meta.dirname, "..");
const PORT = Number(process.env.PORT) || 4321;
const FILES = { main: "words.js", adult: "words-adult.js" };
const MAX_LEN = 60;

const ROW = /^\s*\{ en: ("(?:[^"\\]|\\.)*"), hu: ("(?:[^"\\]|\\.)*") \},\s*$/;
const SECTION = /^\s*\/\/ -{2,}\s*(.*?)\s*-{2,}\s*$/;
const hash = (text) => createHash("sha256").update(text).digest("hex");
const fail = (status, message) => Object.assign(new Error(message), { status });

async function load(list) {
  const text = await readFile(join(ROOT, FILES[list]), "utf8");
  const rows = [];
  let section = "";
  text.split("\n").forEach((line, i) => {
    const s = line.match(SECTION);
    if (s) section = s[1];
    const m = line.match(ROW);
    if (m) rows.push({ line: i, en: JSON.parse(m[1]), hu: JSON.parse(m[2]), section });
  });
  return { text, hash: hash(text), rows };
}

function cleanWord(value) {
  const word = typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
  if (!word) throw fail(400, "A word can't be empty.");
  if (word.length > MAX_LEN) throw fail(400, `"${word}" is longer than ${MAX_LEN} characters.`);
  return word;
}

// Build the new text for one file without writing anything yet.
async function plan(list, change) {
  const current = await load(list);
  if (change.hash !== current.hash) {
    throw fail(409, `${FILES[list]} changed on disk since this page loaded it. Nothing was saved. Reload the page and redo the edits.`);
  }
  const known = new Set(current.rows.map((r) => r.line));
  const lines = current.text.split("\n");
  const removed = new Set(change.removed ?? []);
  const edits = change.edits ?? [];
  for (const n of [...removed, ...edits.map((e) => e.line)]) {
    if (!known.has(n)) throw fail(400, `Line ${n + 1} of ${FILES[list]} is not a word.`);
  }
  if (removed.size >= known.size) throw fail(400, "A list needs at least one word.");
  for (const e of edits) {
    lines[e.line] = `  { en: ${JSON.stringify(cleanWord(e.en))}, hu: ${JSON.stringify(cleanWord(e.hu))} },`;
  }
  return { list, text: lines.filter((_, i) => !removed.has(i)).join("\n") };
}

async function save(body) {
  const plans = [];
  for (const list of Object.keys(FILES)) {
    if (body?.[list]) plans.push(await plan(list, body[list]));
  }
  for (const p of plans) {
    const target = join(ROOT, FILES[p.list]);
    await writeFile(target + ".tmp", p.text);
    await rename(target + ".tmp", target);
  }
}

async function readJson(req) {
  let text = "";
  for await (const chunk of req) {
    text += chunk;
    if (text.length > 2_000_000) throw fail(413, "Request too large.");
  }
  try { return JSON.parse(text); } catch { throw fail(400, "Invalid JSON."); }
}

const server = createServer(async (req, res) => {
  const send = (status, type, data) => {
    res.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store" });
    res.end(data);
  };
  const json = (status, data) => send(status, "application/json; charset=utf-8", JSON.stringify(data));
  try {
    // only answer this machine's own browser, so other websites can't read or edit the files
    const hosts = [`localhost:${PORT}`, `127.0.0.1:${PORT}`];
    if (!hosts.includes(req.headers.host)) throw fail(403, "Forbidden.");
    const origin = req.headers.origin;
    if (origin && !hosts.some((h) => origin === `http://${h}`)) throw fail(403, "Forbidden.");

    const route = `${req.method} ${req.url.split("?")[0]}`;
    if (route === "GET /") {
      send(200, "text/html; charset=utf-8", await readFile(join(import.meta.dirname, "index.html")));
    } else if (route === "GET /api/words") {
      const out = {};
      for (const list of Object.keys(FILES)) {
        const { hash, rows } = await load(list);
        out[list] = { file: FILES[list], hash, rows };
      }
      json(200, out);
    } else if (route === "POST /api/save") {
      if (!req.headers["content-type"]?.startsWith("application/json")) throw fail(415, "Expected JSON.");
      await save(await readJson(req));
      json(200, { ok: true });
    } else {
      throw fail(404, "Not found.");
    }
  } catch (err) {
    if (!err.status) console.error(err);
    json(err.status ?? 500, { error: err.message });
  }
});

server.on("error", (err) => {
  console.error(err.code === "EADDRINUSE" ? `Port ${PORT} is in use. Try: PORT=${PORT + 1} node _admin/server.mjs` : err);
  process.exit(1);
});
server.listen(PORT, "127.0.0.1", () => console.log(`Word editor: http://localhost:${PORT}  (Ctrl+C to stop)`));
