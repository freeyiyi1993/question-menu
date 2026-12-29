# question-menu

[English](README.md) | 中文

给 [Claude Code](https://claude.com/claude-code) 用的问题菜单：把你在这次会话里问过的每个问题概括成短标题，列在对话旁边，点一下跳到对应的回答。

```
▾ 我的问题 3 · 收起
1 东京亲子景点列表
2 大阪亲子景点与省钱交通
3 东京带老人出行建议
```

详细说明：[question-menu/README.md](question-menu/README.md)

> **实测情况：** 只在 Claude Code 2.1.358、macOS + tmux 上测过。其他终端（iTerm2、Terminal.app、Ghostty、VS Code 等）、Linux 和 Windows 都没有实测。欢迎反馈问题。

## 安装

```bash
claude plugin marketplace add freeyiyi1993/question-menu
claude plugin install question-menu@cc-plugins
```

重启 Claude Code，问一个问题就会出现菜单。只支持终端，桌面版、IDE、网页版里不工作。

## 使用前知道

- 界面文字是中文；标题跟随你提问的语言。
- 标题由 Haiku 概括，用你自己的 Claude Code 登录和额度，每个问题最多发送 1000 字。

## License

[MIT](LICENSE)
