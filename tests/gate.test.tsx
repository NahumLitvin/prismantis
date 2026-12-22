import { expect, mock, test } from 'claude-code/testing'

const reply = (text: string, requestId: string, isFullscreen: boolean) =>
  ({ plugin: 'prismantis', surface: 'terminal', component: 'AssistantMessage', requestId, props: { text, isFirstOfReply: true }, viewport: { columns: 100, rows: 40, isFullscreen } }) as const

for (const isFullscreen of [false, true]) {
  test(`${isFullscreen ? 'in fullscreen each reply draws on its own' : 'outside fullscreen a drawn reply waits for the others still drawing, at most a second'}`, async ($, on) => {
    const clock = mock.clock(on)
    mock.env(on, { TERM: 'xterm-kitty', HOME: '/home/me' })
    on('ui.render', ($, e) => {
      const { Text } = $.ui.resolve(e)
      return <Text>engine</Text>
    })
    let answer = () => {}
    const slow = new Promise<void>(resolve => (answer = resolve))
    on('fs.stat', async () => {
      await slow
      return { value: { kind: 'other', size: 0, mtimeMs: 0, isLink: false } }
    })
    const landed: string[] = []
    const first = $.ui.mount(reply('![chart](/tmp/slow.png)\n\nOne', 'a', isFullscreen)).then(ui => (landed.push('slow'), ui))
    const second = $.ui.mount(reply('## Two\n\nText', 'b', isFullscreen)).then(ui => (landed.push('quick'), ui))
    await clock.advance(500)
    expect(landed).toEqual(isFullscreen ? ['quick'] : [])
    await clock.advance(600)
    expect(landed).toEqual(['quick'])
    answer()
    for (const ui of await Promise.all([first, second])) await ui.unmount()
    expect(landed).toEqual(['quick', 'slow'])
  })
}
