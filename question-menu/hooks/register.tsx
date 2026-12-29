import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Question } from '../types'
import { summarize } from './summary'
import { fit, textWidth } from './text'
import { BAR, BG, CYAN, DIM, INK, PINK } from './theme'

const questions = atom({ plugin: 'question-menu', key: 'questions' } as const, [], {
  shape: 'questions-2',
})

// 收起：侧栏关掉、输入框右上方只留一行，新问题也不再自动打开侧栏
const isCollapsed = atom({ plugin: 'question-menu', key: 'isCollapsed' } as const, false)

const MENU_WIDTH = 38
const PANE = 'question-list'

// 一个问题压成一行：去换行、合并空白
const oneLine = (text: string) => text.replace(/\s+/g, ' ').trim()

// 用户真实输入的问题：去掉系统注入的 <system-reminder> / <command-name> 等标签行
const isQuestion = (text: string) => text !== '' && !text.startsWith('<')

const merge = (list: Question[], more: Question[]) => {
  const seen = new Set(list.map(q => q.id))
  return [...list, ...more.filter(q => !seen.has(q.id))]
}

// 用对话记录校正菜单：补上漏记的问题（插在它在对话里的前一个问题后面），更新回答 id，标题留着；
// compact 后对话里已没有的旧问题保留
const reconcile = (list: Question[], past: Question[]) => {
  const byId = new Map(past.map(q => [q.id, q]))
  const out = list.map(q => ({ ...q, ...byId.get(q.id) }))
  let at = -1
  for (const q of past) {
    const i = out.findIndex(o => o.id === q.id)
    if (i >= 0) at = i
    else out.splice(++at, 0, q)
  }
  return out
}

const blockText = (content: readonly { type: string; text?: string }[]) =>
  oneLine(content.map(b => (b.type === 'text' ? (b.text ?? '') : '')).join(' '))

// 只在终端里工作：桌面版、-p 等都不记录、不概括、不显示
const inTerminal = async ($: EngineInterface) => (await $.session.surfaces()).includes('terminal')

// 后台补标题，不挡消息。同一时间只跑一个；这次没起成的，等下一次提问或下一轮结束再试
let isTitling = false
let hasWarned = false
async function addTitles($: EngineInterface) {
  if (isTitling) return
  isTitling = true
  const skip = new Set<string>()
  try {
    for (;;) {
      const { tried, titles } = await summarize($, await read($, questions), skip)
      if (tried.length === 0) return
      tried.forEach(id => skip.add(id))
      if (titles.size > 0) {
        await update($, questions, list => list.map(q => (titles.has(q.id) ? { ...q, title: titles.get(q.id)! } : q)))
      }
    }
  } catch (err) {
    if (!hasWarned) $.ui.toast(`问题概括失败：${err instanceof Error ? err.message : String(err)}`)
    hasWarned = true
  } finally {
    isTitling = false
  }
}

// 侧栏：引擎只认侧栏里 Button 的点击是主人自己的操作，才允许一点就滚动对话
const openPane = async ($: EngineInterface) => {
  await $.ui.open({ id: PANE, title: '我的问题', columns: MENU_WIDTH, backgroundColor: BG }).catch(() => undefined)
  $.ui.invalidate('ui.render')
}
const isOpen = async ($: EngineInterface) => (await $.ui.panes()).some(p => p.id === PANE && p.isPlaced)

const collapse = async ($: EngineInterface) => {
  await update($, isCollapsed, () => true)
  await $.ui.close({ id: PANE }).catch(() => undefined)
  $.ui.invalidate('ui.render')
}
// 终端太窄、侧栏放不下时，展开的是浮层
const expand = async ($: EngineInterface) => {
  await update($, isCollapsed, () => false)
  await openPane($)
}

// 把对话滚到这个问题的回答
const jump = ($: EngineInterface, q: Question) =>
  $.ui
    .scroll({ to: { requestId: q.answerId ?? q.id }, block: 'start' })
    .catch((err: unknown) => ({ deny: err instanceof Error ? err.message : String(err) }))

