// Runs when the user sends a message. Once the conversation has grown by 100,000 tokens, it asks
// Claude to offer a save at the end of the answer. After that it speaks up only when the growth has
// doubled (200,000, 400,000 ...), so it does not nag. Below the limit it prints nothing and costs nothing.
// Local files only: nothing is sent anywhere.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const LIMIT = 100_000;
const CHUNK = 8 * 1024 * 1024; // transcripts can pass 100 MB: the two ends are enough

function chunk(file, fromEnd) {
  const size = fs.statSync(file).size, length = Math.min(size, CHUNK), buffer = Buffer.alloc(length);
  const fd = fs.openSync(file, "r");
  try { fs.readSync(fd, buffer, 0, length, fromEnd ? size - length : 0); } finally { fs.closeSync(fd); }
  return buffer.toString("utf8").split("\n");
}

function context(line) {
  if (!line.includes('"type":"assistant"') || !line.includes('"usage"')) return 0;
  let r; try { r = JSON.parse(line); } catch { return 0; } // a line cut by the chunk
  const u = r.message?.usage;
  if (r.type !== "assistant" || r.isSidechain || !u) return 0;
  return (u.input_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0);
}

function firstOf(lines) {
  for (const line of lines) { const n = context(line); if (n) return n; }
  return 0;
}

try {
  const { session_id: id, transcript_path: file, prompt = "" } = JSON.parse(fs.readFileSync(0, "utf8"));
  if (/^[\w-]+$/.test(id || "") && file && fs.existsSync(file) && !/^\s*\/|one-chat/.test(prompt)) {
    const first = firstOf(chunk(file, false)), last = firstOf(chunk(file, true).reverse());
    const grown = first && last ? last - first : 0;
    const level = grown >= LIMIT ? Math.floor(Math.log2(grown / LIMIT)) + 1 : 0;
    const state = path.join(os.tmpdir(), `one-chat-${id}.txt`);
    const said = fs.existsSync(state) ? Number(fs.readFileSync(state, "utf8")) || 0 : 0;
    if (level > said) {
      fs.writeFileSync(state, String(level));
      const k = (n) => `${Math.round(n / 1000)},000`;
      console.log(JSON.stringify({
        hookSpecificOutput: {
          hookEventName: "UserPromptSubmit",
          additionalContext: `one-chat plugin: every step in this chat now carries about ${k(grown)} tokens of old conversation, on top of the fixed ${k(first)}. Do the user's request first. Then end your answer with one line, in the user's language, that names the ${k(grown)} and offers to save the chat with the one-chat skill so it can be cleared. Do not save before the user agrees.`,
        },
      }));
    }
  }
} catch (e) {
  console.error("one-chat: " + e.message); // a reminder must never get in the way of a message
}
