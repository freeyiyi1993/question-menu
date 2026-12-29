// id: 问题那条消息的 uuid；answerId: 这一轮最后一段回复文字的 uuid；title: 模型概括出的短标题
export type Question = { id: string; text: string; answerId?: string; title?: string }

declare module 'claude-code' {
  interface PluginState {
    'question-menu': { questions: Shaped<Question[]>; isCollapsed: boolean }
  }
}
