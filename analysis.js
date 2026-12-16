import { planOf, pretty } from './recipe.js'
import { recordedShot, summary } from './session.js'
import { shotDose } from './inventory.js'

function previewTrace(points,duration,channel) {
  if (!(duration>0)) return null
  const trace = []
  const stride = Math.ceil(points.length/80)
  let gap = false
  for (const [index,point] of points.entries()) {
    if (point.gap || point[channel]==null) gap = true
    if (point[channel]==null || (index%stride!==0 && index!==points.length-1)) continue
    trace.push(point.time/duration,point[channel],gap ? 1 : 0)
    gap = false
  }
  return trace.length>=6 ? new Float32Array(trace) : null
}

export function analyze(record, live = null, compact = false) {
  const plan = planOf(record.workflow)
  const shot = live || recordedShot(record)
  const stats = summary(shot.points,shot.finalMass)
  const dose = shotDose(record)
  const ratio = dose && stats.netWeight > 0 ? stats.netWeight / dose : null
  const delta = plan.weight > 0 && stats.netWeight != null ? stats.netWeight - plan.weight : null
  if (compact) {
    const {net,...values} = stats
    const {measurements,...metadata} = record
    const traces = {}
    for (const key of ['pressure','inlet','outlet']) {
      const trace = previewTrace(shot.points,stats.duration,key)
      if (trace) traces[key] = trace
    }
    return {record:metadata,plan,stats:values,dose,ratio,delta,title:plan.profile.title,traces}
  }
  const points = shot.points.map((point,i)=>({...point,weight:stats.net[i]}))
  return {record,plan,stats,points,dose,ratio,delta,title:plan.profile.title}
}

export function sampleIndex(shot, target) {
  const {points} = shot
  if (!points.length || target < 0 || target > shot.stats.duration) return -1
  let left = 0
  let right = points.length - 1
  while (left < right) {
    const mid = Math.floor((left+right)/2)
    if (points[mid].time < target) left = mid+1
    else right = mid
  }
  const next = points[left]
  const prev = points[left-1]
  if (!prev || next.time === target) return left
  if (next.gap) return -1
  return next.time-target < target-prev.time ? left : left-1
}

export function seriesAt(shot, time, align) {
  const target = time + (align ? shot.stats.first : 0)
  return shot.points[sampleIndex(shot,target)] ?? null
}

export async function* historyPages(host,active,filters={}) {
  let offset = 0
  while (active()) {
    const query = new URLSearchParams({...filters,offset,limit:100})
    const page = await host.request('shots?'+query,'GET',undefined,12000)
    if (!active()) return
    yield page
    offset += page.items.length
    if (!page.items.length || offset>=page.total) break
  }
}

export async function metadata(host, active, filters = {}, since = 0) {
  const rows = new Map()
  for await (const page of historyPages(host,active,filters)) {
    for (const record of page.items) {
      if (since && Date.parse(record.timestamp) < since) return [...rows.values()]
      const {measurements,...meta} = record
      rows.set(record.id,meta)
    }
  }
  return [...rows.values()]
}

const summaries = new WeakMap()
const usage = new WeakMap()

export function invalidateUsage(host) {
  usage.delete(host)
}

export async function profileUsage(host,active) {
  const previous = usage.get(host)
  const recent = new Map()
  let offset = 0
  while (active()) {
    const page = await host.request('shots?limit=100&offset='+offset,'GET',undefined,12000)
    if (!active()) return null
    for (const row of page.items) {
      const {profileHash,profile} = row.workflow || {}
      recent.set(row.id,{workflow:{profileHash,profile:{title:profile?.title}},annotations:{enjoyment:row.annotations?.enjoyment}})
    }
    offset += page.items.length
    if (offset>=page.total || !page.items.length) break
    if (!previous || Date.now()-previous.time>300000) continue
    const last = page.items[page.items.length-1].id
    if (!previous.rows.has(last)) continue
    const combined = new Map([...previous.rows,...recent])
    if (combined.size!==page.total) continue
    for (const [id,row] of previous.rows) if (!recent.has(id)) recent.set(id,row)
    usage.set(host,{rows:recent,time:previous.time})
    return catalogStats(recent.values())
  }
  if (!active()) return null
  usage.set(host,{rows:recent,time:Date.now()})
  return catalogStats(recent.values())
}

async function cachedSummary(host,row) {
  if (!summaries.has(host)) summaries.set(host,new Map())
  const cache = summaries.get(host)
  const hit = cache.get(row.id)
  if (row.updatedAt && hit?.record.updatedAt===row.updatedAt) return hit
  const record = row.measurements?.length ? row : await host.request('shots/'+encodeURIComponent(row.id))
  if (record?.id!==row.id) return null
  const value = analyze(record,null,true)
  if (record.updatedAt) {
    cache.set(record.id,value)
    if (cache.size>500) cache.delete(cache.keys().next().value)
  }
  return value
}

export async function detailsFor(host, rows, active, accept) {
  let index = 0
  async function worker() {
    while (active() && index < rows.length) {
      const i = index++
      let result
      try {
        const row = rows[i]
        result = await cachedSummary(host,row)
      } catch {
        result = null
      }
      if (active()) accept(result,i)
    }
  }
  await Promise.all([worker(),worker(),worker()])
}

export function catalogStats(rows) {
  const profiles = new Map()
  for (const row of rows) {
    const key = row.workflow?.profileHash || row.workflow?.profile?.title
    if (!key) continue
    if (!profiles.has(key)) profiles.set(key,{count:0,rating:row.annotations?.enjoyment,title:row.workflow.profile?.title})
    profiles.get(key).count++
  }
  return profiles
}

export function statsFor(rows) {
  const rated = rows.filter(row=>Number.isFinite(row.annotations?.enjoyment))
  const doses = rows.map(shotDose).filter(Number.isFinite)
  const rating = rated.length ? rated.reduce((sum,row)=>sum+row.annotations.enjoyment,0)/rated.length : null
  const highest = rated.sort((a,b)=>b.annotations.enjoyment-a.annotations.enjoyment)[0]
  const common = [...catalogStats(rows).values()].sort((a,b)=>b.count-a.count)[0]
  const grams = doses.length ? doses.reduce((sum,dose)=>sum+dose,0) : null
  return {rating,highest,common,grams}
}

export function deviation(values) {
  const valid = values.filter(Number.isFinite)
  if (valid.length < 2) return '—'
  const mean = valid.reduce((sum,v)=>sum+v,0)/valid.length
  return pretty(Math.sqrt(valid.reduce((sum,v)=>sum+(v-mean)**2,0)/valid.length))
}

export function exportCsv(shots) {
  const rows = [['id','timestamp','profile','coffee','grinder','setting','dose_g','yield_g','ratio','duration_s','first_s','peak_bar','cup_g_s','rating','notes']]
  for (const {record,plan,dose,ratio,stats} of shots) {
    const ctx = plan.context
    rows.push([record.id,record.timestamp,plan.profile.title,ctx.coffeeName,ctx.grinderModel,ctx.grinderSetting,dose,stats.netWeight,ratio,
      stats.duration,stats.first,stats.peak,stats.average,record.annotations?.enjoyment,record.annotations?.espressoNotes ?? record.shotNotes])
  }
  function escape(value) {
    const text = String(value ?? '').replace(/"/g,'""')
    const prefix = typeof value === 'string' && /^(\t|\r|\n|\s*[=+@-])/.test(text) ? "'" : ''
    return '"'+prefix+text+'"'
  }
  return '\ufeff'+rows.map(row=>row.map(escape).join(',')).join('\r\n')
}
