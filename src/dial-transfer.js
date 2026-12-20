import { t } from './i18n.js'
import { observation } from './espresso.js'
import { validRpm } from './memory.js'

const memoryKey='trace-pro:dial:v1'
const cleanupKey='trace-pro:history-cleanup'
const maxBytes=16*1024*1024
const invalid=()=>Error(t('调豆备份格式无效。'))
const string=value=>typeof value==='string'
const present=value=>string(value) && value.trim().length>0

function check(condition) {
  if (!condition) throw invalid()
}
function unique(list,key) {
  check(Array.isArray(list))
  const ids=new Set(list.map(item=>item?.[key]))
  check(ids.size===list.length && [...ids].every(present))
  return ids
}
function checkFields(item,keys) {
  check(item && typeof item==='object' && !Array.isArray(item))
  check(Object.keys(item).every(key=>keys.includes(key) && string(item[key])))
}
function checkMemory(data) {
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
    check(!mill.step || /^\d{1,6}([.,]\d{1,4})?$/.test(mill.step) && Number(mill.step.replace(',','.'))>0)
  }
  for (const {plans=[],...person} of data.people) {
    checkFields(person,['id','name','bag','goal','cadence','millId'])
    check(!person.millId || mills.has(person.millId))
    check(!person.cadence || ['daily','testing'].includes(person.cadence))
    unique(plans,'key')
    check(plans.length<=60)
    for (const plan of plans) {
      checkFields(plan,['key','setting','rpm'])
      check(string(plan.setting) && string(plan.rpm) && (!plan.rpm || validRpm(plan.rpm)))
      const parts=JSON.parse(plan.key)
      check(Array.isArray(parts) && parts.length===4 && present(parts[0]) && present(parts[1]) && string(parts[3]))
    }
  }
}

export function exportDial(store,source='trace-pro') {
  const memory=JSON.parse(store.getItem(source+':dial:v1') || 'null')
  const prefix=source+':shot-note:'
  const notes=[]
  for (let i=0;i<store.length;i++) {
    const key=store.key(i)
    if (!key?.startsWith(prefix)) continue
    const {timestamp,values}=JSON.parse(store.getItem(key))
    notes.push({id:key.slice(prefix.length),timestamp,values:observation(values)})
  }
  return JSON.stringify({format:'trace-pro-dial',version:1,source,memory,notes})
}

function decode(text) {
  try {
    check(string(text) && text.length<=maxBytes)
    const data=JSON.parse(text)
    check(data?.format==='trace-pro-dial' && data.version===1 && ['trace-pro','trace-pro-ai'].includes(data.source))
    checkMemory(data.memory)
    unique(data.notes,'id')
    for (const {timestamp,values} of data.notes) {
      check(string(timestamp) && Number.isFinite(Date.parse(timestamp)))
      check(values && typeof values==='object' && !Array.isArray(values))
      const note=observation(values)
      check(Object.keys(values).every(key=>note[key]===values[key]))
    }
    return data
  } catch { throw invalid() }
}

function mergeMemory(local,incoming,preview) {
  if (!local || !incoming) return local || incoming
  for (const mill of incoming.mills) {
    const existing=local.mills.find(item=>item.id===mill.id || item.key===mill.key)
    if (!existing) local.mills.push(mill)
    else if (JSON.stringify(existing)!==JSON.stringify(mill)) preview.conflicts++
  }
  for (const person of incoming.people) {
    const existing=local.people.find(item=>item.id===person.id)
    if (!existing) {
      local.people.push(person)
      continue
    }
    for (const [key,value] of Object.entries(person)) {
      if (key==='plans') continue
      if (existing[key]===undefined) existing[key]=value
      else if (existing[key]!==value) preview.conflicts++
    }
    for (const plan of person.plans || []) {
      const plans=existing.plans ??= []
      const match=plans.find(item=>item.key===plan.key)
      if (!match && plans.length<60) plans.push(plan)
      else if (!match || plan.setting!==match.setting || plan.rpm!==match.rpm) preview.conflicts++
    }
  }
  checkMemory(local)
  return local
}

