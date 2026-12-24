// Apart from the chat route, so skill discovery can read it without loading the chat runtime.
let runsInOrcaHome = false

export const lastAntigravityChatRunsInOrcaHome = (): boolean => runsInOrcaHome

export function noteAntigravityChatRunsInOrcaHome(value: boolean): void {
  runsInOrcaHome = value
}
