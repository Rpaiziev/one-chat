#!/usr/bin/env node
// Reads a Claude Code transcript from disk, so the model does not have to.
//   stats                 size of the context per step, and how much of it is the conversation
//   savings               what the clears have spared so far (pass the note's History ids, newest first)
//   tail [n]              the user's last n messages
//   find <text>           short snippets that contain the text, newest first
// Options: --session <id> (repeatable; default: the current session)   --limit <n>
// Local files only: nothing is sent anywhere.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import readline from "node:readline";

const args = process.argv.slice(2), ids = [], rest = [];
let limit = 8;
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--session") ids.push(args[++i]);
  else if (args[i] === "--limit") limit = Number(args[++i]);
  else rest.push(args[i]);
}
const [cmd, ...words] = rest;
const fail = (m) => { console.error(m); process.exit(1); };
if (!["stats", "savings", "tail", "find"].includes(cmd)) fail("usage: history.mjs stats | savings | tail [n] | find <text>   [--session <id>] [--limit <n>]");
if (!Number.isInteger(limit) || limit < 1) fail("--limit needs a whole number above 0");
if (!ids.length) {
  if (!process.env.CLAUDE_CODE_SESSION_ID) fail("No current session id found. Pass --session <id>.");
  ids.push(process.env.CLAUDE_CODE_SESSION_ID);
}

const root = path.join(process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), ".claude"), "projects");
function locate(id) {
  if (!/^[\w-]+$/.test(id || "")) fail("That is not a session id: " + id);
  const dirs = fs.existsSync(root) ? fs.readdirSync(root) : [];
  for (const d of dirs) { const f = path.join(root, d, id + ".jsonl"); if (fs.existsSync(f)) return f; }
  fail("No transcript on disk for session " + id);
}

