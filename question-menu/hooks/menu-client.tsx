import type { ClientSurface } from 'claude-code'

import { BAR, BG, CYAN, DARK, DIM, INK, PINK } from './theme'

type Row = { index: number; no: string; title: string }
type State = { hover: number; back: number }

const UP = '[▲]'
const DOWN = '[▼]'

// 菜单本体：第 0 行是标题（点击收起 / 展开；问题多时右端 [▲][▼] 翻页），下面一行一个问题；悬停高亮。
// rows 是全部问题，room 是最多能显示几行；back = 从最新往上翻了几行（0 = 停在最新）
export default function Menu(props: { title: string; rows: Row[]; room: number; width: number }, surface: ClientSurface<State>) {
  const { Box, Text } = surface.elements
  const n = props.rows.length
  const room = Math.max(1, props.room)
  const maxBack = Math.max(0, n - room)
  const back = Math.min(surface.state?.back ?? 0, maxBack)
  const end = n - back
  const start = Math.max(0, end - room)
  const shown = props.rows.slice(start, end)
  const canScroll = n > room
  const hover = surface.state?.hover ?? -1
  const lines = shown.length + 1
  const cols = surface.columns || props.width // 还没排版时（0）用 register 给的宽度
  const page = Math.max(1, room - 1)
  const title = n === 0 ? props.title : `▾ 我的问题 ${canScroll ? `${start + 1}-${end}/${n}` : n} · 收起`

  surface.onPointer(ev => {
    const inside = ev.type !== 'leave' && ev.y >= 0 && ev.y < lines
    const next = inside ? ev.y : -1
    if (ev.type === 'up' && ev.button === 'left' && inside) {
      if (ev.y === 0 && canScroll && ev.x >= cols - UP.length - DOWN.length) {
        const isDown = ev.x >= cols - DOWN.length
        const moved = isDown ? Math.max(0, back - page) : Math.min(maxBack, back + page)
        surface.setState({ hover: next, back: moved })
        return
      }
      surface.post(ev.y === 0 ? { toggle: true } : { index: shown[ev.y - 1]!.index })
    }
    if (next !== hover) surface.setState({ hover: next, back })
  })

  const isTitleLit = hover === 0
  const arrow = (isEnd: boolean) => (isEnd ? DIM : CYAN)
  return (
    <Box flexDirection="column">
      <Box flexDirection="row" backgroundColor={isTitleLit ? PINK : BAR}>
        <Box flexGrow={1}>
          <Text bold color={isTitleLit ? DARK : PINK} backgroundColor={isTitleLit ? PINK : BAR} wrap="truncate">
            {title}
          </Text>
        </Box>
        {canScroll ? <Text color={arrow(start === 0)} backgroundColor={BAR}>{UP}</Text> : null}
        {canScroll ? <Text color={arrow(back === 0)} backgroundColor={BAR}>{DOWN}</Text> : null}
      </Box>
      {shown.map((row, i) => {
        const isLit = i + 1 === hover
        const bg = isLit ? PINK : BG
        return (
          <Box flexDirection="row" height={1} backgroundColor={bg}>
            <Text bold color={isLit ? DARK : CYAN} backgroundColor={bg}>{`${row.no} `}</Text>
            <Text bold={isLit} color={isLit ? DARK : row.title ? INK : DIM} backgroundColor={bg} wrap="truncate">
              {row.title || '待概括…'}
            </Text>
          </Box>
        )
      })}
    </Box>
  )
}
