import { copy, metric } from './recipe.js'

export function scaleReading(frame, at) {
  const scaleTime = Date.parse(frame?.timestamp)
  const age = at - scaleTime
  if (!frame || !Number.isFinite(age) || age > 1500 || age < -750) return { weight: null, outlet: null }
  return { weight: metric(frame.weight), outlet: metric(frame.weightFlow), scaleTime }
}

export function readSample(frame, plan, scale) {
  const phase = Number.isInteger(frame.profileFrame) ? frame.profileFrame : -1
  const step = plan?.profile.steps[phase]
  const flow = step?.pump === 'flow'
  const pressure = metric(frame.pressure)
  const inlet = metric(frame.flow)
  const requested = metric(flow ? frame.targetFlow : frame.targetPressure)
  const target = step && requested != null && requested >= 0 ? requested : null
  const measured = flow ? inlet : pressure
  const difference = measured == null || target == null ? null : Math.round((measured - target) * 100) / 100
  const timestamp = Date.parse(frame.timestamp)
  return { timestamp, phase, pouring: frame.state?.substate === 'pouring', flow, target, pressure, inlet, temperature: metric(frame.mixTemperature),
    targetTemp: metric(frame.targetMixTemperature), difference, ...scaleReading(scale, timestamp) }
}

export function statsAt(points, until) {
  const stats = []
  for (let index = 0; index <= until; index++) {
    const point = points[index]
    if (point.phase < 0) continue
    const result = stats[point.phase] ??= { sum: 0, count: 0, average: null, start: point.time, finish: point.time }
    result.finish = point.time
    if (point.difference == null) continue
    result.count++
    result.sum += Math.abs(point.difference)
    result.average = Math.round(result.sum / result.count * 1000) / 1000
  }
  return stats
}

export class Recorder {
  constructor() {
    this.reset()
  }

  reset(plan = null, shotId = null) {
    this.plan = plan ? copy(plan) : null
    this.points = []
    this.active = false
    this.shotId = shotId
    this.gap = false
    this.partial = false
    this.reason = ''
    this.scaleLost = false
    this.endedAt = null
    this.finalMass = null
    this.verified = false
    this.upcoming = null
  }

  shotEvent(frame) {
    if (frame.shotId && frame.shotId !== this.shotId && ['pouring', 'preheating'].includes(frame.state)) {
      if (this.active && this.shotId && this.gap) this.reset()
      if (!this.active) { this.upcoming = frame.shotId; return }
      this.shotId = frame.shotId
    }
    if (this.shotId && frame.shotId && frame.shotId !== this.shotId) return
    if (frame.scaleLost) this.scaleLost = true
    const decision = frame.decision
    if (['stop', 'abort', 'terminal'].includes(decision?.kind)) this.reason = decision.reason
  }

  receive(frame, plan, scale) {
    const { state, substate } = frame.state
    const isShot = state === 'espresso' || state === 'skipStep' && this.active
    const timestamp = Date.parse(frame.timestamp)
    if (!Number.isFinite(timestamp)) return
    if (!isShot) {
      if (this.active) this.endedAt ??= timestamp
      this.active = false
      this.gap = false
      return
    }
    const prep = substate === 'preparingForShot'
    if (!this.active || this.gap && prep && this.points.length) {
      this.reset(plan, this.upcoming)
      this.active = true
      this.partial = !prep && frame.profileFrame > 0
    }
    if (!this.plan && plan) this.plan = copy(plan)
    if (this.points.length && (substate === 'pouringDone' || substate === 'idle')) this.endedAt ??= timestamp
    if (!['preinfusion', 'pouring'].includes(substate) || this.endedAt != null) return
    const previous = this.points[this.points.length - 1]
    if (previous && timestamp <= previous.timestamp) return
    const time = (timestamp - (this.points[0]?.timestamp ?? timestamp)) / 1000
    const gap = this.gap || Boolean(previous && timestamp - previous.timestamp > 850)
    this.gap = false
    const sample = readSample(frame, this.plan, scale)
    this.points.push({ ...sample, time, gap })
    if (this.points.length > 30000) this.points = this.points.filter((point, index) => index % 2 === 0)
  }

