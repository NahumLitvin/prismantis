export const cellNote = 'Origin certificate for the load balancer so the edge reaches the origin over HTTPS'

export const cellMount = (text: string, columns = 40) => ({
  plugin: 'prismantis',
  component: 'AssistantMessage' as const,
  surface: 'terminal' as const,
  requestId: 'reply-1',
  props: { text, isFirstOfReply: true },
  viewport: { columns, rows: 40 },
})

type Buttons = { findAll: (q: { type: 'Button' }) => Promise<{ key: string | undefined; text: string }[]> }

export const cellButtons = async (ui: Buttons, cell?: string) =>
  (await ui.findAll({ type: 'Button' }))
    .filter(b => /\.cell$/.test(b.key ?? '') && b.text.trim() !== '' && (cell === undefined || cell.includes(b.text.trim())))
    .map(b => ({ key: b.key!, text: b.text.trim() }))