export function previewDial(store,text) {
  const {memory,notes}=decode(text)
  const preview={mills:memory?.mills.length || 0,people:memory?.people.length || 0,notes:notes.length,conflicts:0}
  const changes=new Map()
  const previous=new Map()
  function read(key) {
    const value=store.getItem(key)
    previous.set(key,value)
    return value
  }
  const raw=read(memoryKey)
  const local=raw===null ? null : JSON.parse(raw)
  checkMemory(local)
  const merged=mergeMemory(local,memory,preview)
  if (merged && JSON.stringify(merged)!==raw) changes.set(memoryKey,JSON.stringify(merged))
  for (const {id,timestamp,values} of notes) {
    const key='trace-pro:shot-note:'+id
    const current=read(key)
    const row=JSON.stringify({timestamp,values})
    if (current===null) changes.set(key,row)
    else if (current!==row) preview.conflicts++
  }
  preview.changes=changes.size
  if (changes.size && read(cleanupKey)!==null) changes.set(cleanupKey,null)
  preview.apply=()=>{
    for (const [key,before] of previous) {
      if (store.getItem(key)!==before) throw Error(t('记录已更新，请重新打开。'))
    }
    const written=[]
    try {
      for (const [key,value] of changes) {
        if (value===null) store.removeItem(key)
        else store.setItem(key,value)
        written.push(key)
      }
    } catch {
      for (const key of written.reverse()) {
        const before=previous.get(key)
        if (before===null) store.removeItem(key)
        else store.setItem(key,before)
      }
      throw Error(t('本机存储空间不足，恢复失败。'))
    }
  }
  return preview
}

export function transferPanel(ui,panel,reload) {
  const {append,button,field,gateway}=ui
  if (gateway.demo) return
  append('p',t('备份包含饮用者、磨豆机、下杯计划和本机补记。'),panel)
  const actions=append('div','',panel,'filters')
  const link=append('a',t('保存文件'),panel)
  link.download='trace-pro-dial.json'
  const file=field(panel,t('调豆数据'),'','file')
  file.accept='.json,application/json'
  const area=field(panel,t('粘贴或复制备份'),'','textarea')
  area.classList.add('dial-backup')
  area.spellcheck=false
  const status=append('p','',panel)
  status.setAttribute('role','status')
  const confirm=button(panel,t('确认导入'),()=>{
    if (!pending || !active()) return
    try {
      pending.apply()
      reset()
      reload()
      status.textContent=t('已保存到本机。')
    } catch (error) { fail(error) }
  },'emphasis')
  let pending,url,revision=0
  const active=()=>panel.isConnected && !gateway.canStop && !gateway.dispensing && !document.hidden
  function reset() {
    revision++
    pending=null
    confirm.hidden=link.hidden=true
    status.textContent=''
    if (url) URL.revokeObjectURL(url)
    url=null
  }
  function fail(error) {
    reset()
    status.textContent=error.message
  }
  function preview() {
    reset()
    try {
      pending=previewDial(localStorage,area.value)
      status.textContent=t('磨豆机 {mills} · 饮用者 {people} · 补记 {notes} · 冲突 {conflicts} · 待写入 {changes}',pending)
      confirm.hidden=!pending.changes
      if (pending.changes) status.textContent+=' '+t('保留本机冲突项。导入后请重新确认自动清理。')
    } catch (error) { fail(error) }
  }
  function read(source) {
    reset()
    try {
      area.value=exportDial(localStorage,source)
      if (source==='trace-pro-ai') return preview()
      area.select()
      if (URL.createObjectURL) {
        url=URL.createObjectURL(new Blob([area.value],{type:'application/json'}))
        link.href=url
        link.hidden=false
      }
    } catch (error) { fail(error) }
  }
  button(actions,t('导出调豆数据'),()=>read('trace-pro'))
  button(actions,t('读取本机独立 AI 版'),()=>read('trace-pro-ai'))
  button(actions,t('预览导入'),preview)
  area.oninput=reset
  file.onchange=async()=>{
    reset()
    const selected=file.files?.[0]
    if (!selected) return
    const request=revision
    try {
      if (selected.size>maxBytes) throw invalid()
      const text=await selected.text()
      if (!active() || request!==revision) return
      area.value=text
      preview()
    } catch (error) { if (request===revision) fail(error) }
  }
  panel.dispose=panel.interrupt=reset
  reset()
}
