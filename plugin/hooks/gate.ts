export type Gate = { drawing: number; opened?: Promise<void>; open?: () => void }

export const drawTogether = async <T,>(gate: Gate, openLater: (open: () => void) => void, draw: () => Promise<T>): Promise<T> => {
  gate.drawing += 1
  if (!gate.opened) {
    const opened = new Promise<void>(resolve => {
      gate.open = () => {
        if (gate.opened === opened) gate.opened = undefined
        resolve()
      }
    })
    gate.opened = opened
    openLater(gate.open!)
  }
  const { opened } = gate
  try {
    return await draw()
  } finally {
    gate.drawing -= 1
    if (gate.drawing === 0) gate.open?.()
    await opened
  }
}
