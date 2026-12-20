import { t } from './i18n.js'
import { migrateComparison, noteRow, noteValues } from './espresso.js'
import { checkMemory, detailsKey, hasInlineDetails, memoryChanges, memoryKey, restoreMemory, splitMemory, storedMemory, unique, writeDialChanges } from './dial-storage.js'

const cleanupKey='trace-pro:history-cleanup'
const maxBytes=16*1024*1024
const invalid=()=>Error(t('调豆备份格式无效。'))
const string=value=>typeof value==='string'
const present=value=>string(value) && value.trim().length>0

function check(condition) {
  if (!condition) throw invalid()
}

function normalizedNote(row) {
  const {timestamp,values,feedback}=row
  check(string(timestamp) && Number.isFinite(Date.parse(timestamp)))
  check(values && typeof values==='object' && !Array.isArray(values))
  const note=noteValues(row)
  if (feedback!==undefined) {
    check(feedback && typeof feedback==='object' && !Array.isArray(feedback))
    const expected=noteRow(timestamp,note).feedback
    check(expected && Object.keys(feedback).every(key=>values[key]===undefined && expected[key]===feedback[key]))
  }
  return note
}

function checkNote(row) {
  const note=normalizedNote(row)
  check(Object.keys(row.values).every(key=>note[key]===row.values[key]))
  return note
}

function backupData(store,source,temporary={}) {
  if (temporary.memory) checkMemory(temporary.memory)
  const raw=store.getItem(source+':dial:v1') ?? null
  const extra=source==='trace-pro' ? store.getItem(detailsKey) ?? null : null
  let memory=temporary.memory
  if (!memory) {
    try { memory=storedMemory(raw,extra) }
    catch (error) {
      if (source==='trace-pro-ai') throw Error(t('独立 AI 版调豆数据无法读取，请从独立版导出备份。'))
      throw error
    }
  }
  const prefix=source+':shot-note:'
  const notes=[]
  let skipped=0,filtered=0
  function append(id,row) {
    check(present(id))
    const values=normalizedNote(row)
    if (Object.keys(row.values).length+Object.keys(row.feedback || {}).length!==Object.keys(values).length) filtered++
    notes.push({id,...noteRow(row.timestamp,values)})
    return values
  }
  for (let i=0;i<store.length;i++) {
    const key=store.key(i)
    if (!key?.startsWith(prefix)) continue
    const id=key.slice(prefix.length)
    if (temporary.notes?.has(id)) continue
    const raw=store.getItem(key)
    try {
      const row=JSON.parse(raw)
      const values=append(id,row)
      if (source==='trace-pro') migrateComparison(store,key,raw,row,values)
    } catch { skipped++ }
  }
  for (const [id,row] of temporary.notes || []) {
    if (row.feedback || Object.keys(row.values).length) append(id,row)
  }
  const text=JSON.stringify({format:'trace-pro-dial',version:1,source,...splitMemory(memory),notes})
  check(new Blob([text]).size<=maxBytes)
  const notices=[]
  if (source==='trace-pro' && !temporary.memory && memory && hasInlineDetails(memory)) {
    const previous=new Map([[memoryKey,raw],[detailsKey,extra]])
    if (!writeDialChanges(store,previous,memoryChanges(memory,previous))) notices.push(t('仅本次打开有效。'))
  }
  if (skipped) notices.push(t('已跳过 {n} 条损坏的补记。',{n:skipped}))
  if (filtered) notices.push(t('已从 {n} 条补记中移除无法识别的字段。',{n:filtered}))
  return {text,notice:notices.join(' ')}
}

export function exportDial(store,source='trace-pro') {
  return backupData(store,source).text
}

function decode(text) {
  try {
    check(string(text) && text.length<=maxBytes)
    const data=JSON.parse(text)
    check(data?.format==='trace-pro-dial' && data.version===1 && ['trace-pro','trace-pro-ai'].includes(data.source))
    restoreMemory(data.memory,data.details,true)
    unique(data.notes,'id')
    data.notes=data.notes.map(row=>({id:row.id,timestamp:row.timestamp,values:checkNote(row)}))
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
    const hasGoal=existing.goal!==undefined || existing.goalMode!==undefined
    if (!hasGoal && person.goalMode) existing.goalMode=person.goalMode
    else if (hasGoal && existing.goal===person.goal && existing.goalMode!==person.goalMode) preview.conflicts++
    for (const [key,value] of Object.entries(person)) {
      if (key==='plans' || key==='goalMode') continue
      if (existing[key]===undefined) existing[key]=value
      else if (existing[key]!==value) preview.conflicts++
    }
    for (const plan of person.plans || []) {
      const plans=existing.plans ??= []
      const match=plans.find(item=>item.key===plan.key)
      if (!match && plans.length<60) plans.push(plan)
      else if (!match) preview.skippedPlans++
      else if (plan.setting!==match.setting || plan.rpm!==match.rpm || plan.from!==match.from) preview.conflicts++
    }
  }
  checkMemory(local)
  return local
}