// 从对话记录读出全部问题和对应回答（启动 / resume / 热重载 / 每轮结束各校正一次：
// 其他插件有时会抢先处理 session.append，导致实时记录漏掉）
async function sync($: EngineInterface) {
  if (!(await inTerminal($))) return
  const found = await $.session.messages({ last: 2000 })
  if (!Array.isArray(found)) return
  const past: Question[] = []
  for (const m of found) {
    if (!m.uuid) continue
    const text = oneLine(m.text)
    if (m.role === 'user' && !m.toolResults?.length && isQuestion(text)) {
      past.push({ id: m.uuid, text })
    } else if (m.role === 'assistant' && text !== '' && past.length > 0) {
      past[past.length - 1]!.answerId = m.uuid
    }
  }
  await update($, questions, list => reconcile(list, past))
  void addTitles($)
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const result = await next(e)
    if (e.surface !== 'terminal') return result
    await $.command.register({ name: 'q', description: '/q 列出全部问题并打开侧栏；/q N 跳到第 N 个问题的回答' })
    await sync($)
    return result
  })

  on('turn.complete', async ($, e, next) => {
    const result = await next(e)
    await sync($)
    return result
  })

  on('session.append', async ($, e, next) => {
    const result = await next(e)
    if (e.agentId || e.message.isMeta || !(await inTerminal($))) return result

    // 新问题
    if (e.door === 'prompt' && e.origin.kind === 'composer') {
      const text = blockText(e.message.content)
      if (isQuestion(text)) {
        await update($, questions, list => merge(list, [{ id: e.uuid, text }]))
        void addTitles($)
        if (!(await read($, isCollapsed)) && !(await isOpen($))) await openPane($)
        await $.ui.scroll({ in: PANE, to: 'end' }).catch(() => undefined) // 停在最新的问题
      }
    }

    // 回答：这一轮最后一段有文字的回复，就是「答案」
    if (e.door === 'response' && e.message.type === 'assistant' && blockText(e.message.content) !== '') {
      await update($, questions, list =>
        list.length === 0
          ? list
          : list.map((q, i) => (i === list.length - 1 ? { ...q, answerId: e.uuid } : q)),
      )
    }
    return result
  }).catch(($, e, next) => next(e)) // 记录失败也不能影响消息本身入库

  // 主人用引擎自带的方式关掉侧栏，也算收起
  on('ui.close', async ($, e, next) => {
    const result = await next(e)
    if (e.id === PANE) {
      if (e.origin.kind === 'person') await update($, isCollapsed, () => true)
      $.ui.invalidate('ui.render')
    }
    return result
  })

  on('ui.render', { component: 'Pane' }, async ($, e, next) => {
    if (e.requestId !== PANE) return next(e)
    const list = await read($, questions)
    const { Box, Text, Button } = $.ui.resolve(e)
    const width = e.props.bodyColumns
    const digits = String(list.length).length
    if (list.length === 0) return <Text color={DIM}>还没有问题</Text>
    return (
      <Box flexDirection="column" width={width} backgroundColor={BG}>
        <Box width={width} backgroundColor={BAR}>
          <Button key="collapse" plain onPress={() => collapse($)}>
            <Text bold color={PINK}>{`▾ 我的问题 ${list.length} · 收起`}</Text>
          </Button>
        </Box>
        <Box flexDirection="column" overflowY="scroll">
          {list.map((q, i) => (
            <Button key={`q-${i + 1}`} plain onPress={async () => {
              const res = await jump($, q)
              if (res.deny) $.ui.toast(`跳不过去：${res.deny}`)
            }}>
              <Text bold color={CYAN}>{`${String(i + 1).padStart(digits, ' ')} `}</Text>
              <Text color={q.title ? INK : DIM}>{q.title ? fit(q.title, width - digits - 1) : '待概括…'}</Text>
            </Button>
          ))}
        </Box>
      </Box>
    )
  })

  // 侧栏没显示时（终端太窄、主人收起了）用右侧浮层：宽度 0 的格子不占输入框任何位置，菜单 absolute 浮在对话区右上角
  on('ui.render', { component: 'BesidePrompt' }, async ($, e, next) => {
    const list = await read($, questions)
    const width = Math.min(MENU_WIDTH, e.props.floatColumns)
    // 浮层可用 floatRows 行，再往下压 1 行（输入框上方那条空行 / 分隔线），去掉标题 1 行 = 能放几条问题
    const room = e.props.floatRows
    if (e.surface !== 'terminal' || list.length === 0 || room < 1 || width < 16 || (await isOpen($))) return next(e)

    const { Box, Client } = $.ui.resolve(e)

    // 收起：只剩一行，挡住的对话最少
    if (await read($, isCollapsed)) {
      const title = `▸ 我的问题 · ${list.length}`
      const w = textWidth(title)
      return (
        <Box width={0}>
          <Box position="absolute" anchor="above" bottom={0} right={0} width={w} backgroundColor={BAR}>
            <Client key="menu" module="./menu-client.tsx" props={{ title, rows: [], room: 0, width: w }} width={w} height={1} />
          </Box>
        </Box>
      )
    }

    // 全部问题交给菜单，菜单自己决定显示哪一段（[▲][▼] 翻页）；默认停在最新
    const digits = String(list.length).length
    const rows = list.map((q, i) => ({
      index: i,
      no: String(i + 1).padStart(digits, ' '),
      title: q.title ? fit(q.title, width - 3 - digits) : '',
    }))
    const shown = Math.min(list.length, room)
    const height = shown + 1

    return (
      <Box width={0}>
        <Box
          position="absolute"
          anchor="above"
          bottom={e.props.floatRows - height}
          right={0}
          width={width}
          height={height}
          backgroundColor={BG}
          paddingX={1}
        >
          <Client key="menu" module="./menu-client.tsx" props={{ title: '', rows, room, width: width - 2 }} width={width - 2} height={height} />
        </Box>
      </Box>
    )
  })

  // 浮层里点标题：收起 / 展开；点某个问题：填好跳转命令。
  // 引擎不认浮层里的点击，不让直接滚动（2.1.358 实测 not person-initiated），
  // 所以把「/q N」填进空输入框，按回车跳
  on('ui.message', { element: 'menu' }, async ($, e, next) => {
    const data = e.data as { index?: unknown; toggle?: unknown } | null
    if (data?.toggle === true) {
      await ((await read($, isCollapsed)) ? expand($) : collapse($))
    } else if (typeof data?.index === 'number') {
      const command = `/q ${data.index + 1}`
      if ((await $.prompt.read()).text.trim() === '') await $.prompt.fill({ text: command })
      else $.ui.toast(`输入框里有内容，手动输入 ${command} 跳转`)
    }
    return next(e)
  })

  // /q 列出全部问题；/q N 跳到第 N 个问题的回答
  on('command.run', { command: 'q' }, async ($, e) => {
    const list = await read($, questions)
    const n = Number(e.args.trim())
    // 不带数字：列出全部问题；还没概括好的先给原文
    if (e.args.trim() === '') {
      if (list.length === 0) return { text: '还没有问题', isTextDisplayOnly: true }
      await expand($)
      const lines = list.map((q, i) => `${i + 1}. ${q.title ?? fit(q.text, 100)}`)
      return { text: `${lines.join('\n')}\n\n/q N 跳到第 N 个问题的回答`, isTextDisplayOnly: true }
    }
    const q = Number.isInteger(n) ? list[n - 1] : undefined
    if (!q) return { text: `用法：/q 1-${list.length}（跳到第 N 个问题的回答）`, isTextDisplayOnly: true }
    const res = await jump($, q)
    if (res.deny) return { text: `跳不过去：${res.deny}`, isTextDisplayOnly: true }
    return { isTextDisplayOnly: true }
  })
}
