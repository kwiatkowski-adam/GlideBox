import { Layout, type LayoutOrder } from './layout-job'

let layout: Layout | undefined

self.onmessage = ({ data }: MessageEvent<LayoutOrder>) => {
  if ('start' in data) {
    layout?.stop()
    layout = new Layout(data.start, (positions) =>
      self.postMessage(positions, { transfer: [positions.buffer] })
    )
  } else if ('forces' in data) {
    layout?.setForces(data.forces)
  } else if ('sizes' in data) {
    layout?.setSizes(data.sizes)
  } else {
    layout?.drag(data.drag, data.at)
  }
}
