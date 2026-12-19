---
name: one-chat-light
description: Saves the state of the work in a long chat to a short Markdown note, so the user can clear the chat and go on from the note. Use when the user asks to save the chat, make a checkpoint, or save and clear, and when they ask to continue from a saved note.
---

# one-chat-light

Every step sends the whole conversation to the model again. Make the conversation short instead: write down what matters, let the user clear the chat, then go on from the note.

Notes live in the project, in `.claude/one-chat/<topic>.md`, one per line of work, so two chats in the same folder do not overwrite each other.

## Save

When the user asks to save:

1. Write the note from the template below, using only this conversation. If a note for this topic exists, read it first and rewrite it as a whole: keep what still holds, drop what is finished or no longer true. Aim for one page, at most about 1,000 words.
2. Make sure `.claude/one-chat/.gitignore` exists with a single line that holds only an asterisk. Notes can hold private context and should not reach a repository by accident.
3. Show the user a short summary of what was saved and ask whether anything is missing. A correction now is cheaper than a wrong guess later.
4. Tell them to type `/clear`, and then to write "Continue from the saved note" with the topic name.

Save between tasks, not in the middle of one: half-done reasoning does not survive well in a note.

### Template

```markdown
# <topic>
Saved: <date>

## Goal
What the user wants in the end, in one or two sentences.

## Rules and decisions
What the user decided, wants or rejected, with the reason when it is known. Quote their words when the wording matters.

## Done
What is finished, with file paths. What was verified, and what was not.

## Where things are
Files, settings and names needed to go on. Paths, not contents.

## Traps
What failed and what works instead.

## Last messages
The user's last few messages, close to their own words.

## Next step
The one thing to do first, and anything waiting for the user's answer.
```

Never write passwords, keys or tokens into a note. Write where they are kept.

## Continue

When the user asks to continue from a saved note:

1. Read the note for the topic. If no topic was given and there are several notes, list them and ask which one.
2. Say in one or two lines where the work stands and what comes next, then go on. Do not read the project again "to be sure": open a file when the next step needs it.
3. Treat the note as a record from the past. Check a path or a fact before acting on it in a way that is hard to undo.
4. If the user refers to something that is not in the note, say so and ask, then add the answer to the note.
