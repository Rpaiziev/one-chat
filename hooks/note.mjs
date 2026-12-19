// Runs on /clear and puts the saved note into the new chat, so nobody has to type a command.
//   SessionEnd   (old chat): finds the note that belongs to this chat and leaves a marker
//   SessionStart (new chat): takes the marker, adds its own id to the note, hands the note to Claude
// In a terminal both hooks are started by the same Claude Code process, so its process id ties the
// two together even when several chats are open in one folder.
// The desktop app can clear differently: it stops the process and starts a new one, which reports
// "startup". There the app's own chat id, which survives the clear, finds the note by its Chat: line.
// Local files only: nothing is sent anywhere.
import fs from "node:fs";
import path from "node:path";

const MAX = 9000; // Claude Code cuts hook output at 10,000 characters
const FRESH = 60_000;

function findNote(dir, id) {
  const notes = fs.readdirSync(dir).filter((f) => f.endsWith(".md")).map((name) => {
    const file = path.join(dir, name);
    const line = fs.readFileSync(file, "utf8").match(/^History:(.*)$/m)?.[1] ?? "";
    return { name, at: line.indexOf(id), time: fs.statSync(file).mtimeMs };
  });
  // The earlier the id stands in the line, the newer this chat is for that note.
  return notes.filter((n) => n.at >= 0).sort((a, b) => a.at - b.at || b.time - a.time)[0]?.name;
}

function onEnd(dir, id) {
  const note = findNote(dir, id);
  if (note) fs.writeFileSync(path.join(dir, `.cleared-${process.ppid}.json`), JSON.stringify({ note, time: Date.now() }));
}

function takeMarker(dir) {
  const file = path.join(dir, `.cleared-${process.ppid}.json`);
  if (!fs.existsSync(file)) return;
  const marker = JSON.parse(fs.readFileSync(file, "utf8"));
  fs.unlinkSync(file);
  if (Date.now() - marker.time < FRESH) return marker.note;
}

function isRunning(pid) {
  try { process.kill(pid, 0); return true; } catch (e) { return e.code === "EPERM"; }
}

// Chat: <the app's chat id> <process id of the session that used the note last>
function findByChat(dir, source) {
  const chat = process.env.CLAUDE_CODE_HOST_SESSION_ID;
  if (!chat) return;
  const notes = fs.readdirSync(dir).filter((f) => f.endsWith(".md")).map((name) => {
    const file = path.join(dir, name), text = fs.readFileSync(file, "utf8");
    const [owner, pid] = (text.match(/^Chat:(.*)$/m)?.[1] ?? "").trim().split(/\s+/);
    return { name, file, text, owner, pid: Number(pid), time: fs.statSync(file).mtimeMs };
  }).filter((n) => n.owner === chat).sort((a, b) => b.time - a.time);
  // A Claude started from inside the chat inherits the chat id. The chat itself is still running then.
  const mine = notes.filter((n) => !n.pid || n.pid === process.ppid || !isRunning(n.pid));
  if (source !== "resume") return mine[0]?.name;
  for (const n of mine) { // same chat, new process: remember it, and keep the order of the notes
    fs.writeFileSync(n.file, setPid(n.text));
    fs.utimesSync(n.file, n.time / 1000, n.time / 1000);
  }
}

const setPid = (text) => text.replace(/^(Chat:[ \t]*\S+).*$/m, (_, start) => `${start} ${process.ppid}`);

function onStart(dir, id, source) {
  const note = takeMarker(dir) ?? findByChat(dir, source);
  if (!note) return;
  const file = path.join(dir, note), topic = note.slice(0, -3);
  let text = fs.readFileSync(file, "utf8");
  // Keeps the chain: the next /clear finds the note again, and the search covers this chat too.
  text = text.replace(/^History:[ \t]*/m, (m) => `${m.trimEnd()} ${id}, `);
  text = setPid(text);
  fs.writeFileSync(file, text);
  const body = text.length > MAX ? `The note is too long to include. Read it now: ${file}` : text;
  console.log(JSON.stringify({
    systemMessage: `one-chat: the note "${topic}" is loaded, just go on.`,
    hookSpecificOutput: {
      hookEventName: "SessionStart",
      additionalContext: `The user cleared the chat, and the one-chat plugin loaded the note saved before that (${file}). Follow "Continue" in the one-chat skill: no need to read the file again. If the user's next message starts something unrelated, leave the note aside.\n\n${body}`,
    },
  }));
}

try {
  const input = JSON.parse(fs.readFileSync(0, "utf8"));
  const dir = path.join(process.env.CLAUDE_PROJECT_DIR || input.cwd, ".claude", "one-chat");
  if (fs.existsSync(dir)) {
    if (input.hook_event_name === "SessionEnd") onEnd(dir, input.session_id);
    if (input.hook_event_name === "SessionStart") onStart(dir, input.session_id, input.source);
  }
} catch (e) {
  console.error("one-chat: " + e.message); // a broken note must never get in the way of a new chat
}
