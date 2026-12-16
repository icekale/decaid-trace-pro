import { idleState } from './gateway.js'
import { summary } from './session.js'

export class Completion {
  constructor() {
    this.reset()
  }

  reset() {
    this.ready = false
    this.points = null
    this.finished = false
    this.idle = false
  }

  observe(kind, frame, recorder) {
    if (['gap','machineChanged','shotGap'].includes(kind) || (kind === 'scale' && !frame)) {
      this.reset()
      return false
    }
    if (kind === 'machine') {
      const state = frame.state.state
      if (idleState(state)) {
        this.ready = true
        this.idle = true
      } else if (state === 'espresso' || state === 'skipStep') {
        if (this.ready) {
          this.reset()
          if (recorder.plan?.profile.beverage_type === 'espresso' && !recorder.partial) this.points = recorder.points
        }
      } else this.reset()
    } else if (kind === 'shot') {
      if (!this.points || !frame.shotId || frame.shotId !== recorder.shotId) return false
      if (['abort','terminal'].includes(frame.decision?.kind) || frame.machineState === 'error' || frame.scaleLost) {
        this.reset()
        return false
      }
      if (frame.state === 'finished' && (!frame.event || frame.event === 'state')) this.finished = true
    } else return false
    if (!this.points || !this.finished || !this.idle) return false
    const valid = this.points === recorder.points && !recorder.scaleLost && !recorder.gap &&
      !this.points.some(point => point.gap) && !['error','disconnected','tareUnconfirmed','noScale'].includes(recorder.reason)
    this.points = null
    if (!valid) return false
    const stats = summary(recorder.points)
    return stats.first != null && stats.netWeight >= .5
  }
}

export class Bell {
  prepare(enabled) {
    if (!enabled || this.context?.state === 'running') return
    if (!this.preparing) this.preparing = this.unlock().finally(() => { this.preparing = null })
    return this.preparing
  }

  async unlock() {
    let timeout
    try {
      if (!this.context || this.context.state === 'closed') {
        const Audio = globalThis.AudioContext || globalThis.webkitAudioContext
        if (!Audio) return false
        this.context = new Audio()
        this.buffer = null
      }
      if (this.context.state !== 'running') {
        const limit = new Promise(resolve => { timeout = setTimeout(resolve,700) })
        await Promise.race([this.context.resume(),limit])
      }
      return this.context.state === 'running'
    } catch { return false }
    finally { clearTimeout(timeout) }
  }

  play() {
    const audio = this.context
    if (audio?.state !== 'running') return false
    try {
      if (!this.buffer) {
        const buffer = audio.createBuffer(1,Math.ceil(audio.sampleRate * .72),audio.sampleRate)
        const data = buffer.getChannelData(0)
        for (let i=0; i<data.length; i++) {
          const seconds = i / audio.sampleRate
          const strike = Math.min(1,seconds * 500) * Math.min(1,(data.length - i) / 300)
          const ring = Math.sin(2 * Math.PI * 1680 * seconds) * Math.exp(-7 * seconds)
          const click = Math.sin(2 * Math.PI * 3970 * seconds) * Math.exp(-22 * seconds)
          data[i] = strike * (.18 * ring + .065 * click)
        }
        this.buffer = buffer
      }
      const source = audio.createBufferSource()
      source.buffer = this.buffer
      source.connect(audio.destination)
      source.onended = () => source.disconnect()
      source.start()
      return true
    } catch { return false }
  }
}
