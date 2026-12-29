# question-menu

English | [中文](README.md)

> A menu of every question you asked in this Claude Code session, each condensed to a short title. Click one to jump to its answer.

In a long session it is tedious to scroll back and find how a question was answered. This plugin lists every question you asked to the right of the conversation, each condensed to a short title. Click one to jump to its answer.

```
▾ 我的问题 2 · 收起
1 东京亲子景点列表
2 大阪亲子景点与省钱交通
```

The interface text is in Chinese (the header reads "My questions 2 · collapse"); titles follow the language of your question.

## What it does

- **Condensed titles**: the menu never shows your raw text. Haiku writes a title of at most 14 Chinese characters or 5 English words, and follow-ups such as "is it any good?" get their subject filled in from earlier questions. Until a title is ready the row shows `待概括…` ("to be summarized").
- **Click to jump**: click a row in the side pane and the conversation scrolls to that answer.
- **Collapse**: click the header to close the side pane, leaving one line above the right end of the input box. Click that line to bring the pane back. While collapsed, new questions don't reopen it.
- **Floating menu**: when the terminal is too narrow for the side pane (under 144 columns, unless you opened it yourself), a floating menu appears above the right end of the input box. Click its header to collapse or expand, and `[▲]` `[▼]` to page. Clicking a row fills in `/q N`; press Enter to jump.
- **`/q` command**: `/q` opens the side pane and lists every question; `/q N` jumps to the answer to question N.

## Quick start

```bash
claude plugin marketplace add freeyiyi1993/question-menu
claude plugin install question-menu@cc-plugins
```

Restart Claude Code, run `/tui fullscreen` if you are not already in the fullscreen interface, and ask something. The menu appears on the right.

## How it works

This is a Claude Code hooks-module plugin (`hooks/hooks.json` points to `hooks/register.tsx`) that handles these events:

| Event | What it does |
|---|---|
| `session.append` | When a message is stored: what you send from the input box becomes a question, and Claude's later replies with text become its answer |
| `turn.complete`, `session.start` | After each turn, and on start or resume, checks against the transcript and adds missed questions (live recording can be skipped when another plugin handles a message first) |
| `ui.render` (`Pane`) | Draws the side pane; each row is a `Button` |
| `ui.render` (`BesidePrompt`), `ui.message` | Draws the floating menu (`menu-client.tsx`) when the side pane isn't showing, and handles its clicks |
| `ui.close` | Closing the side pane with the built-in control also counts as collapsing; `/q` reopens it |
| `command.run` (`q`) | Handles `/q` |

Titles are written in `hooks/summary.ts`, which calls `$.model.complete` (model `haiku`) in the background without blocking the conversation. Each question is summarized once; a failure is retried at the next question or the end of the next turn. Titles and questions are kept in the plugin's own state, per session.

## Limitations

- **Needs the fullscreen interface**: in the classic interface the menu only shows above the input box. It can't be clicked, and `/q N` can't jump.
- **Other terminals are untested**: it has only been tested in tmux on macOS. Other terminals and systems are untested.
- **Titles use your quota**: they use the current session's login and quota, with one small Haiku call per new question that sends the question's text (up to 1,000 characters) to the model.
- **The floating menu needs an extra Enter**: Claude Code only treats clicks on side pane buttons as the user's own action, so a click in the floating menu can't scroll the conversation directly.
- **Narrow terminals**: under 110 columns, an open side pane is shown above the input box.
- **Terminal only**: it doesn't work at all in the Claude Code desktop app, IDEs or on the web, and `claude -p` doesn't trigger titles.
- Slash commands and system-injected messages (starting with `<`) don't count as questions. A question's "answer" is the last reply with text in that turn.
- After the conversation is compacted, old questions stay in the menu, but their messages may no longer be in view; the plugin then tells you it can't jump there.
- It needs a Claude Code version that supports hooks modules. The author tested on 2.1.358.

## Development

```bash
claude plugin test question-menu       # runs everything in tests/
claude plugin validate question-menu
```

## License

[MIT](../LICENSE)
