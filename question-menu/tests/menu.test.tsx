import type { On } from 'claude-code'
import { expect, test } from 'claude-code/testing'

const CELL = {
  plugin: 'question-menu',
  component: 'BesidePrompt',
  requestId: 'cell',
  props: { maxColumns: 20, floatRows: 8, floatColumns: 40, isWorking: false, view: {} },
} as const

const PANE = {
  plugin: 'question-menu',
  component: 'Pane',
  requestId: 'question-list',
  props: { title: '我的问题', isFocused: false, bodyColumns: 38, placement: 'dock', scroll: { offset: 0, bodyRows: 30, contentRows: 30 }, view: {} },
} as const

type Row = { no: string; title: string }

// 假的状态存储：读出预置的值，记下写入
const store = (on: On, over: Record<string, unknown> = {}) => {
  const saved: Record<string, unknown> = {
    questions: { shape: 'questions-2', value: SEEDED }, isCollapsed: false, ...over,
  }
  let version = 1
  on('state.get', (_, e) => ({ value: { value: saved[e.key], version } }))
  on('state.set', (_, e) => {
    saved[e.key] = e.value
    return { value: { isSet: true, version: ++version } }
  })
  return saved as { questions: { value: { id: string; text: string; title?: string }[] }; isCollapsed: boolean }
}

// 侧栏开着没有；surface 是会话画在哪
const world = (on: On, { isPlaced = false, surface = 'terminal' } = {}) => {
  const seen = { opens: 0, closes: 0, asks: [] as string[], commands: 0, toasts: [] as unknown[] }
  on('ui.close', () => {
    seen.closes++
    isPlaced = false
    return { value: undefined }
  })
  on('ui.panes', () => ({ value: isPlaced ? [{ id: 'question-list', isPlaced: true }] : [] }) as never)
  on('ui.open', () => {
    seen.opens++
    isPlaced = true
    return { value: { isPlaced: true } }
  })
  on('ui.toast', (_, e) => {
    seen.toasts.push(e)
    return { value: undefined }
  })
  on('session.surfaces', () => ({ value: [surface] }) as never)
  on('command.register', () => {
    seen.commands++
    return { value: { command: 'q' } }
  })
  on('model.complete', (_, e) => {
    seen.asks.push(e.prompt)
    const asked = (JSON.parse(e.prompt) as { 要概括的: { n: number }[] }).要概括的
    return { value: { isAnswered: true, text: JSON.stringify({ titles: asked.map(({ n }) => ({ n, title: `标题${n}` })) }), usage: {} } } as never
  })
  return seen
}

const until = async (ok: () => boolean) => {
  for (let i = 0; i < 100 && !ok(); i++) await new Promise(done => setTimeout(done, 5))
}

const ask = (uuid: string, text: string) =>
  ({ door: 'prompt', origin: { kind: 'composer' }, uuid, message: { type: 'user', content: [{ type: 'text', text }] } }) as never

const SEEDED = Array.from({ length: 10 }, (_, i) => ({
  id: `u${i + 1}`,
  text: `原文 ${i + 1}`,
  title: i === 6 ? '这个标题故意写得很长很长很长很长很长很长很长很长很长' : `问题 ${i + 1}`,
  answerId: `a${i + 1}`,
}))

test('浮层默认显示最近 8 个，长的截断；点 [▲] 翻到最早，点 [▼] 回到最新', async ($, on) => {
  store(on)
  world(on)
  const ui = await $.ui.mount({ ...CELL, surface: 'terminal' })
  const menu = (await ui.find({ key: 'menu' }))?.props as {
    width: number
    height: number
    props: { rows: Row[]; room: number }
  }
  expect(menu.props.rows).toHaveLength(10)
  expect(menu.props.room).toBe(8)
  expect(menu.height).toBe(9)
  expect(menu.props.rows[6]!.title.endsWith('…')).toBe(true)

  const shown = async () => JSON.stringify(await ui.drawn({ in: 'menu' }))
  expect(await shown()).toContain('3-10/10')
  expect(await shown()).not.toContain('"问题 1"')

  const click = async (x: number) => {
    await ui.pointer({ type: 'down', x, y: 0, button: 'left', in: 'menu' })
    await ui.pointer({ type: 'up', x, y: 0, button: 'left', in: 'menu' })
  }
  await click(menu.width - 5)
  expect(await shown()).toContain('1-8/10')
  expect(await shown()).toContain('"问题 1"')
  await click(menu.width - 1)
  expect(await shown()).toContain('3-10/10')
  await ui.unmount()
})

test('/q 不带数字列出全部问题', async ($, on) => {
  store(on)
  world(on)
  on('command.run', () => ({}))
  const out = await $.command.run({
    command: 'q',
    args: '',
    origin: { kind: 'composer' },
    presentation: { isFullscreen: true, columns: 120 },
  })
  const text = JSON.stringify(out)
  expect(text).toContain('1. 问题 1')
  expect(text).not.toContain('原文')
  expect(text).toContain('7. 这个标题')
})

