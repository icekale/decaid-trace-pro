import { t } from './i18n.js'
import { pretty, tenth } from './recipe.js'
import { espressoProfile } from './espresso.js'
import { dialMemory, eligible, matchesWorkflow, millLabel, planKey, plannedMill, snapshot } from './memory.js'

const join=parts=>parts.filter(Boolean).join(' · ')
const seconds=value=>value==null?'—':pretty(tenth(value))+' s'
const personName=person=>person.name || (person.id==='guest'?t('客人'):t('我自己'))
const speeds=()=>({fast:t('偏快'),right:t('刚好'),slow:t('偏慢')})
const tastes=()=>({repeat:t('满意，想复现'),ok:t('还行'),adjust:t('还想调')})
const grindText=value=>value && t('刻度 ')+value

export function dialWorkspace(ui,log,date,openShot,compare,tools) {
  const {gateway,preferences}=ui
  let cache
  function memory(refresh=false) {
    if (!cache || refresh && !gateway.demo && !cache.temporaryData()) cache=dialMemory(gateway)
    return cache
  }
  const launcher=ui.get?.('#dialIn')
  let last
  function status() {
    if (!launcher || !preferences.dialEnabled || !preferences.dialHome) return
    const state=memory().current()
    const mill=plannedMill(gateway.workflow,state)
    const note=last && log.read(last.record)
    const focused=note && matchesWorkflow(last.record,note,gateway.workflow,state)
    const feedback=focused && join([tastes()[note.taste],speeds()[note.speed]])
    const detail=focused && (note.excluded || last.facts && !eligible(last.facts,note) ? t('待核对') : feedback || seconds(last.facts?.duration))
    const value=state.person.id!=='self' ? personName(state.person) : ''
    const name=join([t('AI 调豆'),value,detail || grindText(mill?.setting)])
    ui.put(launcher,name)
    launcher.title=join([name,mill && millLabel(mill),focused && note.next])
  }
  function latest(record,facts) {
    if (!espressoProfile(record?.workflow?.profile)) record=null
    const {measurements,...metadata}=record || {}
    last=record ? {record:metadata,facts} : null
    status()
  }
  function capture() {
    if (!preferences.dialEnabled) return null
    const state=memory(true).current()
    const values=snapshot({...state,mill:plannedMill(gateway.workflow,state)})
    if (state.mill && state.person.plans?.length) values.planKey=planKey(gateway.workflow,state.person,state.mill)
    if (values.planFrom) values.machine=gateway.machineSerial
    return values
  }
  function bind(record,plan,complete) {
    if (!preferences.dialEnabled || !plan || !espressoProfile(record.workflow?.profile) || Object.keys(log.read(record)).length) return
    if (plan.drinker==='self' && !plan.millKey && !plan.bag) return
    const {planKey:key,machine,...values}=plan
    const serial=record.workflow?.machine?.serialNumber
    const wrongPlan=key && key!==planKey(record.workflow,values,{key:values.millKey})
    if (wrongPlan || machine && serial && serial!==machine) {
      delete values.planFrom
      delete values.plannedGrind
      delete values.plannedRpm
    }
    if (!complete || record.stopReason && !['targetWeight','targetVolume','machineEnded'].includes(record.stopReason)) delete values.planFrom
    if (record.workflow?.context?.beanBatchId) delete values.bag
    try {
      if (!log.save(record,values,{}) && !gateway.demo) ui.notice(t('仅本次打开有效。'),true)
      if (values.planFrom) memory(true).consume(plan)
    } catch (error) { ui.notice(error.message,true) }
  }
  function available() {
    return !ui.recorder.active && !gateway.canStop && !gateway.dispensing && !document.hidden
  }
  async function show(tab='prepare',id='') {
    if (!available()) return
    const transfer=tab==='transfer'
    if (!transfer && !preferences.dialEnabled) return
    const panel=ui.sheet('dial',transfer?t('调豆数据'):t('AI 调豆'))
    if (!panel) return
    try {
      if (transfer) {
        const {transferPanel}=await import('./dial-transfer.js')
        if (panel.isConnected && available()) transferPanel(ui,panel,()=>{
          cache=null
          status()
        },{memory:cache?.temporaryData(),notes:log.temporaryNotes()})
        return
      }
      if (tab==='service') {
        const {configureService}=await import('./assistant.js')
        if (panel.isConnected && available() && preferences.dialEnabled) configureService(ui,panel)
        return
      }
      if (!document.querySelector('link[href="./dial.css"]')) {
        const style=document.createElement('link')
        style.rel='stylesheet'
        style.href='./dial.css'
        document.head.append(style)
      }
      const module=await import('./dial.js')
      if (!panel.isConnected || !available() || !preferences.dialEnabled) return
      const open=module.dialWorkspace(ui,log,date,openShot,compare,tools,memory(true),status,last)
      open(tab,id)
    } catch (error) { if (panel.isConnected) ui.error(panel,error) }
  }
  if (launcher) launcher.onclick=()=>show()
  status()
  return {show,latest,status,bind,capture,forget:id=>{if (last?.record.id===id) latest(null)}}
}