export function previewDial(store,text,{replaceDamaged=false}={}) {
  const {memory,notes}=decode(text)
  const preview={mills:memory?.mills.length || 0,people:memory?.people.length || 0,notes:notes.length,conflicts:0,skippedPlans:0}
  const previous=new Map()
  function read(key) {
    const value=store.getItem(key) ?? null
    previous.set(key,value)
    return value
  }
  const raw=read(memoryKey)
  const extra=read(detailsKey)
  let local=null
  try { local=storedMemory(raw,extra) }
  catch (error) {
    if (!replaceDamaged || !memory) {
      error.canReplace=!!memory
      throw error
    }
    preview.replacing=true
    local=error.readable || null
  }
  const merged=mergeMemory(local,memory,preview)
  const changes=memoryChanges(merged,previous)
  for (const {id,timestamp,values} of notes) {
    const key='trace-pro:shot-note:'+id
    const current=read(key)
    const row=JSON.stringify(noteRow(timestamp,values))
    if (current===null) changes.set(key,row)
    else if (current!==row) {
      try {
        const saved=JSON.parse(current)
        const localNote=checkNote(saved)
        const entries=Object.entries(values)
        const conflict=saved.timestamp!==timestamp || entries.some(([key,value])=>
          localNote[key]!==undefined && localNote[key]!==value)
        if (conflict) preview.conflicts++
        else if (entries.some(([key])=>localNote[key]===undefined)) {
          changes.set(key,JSON.stringify(noteRow(timestamp,{...localNote,...values})))
        }
      } catch { preview.conflicts++ }
    }
  }
  preview.changes=changes.size
  if (changes.size && read(cleanupKey)!==null) changes.set(cleanupKey,null)
  preview.apply=()=>{
    if (!writeDialChanges(store,previous,changes)) {
      throw Error(t('本机存储空间不足，恢复失败。'))
    }
  }
  return preview
}

export function transferPanel(ui,panel,reload,temporary={}) {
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
  const original=field(panel,t('本机原始数据'),'','textarea')
  original.readOnly=true
  const replace=button(panel,t('预览替换损坏的档案'),()=>{
    preview(true)
  })
  let pending,url,damaged,revision=0
  const active=()=>panel.isConnected && !gateway.canStop && !gateway.dispensing && !document.hidden
  function reset() {
    revision++
    pending=null
    confirm.hidden=link.hidden=original.parentElement.hidden=replace.hidden=true
    damaged=null
    original.value=''
    status.textContent=''
    if (url) URL.revokeObjectURL(url)
    url=null
  }
  function fail(error) {
    reset()
    status.textContent=error.message
    if (string(error.damaged)) {
      damaged=error.damaged
      original.value=damaged
      original.parentElement.hidden=false
      replace.hidden=!error.canReplace
    }
  }
  function preview(replaceDamaged=false,notice='') {
    const expected=damaged
    reset()
    try {
      if (replaceDamaged) {
        const memory=localStorage.getItem(memoryKey),details=localStorage.getItem(detailsKey)
        const current=details===null ? memory : JSON.stringify({memory,details})
        if (current!==expected) throw Error(t('记录已更新，请重新打开。'))
      }
      if (temporary.memory || temporary.notes?.size) throw Error(t('有本次打开期间的临时更改。请先导出备份，重新打开皮肤后再导入。'))
      pending=previewDial(localStorage,area.value,{replaceDamaged})
      status.textContent=t('磨豆机 {mills} · 饮用者 {people} · 补记 {notes} · 冲突 {conflicts} · 待写入 {changes}',pending)
      if (notice) status.textContent+=' '+notice
      if (pending.skippedPlans) status.textContent+=' '+t('每人最多 60 条计划，已跳过 {n} 条。',{n:pending.skippedPlans})
      if (pending.replacing) status.textContent+=' '+t('确认导入会替换本机损坏的调豆档案。')
      confirm.hidden=!pending.changes
      if (pending.changes) status.textContent+=' '+t('保留本机冲突项。导入后请重新确认自动清理。')
    } catch (error) { fail(error) }
  }
  function read(source) {
    reset()
    try {
      const legacy=source==='trace-pro-ai'
      const {text,notice}=backupData(localStorage,source,legacy ? {} : temporary)
      area.value=text
      if (legacy) return preview(false,notice)
      status.textContent=notice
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
  button(actions,t('预览导入'),()=>preview())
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
