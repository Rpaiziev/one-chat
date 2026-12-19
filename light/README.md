# one-chat-light

Stay in one long chat without sending its whole history to the model on every step.

## The problem

Claude sends the full conversation again with every step, and one request can take dozens of steps. In a long chat, a one-line fix carries everything that was ever said there.

## What it does

1. **Save.** You say "Save the chat". Claude writes a one-page note: the goal, your decisions, what is done, where the files are, what failed, your last messages and the next step. You check it.
2. **Clear.** You type `/clear`.
3. **Continue.** You write "Continue from the saved note". Claude reads the note and goes on, without the old conversation.

The note is a Markdown file in your project, in `.claude/one-chat/`. You can read it, correct it and keep it.

## Examples

- "Save the chat under the topic website."
- "Continue from the saved note website."
- "Which saved notes are there?"

## What it cannot do

- It cannot shrink the current conversation. It only helps once you clear.
- A note is not the whole history. Small details get lost, so read the note before you clear.
- It does not change the fixed part of the context: system prompt, tools, connectors and your own instructions.
- In a short chat it saves nothing. Writing the note costs one or two steps.

## Privacy

This plugin is only an instruction for Claude. It contains no scripts, no hooks and no network access, and its author receives nothing. Notes stay in your project until you delete them, with an ignore file so that Git does not commit them. Do not put passwords into a chat.

## Full version

The [full version on GitHub](https://github.com/Rpaiziev/one-chat) also loads the note by itself after a clear, reminds you when the chat has grown, searches older chats on your computer and shows the savings in numbers. It uses small local scripts for that and is not part of this plugin. Use one of the two, not both.

## Help

Questions and problems: [GitHub issues](https://github.com/Rpaiziev/one-chat/issues).

## License

MIT