// Best effort only: common key formats and "password: x" pairs.
const mask = (s) => s
  .replace(/\b(sk-[\w-]{12,}|gh[pousr]_\w{20,}|github_pat_\w{20,}|AKIA[0-9A-Z]{16}|AIza[\w-]{30,}|xox[abposr]-[\w-]{10,}|eyJ[\w-]{10,}\.[\w-]+\.[\w-]+)/g, "[hidden]")
  .replace(/((?:api[_-]?key|secret|token|password|passwort|пароль)["']?\s*[:=]\s*["']?)[^\s"',;]{6,}/gi, "$1[hidden]");
const clean = (s) => mask(s.replace(/<system-reminder>[\s\S]*?<\/system-reminder>/g, " ")).replace(/\s+/g, " ").trim();

function texts(content) {
  if (typeof content === "string") return [content];
  if (!Array.isArray(content)) return [];
  return content.flatMap((b) => b.type === "text" ? [b.text] : b.type === "tool_use" ? [JSON.stringify(b.input)] : b.type === "tool_result" ? texts(b.content) : []);
}
async function* rows(id) {
  const lines = readline.createInterface({ input: fs.createReadStream(locate(id)), crlfDelay: Infinity });
  for await (const line of lines) {
    if (!/"type":"(user|assistant)"/.test(line)) continue;
    let r; try { r = JSON.parse(line); } catch { continue; }
    if ((r.type === "user" || r.type === "assistant") && r.message && !r.isSidechain) yield r;
  }
}
const isTool = (r) => Array.isArray(r.message.content) && r.message.content.some((b) => b.type === "tool_result");
const isPerson = (r) => r.type === "user" && !r.isMeta && !r.isCompactSummary && !isTool(r) && (!r.origin?.kind || r.origin.kind === "human");
const when = (r) => (r.timestamp || "").slice(0, 16).replace("T", " ");

if (cmd === "tail") {
  const n = Number(words[0] || 8), out = [];
  if (!Number.isInteger(n) || n < 1) fail("tail needs a whole number above 0");
  for await (const r of rows(ids[0])) {
    if (!isPerson(r)) continue;
    const t = clean(texts(r.message.content).join(" "));
    if (t) { out.push(`[${when(r)}] ${t.slice(0, 1200)}`); if (out.length > n) out.shift(); }
  }
  console.log(out.join("\n"));
}

if (cmd === "find") {
  const q = words.join(" ").toLowerCase(), hits = [];
  if (!q) fail("find needs a word or phrase");
  for (const id of ids) for await (const r of rows(id)) {
    const t = clean(texts(r.message.content).join(" ")), at = t.toLowerCase().indexOf(q);
    if (at < 0 || t.includes("history.mjs")) continue; // skip our own searches
    const who = isPerson(r) ? "user" : r.type === "assistant" ? "claude" : r.isCompactSummary ? "summary" : "tool";
    hits.push({ ts: r.timestamp || "", line: `[${when(r)}] ${who}: …${t.slice(Math.max(0, at - 150), at + q.length + 250)}…` });
  }
  hits.sort((a, b) => b.ts.localeCompare(a.ts));
  console.log(`${hits.length} matches, showing ${Math.min(limit, hits.length)}`);
  for (const h of hits.slice(0, limit)) console.log(h.line);
}

// The context size of every step: one answer can span several rows with the same message id.
async function contexts(id) {
  const steps = new Map();
  for await (const r of rows(id)) {
    const u = r.message.usage;
    if (r.type === "assistant" && u && r.message.id) steps.set(r.message.id, (u.input_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0));
  }
  return [...steps.values()].filter(Boolean);
}
const f = (x) => Math.round(x).toLocaleString("en-US");
const sum = (s) => s.reduce((a, b) => a + b, 0);

if (cmd === "stats") {
  const s = await contexts(ids[0]), host = process.env.CLAUDE_CODE_HOST_SESSION_ID, pid = process.env.CLAUDE_PID;
  if (!s.length) fail("No finished steps in this session yet.");
  console.log(`session             ${ids[0]}`);
  console.log(`chat                ${host && pid ? `${host} ${pid}` : "none"}`);
  console.log(`steps               ${f(s.length)}`);
  console.log(`context, last step  ${f(s.at(-1))} tokens`);
  console.log(`  fixed part        ${f(Math.min(s[0], s.at(-1)))} tokens (the first step: system prompt, tools, connectors; /clear does not remove it)`);
  console.log(`  conversation      ${f(Math.max(0, s.at(-1) - s[0]))} tokens (what a save and /clear would remove, except for the note)`);
  console.log(`context, average    ${f(sum(s) / s.length)} tokens`);
  console.log(`read in total       ${f(sum(s))} tokens (cached reads included; those are billed at a lower rate)`);
}

// After a clear, every step is spared what the chat before it carried at its end. Only the last clear
// before each chat is counted, so the result is a low estimate for a note that went through several.
if (cmd === "savings") {
  if (ids.length < 2) fail("savings needs at least two --session ids, newest first (the History: line of the note)");
  const chats = [];
  for (const id of ids) chats.push({ id, s: await contexts(id) });
  const used = chats.filter((c) => c.s.length);
  let total = 0, read = 0;
  for (let i = 0; i < used.length - 1; i++) {
    const { id, s } = used[i], spared = Math.max(0, used[i + 1].s.at(-1) - s[0]);
    total += spared * s.length; read += sum(s);
    console.log(`${id.slice(0, 8)}  ${f(s.length)} steps, each without ${f(spared)} tokens of old conversation = ${f(spared * s.length)} saved`);
  }
  if (!read) fail("No finished steps after a clear yet.");
  console.log(`saved in total      ${f(total)} tokens (estimate), ${Math.round(100 * total / (total + read))}% of what these chats would have read`);
  console.log(`fixed part          ${f(used[0].s[0])} tokens in every step, not changed by a clear`);
  console.log("Most of the saved tokens are cached reads, which are billed at a lower rate. The steps for writing the note are not subtracted.");
}
