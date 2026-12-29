# question-menu

[English](README.en.md) | 中文

> A menu of every question you asked in this Claude Code session, each condensed to a short title. Click one to jump to its answer.

长会话里往回找「我刚才问的那个问题，它怎么答的」很费劲。这个插件在对话右边列出你问过的所有问题，每个概括成一个短标题，点一下就跳到对应的回答。

```
▾ 我的问题 2 · 收起
1 东京亲子景点列表
2 大阪亲子景点与省钱交通
```

## 能做什么

- **概括标题**：菜单里不放原文，由 Haiku 概括成 14 个字以内的标题；「那好用吗」这类追问会结合前面的问题补全主语。概括好之前显示「待概括…」。
- **点击跳转**：点侧栏里的一行，对话直接滚到那段回答。
- **收起**：点侧栏顶部的标题，侧栏关掉，输入框右上方只留一行；再点那一行，侧栏回来。收起后新问题不会自动打开侧栏。
- **浮层**：终端太窄放不下侧栏时（不到 144 列且没手动打开过），改用输入框右上方的浮动菜单。点标题收起 / 展开，`[▲]` `[▼]` 翻页；点某一行会填好 `/q N`，按回车跳。
- **`/q` 命令**：`/q` 打开侧栏并列出全部问题，`/q N` 跳到第 N 个问题的回答。

## 快速开始

```bash
claude plugin marketplace add freeyiyi1993/question-menu
claude plugin install question-menu@cc-plugins
```

重启 Claude Code，输入 `/tui fullscreen` 切到全屏界面（已经是全屏就不用），问一个问题，右边就会出现菜单。

## 怎么做的

这是一个 Claude Code hooks 模块插件（`hooks/hooks.json` 指向 `hooks/register.tsx`），挂了这些事件：

| 事件 | 做什么 |
|---|---|
| `session.append` | 新消息入库时：你在输入框发的消息记成问题；之后 Claude 有文字的回复记成这个问题的回答 |
| `turn.complete`、`session.start` | 每轮结束、启动 / resume 时，用对话记录重新对一遍，补上漏记的问题（其他插件先处理了消息时，实时记录可能被跳过） |
| `ui.render`（`Pane`） | 画侧栏，每行是一个 `Button` |
| `ui.render`（`BesidePrompt`）、`ui.message` | 侧栏没显示时画浮层（`menu-client.tsx`），处理它的点击 |
| `ui.close` | 你用自带的方式关掉侧栏，也算收起；`/q` 重新打开 |
| `command.run`（`q`） | 处理 `/q` |

概括在 `hooks/summary.ts`：后台调用 `$.model.complete`（模型 `haiku`），不挡对话；每个问题只概括一次，失败了等下一次提问或下一轮结束再试。标题和问题一起存在插件自己的 state 里，按会话保存。

## 限制

- **必须用全屏界面**：非全屏（classic）界面里，菜单只显示在输入框上方，不能点击，`/q N` 也跳不过去。
- **其他终端未实测**：只在 macOS 的 tmux 里测过，其他终端和系统没有实测。
- **概括要花额度**：用的是当前会话的登录和额度，每个新问题一次 Haiku 小调用，会把问题原文（最多 1000 字）发给模型。
- **浮层里要多按一次回车**：Claude Code 只认侧栏按钮的点击是用户本人操作，浮层里的点击不能直接滚动对话。
- **窄终端**：不到 110 列时，打开的侧栏会显示在输入框上方。
- **只支持终端**：Claude Code 桌面版、IDE、网页版里完全不工作，`claude -p` 也不会触发概括。
- 斜杠命令、系统注入的消息（以 `<` 开头）不算问题；一个问题的「回答」取这一轮最后一段有文字的回复。
- 对话被压缩（compact）后，旧问题仍留在菜单里，但对应消息可能已经不在视图里，会提示跳不过去。
- 需要支持 hooks 模块的 Claude Code 版本，作者在 2.1.358 上测试。

## 开发

```bash
claude plugin test question-menu       # 跑 tests/ 下全部测试
claude plugin validate question-menu
```

## License

[MIT](../LICENSE)
