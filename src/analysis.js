import { planOf, pretty } from './recipe.js'
import { recordedShot, summary } from './session.js'
import { shotDose } from './inventory.js'

export function analyze(record, live = null) {
  const plan = planOf(record.workflow)
  const shot = live || recordedShot(record)
  const stats = summary(shot.points,shot.finalMass)
  const points = shot.points.map((point,i)=>({...point,weight:stats.net[i]}))
  const dose = shotDose(record)
  const ratio = dose && stats.netWeight > 0 ? stats.netWeight / dose : null
  const delta = plan.weight > 0 && stats.netWeight != null ? stats.netWeight - plan.weight : null
  return {record,plan,stats,points,dose,ratio,delta,title:plan.profile.title}
}

export function seriesAt(shot, time, align) {
  const target = time + (align ? shot.stats.first : 0)
  const {points} = shot
  if (!points.length || target < 0 || target > shot.stats.duration) return null
  let left = 0
  let right = points.length - 1
  while (left < right) {
    const mid = Math.floor((left+right)/2)
    if (points[mid].time < target) left = mid+1
    else right = mid
  }
  const next = points[left]
  const prev = points[left-1]
  if (!prev || next.time === target) return next
  if (next.gap) return null
  return next.time-target < target-prev.time ? next : prev
}

export async function metadata(host, active, filters = {}, since = 0) {
  const rows = new Map()
  let offset = 0
  while (active()) {
    const query = new URLSearchParams({...filters,offset,limit:100})
    const page = await host.request('shots?'+query,'GET',undefined,12000)
    if (!active() || !page.items.length) break
    for (const record of page.items) {
      if (since && Date.parse(record.timestamp) < since) return [...rows.values()]
      const {measurements,...meta} = record
      rows.set(record.id,meta)
    }
    offset += page.items.length
    if (offset >= page.total) break
  }
  return [...rows.values()]
}

export async function detailsFor(host, rows, active, accept) {
  let index = 0
  async function worker() {
    while (active() && index < rows.length) {
      const i = index++
      let result
      try {
        const row = rows[i]
        result = analyze(row.measurements?.length ? row : await host.request('shots/'+encodeURIComponent(row.id)))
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
