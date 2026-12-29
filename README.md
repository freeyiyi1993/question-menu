# question-menu

English | [中文](README.zh-CN.md)

A menu for [Claude Code](https://claude.com/claude-code) that condenses every question you asked this session into a short title and lists them beside the conversation. Click one to jump to its answer.

![Claude Code with the question menu in a pane on the right; question 3 is highlighted](docs/screenshot.png)

Details: [question-menu/README.en.md](question-menu/README.en.md)

> **Testing status:** only tested on Claude Code 2.1.358, macOS + tmux. Other terminals (iTerm2, Terminal.app, Ghostty, VS Code, …), Linux and Windows are untested. Bug reports are welcome.

## Install

```bash
claude plugin marketplace add freeyiyi1993/question-menu
claude plugin install question-menu@cc-plugins
```

Restart Claude Code, run `/tui fullscreen` if you are not already in the fullscreen interface (the classic one can't click or jump), and ask something. It works in the terminal only, not in the desktop app, IDEs or on the web.

## Good to know

- The interface text is in Chinese; titles follow the language of your question.
- Titles are written by Haiku through your own Claude Code login and count toward your usage. Up to 1,000 characters of each question are sent.

## License

[MIT](LICENSE)