test('/q 越界给用法', async ($, on) => {
  store(on)
  world(on)
  on('command.run', () => ({}))
  const out = await $.command.run({
    command: 'q',
    args: '99',
    origin: { kind: 'composer' },
    presentation: { isFullscreen: true, columns: 120 },
  })
  expect(JSON.stringify(out)).toContain('用法')
})

test('漏记的问题会按对话顺序补回', async ($, on) => {
  let rows: { role: 'user' | 'assistant'; text: string; toolUses: never[]; uuid: string }[] = [
    { role: 'user', text: 'Q1', toolUses: [], uuid: 'u1' },
    { role: 'user', text: 'Q3', toolUses: [], uuid: 'u3' },
  ]
  world(on)
  on('session.messages', () => ({ value: rows }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

  rows = [
    { role: 'user', text: 'Q1', toolUses: [], uuid: 'u1' },
    { role: 'user', text: 'Q2', toolUses: [], uuid: 'u2' },
    { role: 'assistant', text: 'A2', toolUses: [], uuid: 'a2' },
    { role: 'user', text: 'Q3', toolUses: [], uuid: 'u3' },
  ]
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

  const ui = await $.ui.mount({ ...CELL, surface: 'terminal' })
  const menu = (await ui.find({ key: 'menu' }))?.props as { props: { rows: Row[] } }
  expect(menu.props.rows.map(r => r.no)).toEqual(['1', '2', '3'])
  await ui.unmount()
})

test('收起后只剩一行标题', async ($, on) => {
  store(on, { isCollapsed: true })
  world(on)
  const ui = await $.ui.mount({ ...CELL, surface: 'terminal' })
  const menu = (await ui.find({ key: 'menu' }))?.props as { height: number; props: { title: string; rows: unknown[] } }
  expect(menu.height).toBe(1)
  expect(menu.props.rows).toEqual([])
  expect(menu.props.title).toBe('▸ 我的问题 · 10')
  await ui.unmount()
})

test('侧栏开着时不再画浮层', async ($, on) => {
  store(on)
  world(on, { isPlaced: true })
  const ui = await $.ui.mount({ ...CELL, surface: 'terminal' })
  expect(await ui.find({ key: 'menu' })).toBeUndefined()
  await ui.unmount()
})

test('侧栏列出标题，不放原文；点一行就跳', async ($, on) => {
  store(on, { questions: { shape: 'questions-2', value: [...SEEDED, { id: 'u11', text: '原文 11' }] } })
  const seen = world(on, { isPlaced: true })
  // 测试环境里没有对话可滚，跳转一定失败：这里只验证点了会去跳、失败有提示
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await ui.find({ key: 'q-3', text: '问题 3' })).toBeDefined()
  expect(await ui.find({ key: 'q-11', text: '待概括…' })).toBeDefined()
  expect(await ui.find({ text: /原文/ })).toBeUndefined()
  await ui.press({ key: 'q-3' })
  expect(JSON.stringify(seen.toasts)).toContain('跳不过去')
  await ui.unmount()
})

test('点侧栏标题收起成一行；再点那一行，侧栏回来', async ($, on) => {
  const saved = store(on)
  const seen = world(on, { isPlaced: true })
  const pane = await $.ui.mount({ ...PANE, surface: 'terminal' })
  await pane.press({ key: 'collapse' })
  expect(seen.closes).toBe(1)
  expect(saved.isCollapsed).toBe(true)
  await pane.unmount()

  const ui = await $.ui.mount({ ...CELL, surface: 'terminal' })
  expect(((await ui.find({ key: 'menu' }))?.props as { height: number }).height).toBe(1)
  await ui.pointer({ type: 'down', x: 1, y: 0, button: 'left', in: 'menu' })
  await ui.pointer({ type: 'up', x: 1, y: 0, button: 'left', in: 'menu' })
  await until(() => seen.opens === 1)
  expect(saved.isCollapsed).toBe(false)
  expect(seen.opens).toBe(1)
  await ui.unmount()
})

test('新问题：打开侧栏，后台概括一次并存下标题', async ($, on) => {
  const saved = store(on)
  const seen = world(on)
  await $.session.append(ask('u11', '帮我看看这个'))
  await until(() => saved.questions.value.at(-1)?.title !== undefined)
  expect(saved.questions.value.at(-1)).toMatchObject({ id: 'u11', text: '帮我看看这个', title: '标题11' })
  expect(seen.asks).toHaveLength(1)
  expect(seen.opens).toBe(1)
})

test('收起后，新问题不再自动打开侧栏', async ($, on) => {
  store(on, { isCollapsed: true })
  const seen = world(on)
  await $.session.append(ask('u11', '新问题'))
  expect(seen.opens).toBe(0)
})

test('桌面版：不记录、不概括、不打开、不注册 /q', async ($, on) => {
  const saved = store(on)
  const seen = world(on, { surface: 'desktop' })
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.session.append(ask('u11', '新问题'))
  expect(saved.questions.value).toHaveLength(10)
  expect(seen).toEqual({ opens: 0, closes: 0, asks: [], commands: 0, toasts: [] })
  const ui = await $.ui.mount({ ...CELL, surface: 'desktop' })
  expect(await ui.find({ key: 'menu' })).toBeUndefined()
  await ui.unmount()
})