  saved(record) {
    if (this.active || !this.shotId || this.shotId !== record?.id || !this.points.length) return
    const yieldWeight = metric(record.annotations?.actualYield)
    if (yieldWeight != null && yieldWeight > 0) {
      this.finalMass = yieldWeight
      this.verified = true
    }
    if (record.stopReason) this.reason = record.stopReason
  }
}

function detectDrop(points) {
  let base = null
  const cupTolerance = 2
  const maxFlowPerSecond = 20
  let liftedCup = null
  let lastZeroTime = null
  const initial = []
  let start = null
  let count = 0
  let lastScaleTime = -Infinity
  for (const point of points) {
    if (point.gap || point.weight == null) {
      base = null
      liftedCup = null
      initial.length = 0
      lastScaleTime = -Infinity
      count = 0
      continue
    }
    if (point.scaleTime != null) {
      if (point.scaleTime <= lastScaleTime) continue
      lastScaleTime = point.scaleTime
    }
    if (base != null && Math.abs(base) >= .5 && Math.abs(point.weight) < .5) {
      liftedCup = base > 2 * cupTolerance ? base : null
      lastZeroTime = point.time
      base = point.weight
      count = 0
      continue
    }
    if (base == null) {
      if (Math.abs(point.weight) < .5) base = point.weight
      else if (point.time <= 1 && !(point.phase > 0) && initial.length < 4) {
        initial.push(point.weight)
        if (initial.length === 4 && Math.max(...initial) - Math.min(...initial) <= .1) {
          base = initial.reduce((sum, weight) => sum + weight, 0) / initial.length
        }
      }
      continue
    }
    if (liftedCup != null) {
      if (Math.abs(point.weight) < .5) lastZeroTime = point.time
      const abruptGain = point.weight > maxFlowPerSecond * (point.time - lastZeroTime) + cupTolerance
      if ((!count || abruptGain) && Math.abs(point.weight - liftedCup) <= cupTolerance) {
        base = liftedCup
        liftedCup = null
        count = 0
        continue
      }
      if (abruptGain) {
        count = 0
        continue
      }
    }
    if (point.weight < base + .3) { count = 0; continue }
    if (!count) start = point
    count++
    if (count >= 3 && point.weight >= start.weight + .1) return { first:start.time, offset:Math.abs(base) >= .5 ? base : 0 }
  }
  return { first:null, offset:Math.abs(base) >= .5 ? base : 0 }
}

export function firstDrop(points) {
  return detectDrop(points).first
}

export function recordedPoints(record) {
  const recorder = new Recorder()
  const plan = record.workflow?.profile?.steps ? { profile: record.workflow.profile } : null
  for (const item of record.measurements || []) {
    if (item.machine?.state) recorder.receive(item.machine, plan, item.scale)
  }
  return recorder.points
}

export function summary(points, mass = null) {
  const end = points[points.length - 1]
  const { first, offset } = detectDrop(points)
  let peak = null
  let peakTime = null
  let decline = null
  let main = null
  for (const point of points) {
    if (point.pressure != null && (peak == null || point.pressure > peak)) {
      peak = point.pressure
      peakTime = point.time
      decline = null
    }
    if (peak >= 2 && point.pressure != null && point.pressure < peak - .4) decline ??= point.time
    if (point.pouring) main ??= point.time
  }
  const duration = end?.time ?? null
  const weight = mass ?? end?.weight ?? null
  const output = first == null ? null : duration - first
  const netWeight = mass ?? (weight == null ? null : weight - offset)
  const average = output > 0 && netWeight != null && netWeight >= 0 ? netWeight / output : null
  return { first, peak, peakTime, main, decline, duration, weight, netWeight, output, average }
}
