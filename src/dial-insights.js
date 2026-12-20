import { comparableSpeed, confirmedFeedback } from './espresso.js'
import { alignedWindows, eligible, nextSetting, readSetting, recommendation, sameSetup, shotKey } from './memory.js'
import { pretty } from './recipe.js'
import { t } from './i18n.js'

export function flavorLabels() {
  return {sweet:t('香甜'),flat:t('甜感不足'),bright:t('明亮'),mellow:t('柔和'),sour:t('尖酸'),
    bitter:t('偏苦'),burnt:t('焦苦'),rich:t('醇厚'),thin:t('偏薄'),smooth:t('顺滑'),dry:t('干涩'),clean:t('干净'),long:t('余韵长')}
}

function comparable(current,earlier) {
  if (!earlier || current.record.id===earlier.record.id || !(Date.parse(earlier.record.timestamp)<Date.parse(current.record.timestamp))) return false
  if (!sameSetup(current.record,current.note,earlier.record,earlier.note)) return false
  const {note:a,facts:first}=current,{note:b,facts:second}=earlier
  if (!eligible(first,a) || !eligible(second,b) || !a.millKey || !comparableSpeed(a,b) || a.direction!==b.direction ||
      !['smaller','larger'].includes(a.direction) || readSetting(a.grind)==null || readSetting(b.grind)==null) return false
  return a.roast===b.roast && first.dose>0 && first.dose===second.dose && first.doseSource===second.doseSource &&
    first.stop==='targetWeight' && second.stop===first.stop && first.family===second.family
}

export function comparisonOf(row,series) {
  if (!row.note.comparedTo || !['better','worse','same'].includes(row.note.result)) return null
  return series.find(entry=>shotKey(entry.record)===row.note.comparedTo &&
    Date.parse(entry.record.timestamp)<Date.parse(row.record.timestamp) && entry.record.id!==row.record.id &&
    sameSetup(row.record,row.note,entry.record,entry.note) && eligible(entry.facts,entry.note)) || null
}

export function adjustment(current,source) {
  if (!source || !comparisonOf(current,[source]) || !comparable(current,source)) return null
  const delta=readSetting(current.note.grind)-readSetting(source.note.grind)
  if (!delta) return null
  const move=(delta<0)===(current.note.direction==='smaller')?'finer':'coarser'
  return {move,result:current.note.result,from:source.note.grind,to:current.note.grind,
    duration:current.facts.duration-source.facts.duration}
}

function steadyPressure(facts) {
  const window=facts.windows[0]
  return window?.pump==='pressure' && !window.nearLimit && window.target>0 && window.pressure!=null &&
    Math.abs(window.pressure-window.target)<=.35 && window.inlet>0 && window.outlet>0 && window.temperature>0
}

function consistentPressure(rows) {
  if (!rows.every(({facts})=>steadyPressure(facts) && alignedWindows(facts,rows[0].facts))) return false
  const windows=rows.map(row=>row.facts.windows[0])
  if (!windows.every(w=>w.target===windows[0].target && w.sensor===windows[0].sensor)) return false
  const temperatures=windows.map(w=>w.temperature)
  return Math.max(...temperatures)-Math.min(...temperatures)<=1
}

export function drift(series) {
  if (series.length<3) return null
  const [current,prior,old]=series
  if (!comparable(current,prior) || !comparable(prior,old) || !comparableSpeed(current.note,old.note)) return null
  const recent=series.slice(0,3)
  if (!recent.every(({note})=>readSetting(note.grind)===readSetting(current.note.grind)) || !consistentPressure(recent)) return null
  const rising=values=>values[0]>values[1] && values[1]>values[2]
  const faster=current.facts.duration<old.facts.duration
  const ordered=faster?recent:recent.reverse()
  if (!rising(ordered.map(row=>-row.facts.duration)) || !rising(ordered.map(row=>-row.facts.output))) return null
  for (const key of ['outlet','inlet']) {
    const flows=ordered.map(row=>row.facts.windows[0][key])
    if (!rising(flows) || Math.round((flows[0]-flows[2])*1000)<100) return null
  }
  if (Math.abs(current.facts.duration-old.facts.duration)<1) return null
  return faster?'fast':'slow'
}

export function dialAdvice(history,mill) {
  const {current,reference,series,baseline}=history
  const {note}=current
  const base=recommendation(current,reference)
  if (['check','guest','repeat'].includes(base.action)) return base
  const observe={action:'observe'}
  if (!mill || mill.key!==note.millKey || mill.direction!==note.direction) return observe
  const source=baseline || comparisonOf(current,series)
  const trial=adjustment(current,source)
  if (trial?.result==='better') return {action:'keep'}
  if (history.error) return observe
  if (trial?.result==='worse' && source.note.taste==='repeat' && consistentPressure([current,source])) {
    return {action:'restore',setting:source.note.grind}
  }
  if (note.result) return observe
  if (base.setting) return comparable(current,reference) && consistentPressure([current,reference]) ? base : observe
  if (note.taste!=='adjust' || !note.speed || note.speed!==drift(series)) return base
  const move=note.speed==='fast'?'finer':'coarser'
  const setting=nextSetting({...mill,setting:note.grind},move)
  if (!setting) return base
  return {action:move,setting,step:true}
}

export function dialSummary(series) {
  const first=series[0]
  if (!first) return []
  const group=series.filter(row=>eligible(row.facts,row.note) && sameSetup(first.record,first.note,row.record,row.note)).slice(0,12).reverse()
  return group.map((row,i)=>{
    const {duration,first,output,weight,dose,doseSource,stop,family,windows,phaseStart,transition,decline}=row.facts
    const item={index:i+1,duration,first,output,weight,dose,doseSource,stop,family,phaseStart,transition,decline,
      windows,feedback:confirmedFeedback(row.note)}
    const source=comparisonOf(row,group)
    if (source) {
      item.comparedTo=group.indexOf(source)+1
      item.result=row.note.result
    }
    return item
  })
}

export function phaseReading(facts) {
  const [start,end]=facts.windows
  if (!start || !facts.usable || facts.scaleIssue || facts.conflict) return ''
  if (start.pump==='flow') {
    if (start.target==null || start.inlet==null || start.pressure==null) return ''
    return [t('目标流量')+' '+pretty(start.target)+' mL/s',t('进水')+' '+pretty(start.inlet)+' mL/s',
      t('压力')+' '+pretty(start.pressure)+' bar',start.nearLimit && t('接近上限')].filter(Boolean).join(' · ')
  }
  if (facts.decline && start.from>=facts.decline.start) return ''
  if (start.nearLimit) return t('接近上限')
  if (start.target!=null && start.pressure!=null && Math.abs(start.pressure-start.target)>.35) return t('主段压力偏离目标，先核对限流。')
  if (start.inlet==null || start.outlet==null || start.pressure==null) return ''
  if (!end || start.phase!==end.phase) {
    return [t('保压')+' '+pretty(start.pressure)+' bar',t('进水')+' '+pretty(start.inlet)+' mL/s',
      t('杯流')+' '+pretty(start.outlet)+' g/s'].join(' · ')
  }
  if (end.inlet==null || end.outlet==null || end.nearLimit) return ''
  if (end.target!=null && end.pressure!=null && Math.abs(end.pressure-end.target)>.35) return t('主段压力偏离目标，先核对限流。')
  const label=facts.decline?t('降压前的杯流'):t('保压段杯流')
  return [label+' '+pretty(start.outlet)+' → '+pretty(end.outlet)+' g/s',
    t('进水')+' '+pretty(start.inlet)+' → '+pretty(end.inlet)+' mL/s'].join(' · ')
}
