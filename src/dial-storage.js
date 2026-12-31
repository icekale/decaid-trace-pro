import { t } from './i18n.js'
import { validRpm } from './espresso.js'

export const memoryKey='trace-pro:dial:v1'
export const detailsKey='trace-pro:dial:details:v1'
export const readSetting=value=>/^[0-9]{1,6}(?:[.,][0-9]{1,4})?$/.test(value) ? Number(String(value).replace(',','.')) : null
const string=value=>typeof value==='string'
const present=value=>string(value) && value.trim().length>0

export function linkedShot(key) {
  try {
    const pair=JSON.parse(key)
    if (!Array.isArray(pair) || pair.length!==2) return null
    const [id,timestamp]=pair
    if (typeof id!=='string' || !id.trim() || typeof timestamp!=='string' || !Number.isFinite(Date.parse(timestamp))) return null
    return {id,timestamp}
  } catch { return null }
}

function check(condition) {
  if (!condition) throw Error(t('调豆备份格式无效。'))
}
export function unique(list,key) {
  check(Array.isArray(list))
  const ids=new Set(list.map(item=>item?.[key]))
  check(ids.size===list.length && [...ids].every(present))
  return ids
}
function checkFields(item,keys) {
  check(item && typeof item==='object' && !Array.isArray(item))
  check(Object.keys(item).every(key=>keys.includes(key) && string(item[key])))
}
export function checkMemory(data) {
  if (data===null) return
  const people=unique(data?.people,'id')
  const mills=unique(data.mills,'id')
  unique(data.mills,'key')
  check(Object.keys(data).every(key=>['people','mills','selected'].includes(key)))
  check(people.has('self') && people.has('guest') && people.has(data.selected))
  for (const mill of data.mills) {
    checkFields(mill,['id','key','name','burr','zero','step','setting','rpm','direction','kind'])
    check(present(mill.name) && ['hand','fixed','variable'].includes(mill.kind))
    check(['smaller','larger',''].includes(mill.direction) && (!mill.rpm || validRpm(mill.rpm)))
    check(!mill.step || readSetting(mill.step)>0)
  }
  for (const {plans=[],...person} of data.people) {
    checkFields(person,['id','name','bag','goal','goalMode','cadence','millId'])
    check(!person.goalMode || person.goalMode==='paused')
    check(!person.millId || mills.has(person.millId))
    check(!person.cadence || ['daily','testing'].includes(person.cadence))
    unique(plans,'key')
    check(plans.length<=60)
    for (const plan of plans) {
      checkFields(plan,['key','setting','rpm','from'])
      if (plan.from!==undefined) check(linkedShot(plan.from))
      check(string(plan.setting) && string(plan.rpm) && (!plan.rpm || validRpm(plan.rpm)))
      const parts=JSON.parse(plan.key)
      check(Array.isArray(parts) && parts.length===4 && present(parts[0]) && present(parts[1]) && string(parts[3]))
    }
  }
}

export function splitMemory(data) {
  if (!data) return {memory:null}
  const details=[]
  const people=data.people.map(person=>{
    const {goalMode,...base}=person
    const extra={id:person.id}
    if (goalMode==='paused') extra.pausedGoal=base.goal || ''
    if (person.plans) {
      const linked=person.plans.filter(plan=>plan.from)
      if (linked.length) extra.plans=linked
      base.plans=person.plans.map(({from,...plan})=>plan)
    }
    if (extra.plans || extra.pausedGoal!==undefined) details.push(extra)
    return base
  })
  return {memory:{...data,people},details:details.length?details:undefined}
}

export function restoreMemory(data,details,strict=false) {
  checkMemory(data)
  if (details===undefined) return data
  unique(details,'id')
  const people=new Map(data?.people.map(person=>[person.id,person]))
  for (const {plans=[],...extra} of details) {
    checkFields(extra,['id','pausedGoal'])
    const person=people.get(extra.id)
    if (strict) check(person && (extra.pausedGoal!==undefined || plans.length))
    if (extra.pausedGoal!==undefined) {
      const match=person && person.goalMode===undefined && (person.goal || '')===extra.pausedGoal
      if (strict) check(match)
      if (match) person.goalMode='paused'
    }
    unique(plans,'key')
    check(plans.length<=60)
    for (const entry of plans) {
      checkFields(entry,['key','setting','rpm','from'])
      check(linkedShot(entry.from) && string(entry.setting) && string(entry.rpm))
      const plan=person?.plans?.find(plan=>plan.key===entry.key)
      const match=plan && plan.from===undefined && plan.setting===entry.setting && plan.rpm===entry.rpm
      if (strict) check(match)
      if (match) plan.from=entry.from
    }
  }
  return data
}

export function storedMemory(raw,extra) {
  if (raw===null && extra===null) return null
  let data
  try {
    data=JSON.parse(raw)
    check(data)
    return restoreMemory(data,extra===null ? undefined : JSON.parse(extra))
  } catch {
    const damaged=extra===null ? raw : JSON.stringify({memory:raw,details:extra})
    const error=Error(t('本机调豆数据无法读取。请先复制原始数据，再选择备份恢复。'))
    error.damaged=damaged
    if (extra!==null && raw!==null) {
      try { error.readable=restoreMemory(JSON.parse(raw)) } catch {}
    }
    throw error
  }
}

export function hasInlineDetails(data) {
  return data.people.some(person=>person.goalMode!==undefined || person.plans?.some(plan=>plan.from!==undefined))
}

export function memoryChanges(data,previous) {
  const {memory,details}=splitMemory(data)
  const changes=new Map()
  const base=memory && JSON.stringify(memory)
  const extra=details ? JSON.stringify(details) : null
  if (previous.get(detailsKey)!==extra) changes.set(detailsKey,extra)
  if (previous.get(memoryKey)!==base) changes.set(memoryKey,base)
  return changes
}

export function writeDialChanges(store,previous,changes) {
  for (const [key,before] of previous) {
    let current
    try { current=store.getItem(key) ?? null } catch { return false }
    if (current!==before) throw Error(t('记录已更新，请重新打开。'))
  }
  function write(key,value) {
    if (value===null) store.removeItem(key)
    else store.setItem(key,value)
  }
  const written=[]
  try {
    for (const [key,value] of changes) {
      write(key,value)
      written.push(key)
    }
  } catch {
    for (const key of written.reverse()) write(key,previous.get(key))
    return false
  }
  if (changes.has(memoryKey) && typeof window!=='undefined') {
    window.dispatchEvent(new window.Event('trace-pro-dial-changed'))
  }
  return true
}
