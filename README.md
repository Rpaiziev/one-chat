# one-chat

A Claude Code plugin that lets you stay in one chat for weeks without sending its whole history to the model on every step.

## The problem

Claude Code sends the full conversation again with every step, and one request can take dozens of steps. In a long chat, a one-line fix carries everything you ever said there.

These are real numbers from the chat this skill was written in, read from its transcript:

| | |
|---|---|
| Steps | 713 |
| Context at the first step | 85,000 tokens |
| Context at a typical (median) step | 421,000 tokens |
| Context at the largest step | 964,000 tokens |

About 98% of those tokens were cached reads, which are billed at a lower rate. So the money saved is smaller than the raw numbers suggest, but it is paid on every step.

## What it does

1. **Save.** Claude writes a one-page note: the goal, your decisions, what is done, where the files are, what failed, your last messages and the next step. You check it.
2. **Clear.** You type `/clear`. You stay in the same project folder.
3. **Continue.** The note loads by itself. Just write your next message: Claude has the note, not the history.
4. **Look up.** If an old detail is missing, a small script searches the transcript on your disk and returns a few short snippets.

You do not have to watch the size. When the conversation has grown by 100,000 tokens, Claude offers a save at the end of its answer. If you pass, it asks again only when the growth has doubled.

## Install

You need Claude Code, and Node 18 or newer on your `PATH`. In Claude Code, type:

```
/plugin install one-chat --marketplace Rpaiziev/one-chat
```

Or in a terminal:

```
claude plugin install one-chat --marketplace Rpaiziev/one-chat
```

If your version does not know `--marketplace`, run `/plugin marketplace add Rpaiziev/one-chat` first, then `/plugin install one-chat@one-chat`. Start a new session afterwards.

Without the plugin: copy the folder `skills/one-chat` into `~/.claude/skills/` (Windows: `%USERPROFILE%\.claude\skills\`). You then have no reminder, and you type `/one-chat continue` after a clear.

## Use

| You type | What happens |
|---|---|
| `/one-chat save` | Writes the note and shows you a summary |
| `/clear` | Empties the conversation (built into Claude Code) |
| Your next message | Claude goes on from the note |
| "What did we decide about the logo?" | Searches the old history if the note does not say |

To see your own numbers, ask Claude to "run the one-chat stats" or "show what one-chat has saved".

## What it saved here

The same chat, after three clears:

| After clear | Steps so far | Old conversation not sent again, per step |
|---|---|---|
| 1 | 21 | 110,000 tokens |
| 2 | 17 | 43,000 tokens |
| 3 | 5 | 65,000 tokens |

Together about 3.4 million tokens, or 40% of what those 43 steps would have read. The fixed part, about 88,000 tokens per step in this setup, stayed the same. This is an estimate: it compares each step with the size of the chat just before the clear, and it does not subtract the steps spent on writing the note.

## What it cannot do

- It cannot stop Claude Code from sending the current conversation. It only helps once you clear.
- A note is not the whole history. Small details get lost until you ask for them, so read the note before you clear.
- It does not shrink the fixed part of the context: system prompt, tools, connectors and your `CLAUDE.md`. Turning off connectors you do not use helps there.
- In a short chat it saves nothing. Writing the note costs one or two steps.
- The transcript format is internal to Claude Code and may change. If it does, search and stats can break, but your notes are plain Markdown and stay readable.

Claude Code also has `/compact`, which summarizes the chat for you. The difference here is that the note is a file you can read, correct and keep.

## Privacy

Everything stays on your computer. The scripts read local transcripts and have no network code. The plugin runs them when you send a message, start a session or clear the chat. Notes go to `.claude/one-chat/` in your project, with a `.gitignore` so they are not committed. The script hides common key formats in its output, but that is a best effort: do not paste secrets into a chat.

## License

MIT
