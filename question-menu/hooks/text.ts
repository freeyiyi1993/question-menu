// 终端里中日韩字符和 emoji 占 2 格，按显示宽度截断
const cellWidth = (ch: string) =>
  /[ᄀ-ᅟ⺀-꓏가-힣豈-﫿︰-﹏＀-｠￠-￦]|[\u{1f300}-\u{1faff}]|[\u{20000}-\u{3fffd}]/u.test(ch) ? 2 : 1

export const textWidth = (text: string) => [...text].reduce((n, ch) => n + cellWidth(ch), 0)

export const fit = (text: string, cells: number) => {
  if (textWidth(text) <= cells) return text
  let used = 0
  let out = ''
  for (const ch of text) {
    const w = cellWidth(ch)
    if (used + w > cells - 1) break
    used += w
    out += ch
  }
  return out + '…'
}
