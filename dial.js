import { t } from './i18n.js'
import { pretty, shortName } from './recipe.js'
import { activeGoal, alignedWindows, dialHistory, millIdentity, millLabel, nextSetting, personOf, planKey, plannedMill, shotKey, validRpm } from './memory.js'
import { espressoProfile, flavorGroups, flavorKeys, roastLevel } from './espresso.js'
import { dialAdvice, dialSummary, drift, flavorLabels, phaseReading } from './dial-insights.js'
import { beanTrends, grindScale, timeBars, traceInspector } from './dial-charts.js'
import { numbers } from './reports.js'
import { reasons as stopReasons } from './session.js'
import { spokenFields } from './dictation.js'

const join=parts=>parts.filter(Boolean).join(' · ')
const seconds=value=>value==null?'—':pretty(value)+' s'
const personName=person=>person.name || (person.id==='guest'?t('客人'):t('我自己'))
const speeds=()=>({fast:t('偏快'),right:t('刚好'),slow:t('偏慢')})
const tastes=()=>({repeat:t('满意，想复现'),ok:t('还行'),adjust:t('还想调')})
const results=()=>({better:t('更喜欢'),same:t('差不多'),worse:t('更差')})
const exclusions=()=>({failed:t('操作中断'),scale:t('秤重异常'),test:t('测试萃取')})
const direction=()=>({smaller:t('数字变小'),larger:t('数字变大')})
const kinds=()=>({variable:t('可调速电磨'),fixed:t('定速电磨'),hand:t('手摇磨')})
const grindText=value=>value && t('刻度 ')+value
const rpmText=value=>value && value+' rpm'
const tabLabels=()=>({prepare:t('今日咖啡'),review:t('AI 萃取复盘'),memory:t('咖啡豆与记忆'),grinders:t('磨豆机')})
const ratings=()=>[t('不喜欢'),t('一般'),t('还不错'),t('非常喜欢')]
const intents=['adjust','adjust','ok','repeat']

export function dialWorkspace(ui,log,date,openShot,compare,{guide,traceDelta,roastLabels,dashboard,dialChat},memory,status,last) {
  const {gateway,append,button,field}=ui
  function show(tab='prepare',id='',limit=100,comparison='') {
    if (!ui.preferences.dialEnabled || ui.recorder.active || gateway.canStop || gateway.dispensing) return
    const panel=ui.sheet('dial',t('AI 调豆'))
    if (!panel) return
    panel.classList.add('dial-workspace')
    panel.dataset.tab=tab
    const state=memory.current()
    const {person,mills,people}=state
    const workflow=gateway.workflow
    const mill=plannedMill(workflow,state)
    if (tab==='review' && !id && last && personOf(log.read(last.record))===person.id) id=last.record.id
    const controller=new AbortController()
    const {signal}=controller
    const current=()=>panel.isConnected && !signal.aborted && !gateway.canStop && !gateway.dispensing && !ui.recorder.active && !document.hidden
    const open=(key,shotId='')=>show(key,shotId,limit)
    const nav=append('div','',panel,'dial-nav')
    const tabs=append('div','',nav,'filters')
    for (const [key,label] of Object.entries(tabLabels())) {
      const control=action(tabs,key,label,()=>open(key))
      control.setAttribute('aria-pressed',tab===key)
    }
    const analytics=action(tabs,'analysis',t('分析中心'),()=>{
      const ids=index.rows.slice(0,100).map(row=>row.record.id)
      dashboard(ids,()=>open(tab,id),false,null,t('AI 调豆'))
    })
    let index
    analytics.disabled=true
    const user=select(nav,'person',t('饮用者'),people.map(item=>[item.id,personName(item)]),person.id)
    user.onchange=()=>commit(()=>memory.selectPerson(user.value),'prepare')
    const context=append('div','',panel,'dial-context')
    const ctx=gateway.displayContext(workflow?.context || {})
    append('strong',shortName(workflow?.profile?.title || '') || t('请先读取当前配方。'),context)
    append('span',join([ctx.coffeeName || (!ctx.beanBatchId && person.bag),ctx.targetDoseWeight && ctx.targetDoseWeight+' g',
      activeGoal(person),state.temporary && t('仅本次打开有效。')]),context)
    const area=append('div','',panel,'dial-layout')
    const left=append('section','',area,'dial-card')
    const right=append('section','',area,'dial-card dial-evidence')
    if (tab==='review' || tab==='memory') area.prepend(right)
    const message=append('p','',panel,'dial-message')
    message.setAttribute('role','status')
    if (!gateway.demo && memory.temporaryData()) {
      context.setAttribute('role','alert')
    }
    panel.dispose=()=>controller.abort()
    panel.interrupt=()=>{
      if (signal.aborted) return
      panel.remember?.()
      controller.abort()
      analytics.disabled=true
      user.disabled=true
      message.textContent=''
      area.replaceChildren()
      action(area,'reload',t('重新读取'),()=>open(tab,id))
    }
    function mark(node,key) {
      node.dataset.dial=key
      return node
    }
    function action(parent,key,label,run,style='') {
      return mark(button(parent,label,run,style),key)
    }
    function input(parent,key,label,value,mode='text') {
      const node=mark(field(parent,label,value,mode==='textarea'?'textarea':'text'),key)
      node.maxLength=mode==='textarea'?2000:80
      if (mode==='decimal' || mode==='numeric') node.inputMode=mode
      return node
    }
    function select(parent,key,label,values,value) {
      const row=append('label','',parent,'form-row')
      append('span',label,row)
      const node=mark(append('select','',row,'entry'),key)
      for (const [id,name] of values) append('option',name,node).value=id
      node.value=value || ''
      return node
    }
    function commit(save,next,savedForm) {
      if (!current()) return
      try {
        save()
        savedForm?.discard()
        status()
        show(next,'',limit)
        if (!gateway.demo && memory.temporaryData()) ui.notice(t('仅本次打开有效。'),true)
      } catch (error) { ui.error(panel,error) }
    }
    function choices(parent,label,items,selected) {
      append('small',label,parent)
      const group=append('div','',parent,'filters dial-choices')
      group.setAttribute('role','group')
      group.setAttribute('aria-label',label)
      const valueField=append('input','',group)
      valueField.type='hidden'
      const nodes=[]
      const refresh=value=>{
        valueField.value=value || ''
        for (const node of nodes) node.setAttribute('aria-pressed',node.dataset.dial===value)
      }
      for (const [key,name] of Object.entries(items)) {
        nodes.push(action(group,key,name,()=>{
          refresh(valueField.value===key?'':key)
          valueField.dispatchEvent(new window.Event('input',{bubbles:true}))
        }))
      }
      refresh(selected)
      return {input:valueField,set:refresh}
    }
    function selectGrinder(parent) {
      const selector=select(parent,'mill',t('磨豆机'),[['',t('沿用当前磨豆机')],...mills.map(m=>[m.id,millLabel(m)])],mill?.id)
      selector.onchange=()=>commit(()=>memory.selectMill(selector.value),tab)
    }
    function grinders() {
      analytics.hidden=true
      append('h3',t('磨豆机档案'),left)
      for (const item of mills) {
        const choose=action(left,'pickMill',millLabel(item),()=>commit(()=>memory.selectMill(item.id),'grinders'),'dial-list-row')
        choose.setAttribute('aria-pressed',mill?.id===item.id)
        append('small',join([kinds()[item.kind],grindText(item.setting),rpmText(item.rpm)]),choose)
      }
      if (mills.length) action(left,'addMill',t('＋ 新增磨豆机'),()=>open('grinders','new'))
      function editMill(item) {
        append('h3',item?millLabel(item):t('＋ 新增磨豆机'),right)
        const fields=append('div','',right,'brew-fields')
        const name=input(fields,'name',t('磨豆机'),item?.name || ctx.grinderModel)
        const burr=input(fields,'burr',t('刀盘'),item?.burr || (!item && ctx.grinderBurrs) || '')
        const zero=input(fields,'zero',t('校零'),item?.zero ?? '1')
        const kind=select(fields,'kind',t('类型'),Object.entries(kinds()),item?.kind || 'variable')
        const setting=input(fields,'setting',t('研磨刻度'),item?.setting)
        const step=input(fields,'step',t('微调步长'),item?.step,'decimal')
        const finer=select(fields,'direction',t('调细方向'),[['','—'],...Object.entries(direction())],item?.direction)
        const rpm=input(fields,'rpm',t('转速')+' · rpm',item?.rpm,'numeric')
        const draftKey=item ? 'dial-mill:'+item.id : 'dial-new-mill:'+person.id
        ui.protectForm(panel,draftKey,[name,burr,zero,kind,setting,step,finer,rpm],JSON.stringify(item || [ctx.grinderModel,ctx.grinderBurrs]))
        kind.onchange=()=>{rpm.parentElement.hidden=kind.value==='hand'}
        kind.onchange()
        action(right,'saveMill',t('保存档案'),()=>commit(()=>memory.saveMill({...item,name:name.value,burr:burr.value,
          zero:zero.value,kind:kind.value,setting:setting.value,step:step.value,rpm:rpm.value,direction:finer.value}),'prepare',panel),'emphasis')
      }
      left.hidden=!mills.length
      editMill(id==='new'?null:state.mill)
    }
    function prepare() {
      const hero=append('div','',left,'dial-hero')
      append('strong',ctx.coffeeName || (!ctx.beanBatchId && person.bag) || shortName(workflow?.profile?.title || '') || t('今日咖啡'),hero)
      append('span',join([ctx.coffeeRoaster,ctx.targetDoseWeight>0 && ctx.targetDoseWeight+' g',ctx.targetYield>0 && '→ '+ctx.targetYield+' g',
        workflow?.profile?.steps?.[0]?.temperature && workflow.profile.steps[0].temperature+' °C']),hero)
      batchInfo(hero)
      selectGrinder(left)
      if (!mill) {
        append('p',t('请先选择磨豆机并核对刻度。'),left)
        action(left,'setup',t('＋ 新增磨豆机'),()=>open('grinders'),'emphasis')
        return
      }
      const key=planKey(workflow,person,mill)
      if (!key) {
        append('p',espressoProfile(workflow?.profile)?t('请先读取当前配方。'):t('仅支持意式萃取配方'),left)
        return
      }
      const dial=append('div','',left,'dial-setting')
      const move=key=>{
        const next=nextSetting({...mill,setting:setting.value},key)
        if (next==null) return
        setting.value=next
        setting.dispatchEvent(new window.Event('input',{bubbles:true}))
      }
      const finer=action(dial,'finer',(mill.direction==='larger'?'+ ':'− ')+t('调细'),()=>move('finer'))
      const setting=input(dial,'setting',t('研磨刻度'),mill.setting)
      const coarser=action(dial,'coarser',(mill.direction==='larger'?'− ':'+ ')+t('调粗'),()=>move('coarser'))
      const scale=grindScale(ui,left,mill,setting,move)
      const update=()=>{
        for (const button of [finer,coarser]) button.disabled=nextSetting({...mill,setting:setting.value},button.dataset.dial)==null
        scale()
      }
      setting.oninput=update
      append('small',join([kinds()[mill.kind],direction()[mill.direction],mill.step && t('微调步长')+' '+mill.step]),left)
      const rpm=input(left,'rpm',t('转速')+' · rpm',mill.rpm,'numeric')
      rpm.parentElement.hidden=mill.kind==='hand'
      rpm.readOnly=mill.kind!=='variable'
      ui.protectForm(panel,'dial-plan:'+person.id+':'+key,[setting,rpm],JSON.stringify([mill.setting,mill.rpm]))
      update()
      const saved=person.plans?.some(plan=>plan.key===key)
      action(left,'savePlan',saved?t('更新下杯计划'):t('保存下杯计划'),()=>commit(()=>{
        const origin=index?.series[0]
        if (origin && JSON.stringify(log.read(origin.record))!==JSON.stringify(origin.note)) throw Error(t('记录已更新，请重新打开。'))
        memory.plan(workflow,setting.value,rpm.value,origin?.record)
        ui.notice(t('已保存到本机。'))
      },'prepare',panel),'emphasis')
      if (saved) {
        const row=append('div','',left,'dial-saved')
        append('span',join([t('下杯计划'),grindText(mill.setting),rpmText(mill.rpm)]),row)
        action(row,'cancelPlan',t('取消计划'),()=>commit(()=>memory.cancelPlan(workflow),'prepare',panel))
      }
      append('small',t('磨完后在本杯复盘确认实际读数。'),left)
    }
    function batchInfo(parent) {
      if (!ctx.beanBatchId) return
      const info=append('span','',parent,'dial-batch')
      gateway.request('bean-batches/'+encodeURIComponent(ctx.beanBatchId),'GET',undefined,5000,signal).then(batch=>{
        if (!current() || batch?.id!==ctx.beanBatchId) return
        const text=join([roastLabels()[roastLevel(batch.roastLevel)] || batch.roastLevel,
          batch.roastDate && t('烘焙日期')+' '+batch.roastDate.slice(0,10),batch.openDate && t('开封')+' '+batch.openDate.slice(0,10)])
        if (text) info.textContent=text
      }).catch(()=>{})
    }
    function profile() {
      append('h3',t('个人记忆'),left)
      if (mill) append('small',join([millLabel(mill),rpmText(mill.rpm)]),left)
      batchInfo(left)
      const goal=input(left,'goal',t('口味目标'),person.goal)
      const mode=select(left,'goalMode',t('参考口味目标'),[['',t('开启')],['paused',t('暂停')]],person.goalMode)
      const cadence=select(left,'cadence',t('使用节奏'),[['daily',t('每天一杯')],['testing',t('连续调豆')]],person.cadence || 'daily')
      const bag=input(left,'bag',t('豆袋名'),person.bag)
      bag.parentElement.hidden=!!ctx.beanBatchId
      const version=JSON.stringify([person.bag,person.goal,person.cadence,person.goalMode])
      ui.protectForm(left,'dial-person:'+person.id,[goal,cadence,bag,mode],version)
      action(left,'savePerson',t('保存档案'),()=>commit(()=>memory.preferences({bag:bag.value,goal:goal.value,goalMode:mode.value,cadence:cadence.value}),'prepare',left),'emphasis')
      const name=input(left,'newName',t('新饮用者'),'')
      const add=name.parentElement
      ui.protectForm(add,'dial-new-person:'+person.id,[name])
      panel.remember=()=>{
        const adding=add.remember()
        return left.remember() || adding
      }
      panel.discard=()=>{left.discard();add.discard()}
      action(left,'addPerson',t('添加饮用者'),()=>commit(()=>memory.addPerson(name.value),'memory',add))
    }
    function list(container,history) {
      append('h3',t('萃取历史')+' · '+personName(person),container)
      const filters=append('div','',container,'filters')
      const query=input(container,'search',t('搜索记录'),'')
      const entries=[]
      let filter='all'
      function filterList() {
        const term=query.value.trim().toLocaleLowerCase()
        let count=0
        for (const {node,row,text} of entries) {
          const {note}=row
          const excluded=row.excluded || note.excluded
          const accept=filter==='all' || (filter==='liked' && !excluded && note.taste==='repeat') ||
            (filter==='changes' && note.result && !excluded) || (filter==='excluded' && excluded)
          node.hidden=row.unavailable || !accept || !text.includes(term)
          if (!node.hidden) count++
        }
        empty.hidden=count>0
        for (const control of filters.children) control.setAttribute('aria-pressed',control.dataset.dial==='filter-'+filter)
      }
      query.oninput=filterList
      for (const [key,label] of [['all',t('全部')],['liked',t('满意杯')],['changes',t('调整结果')],['excluded',t('已排除')]]) {
        action(filters,'filter-'+key,label,()=>{filter=key;filterList()})
      }
      const empty=append('p',t('暂无记录。'),container)
      for (const row of history.rows.slice(0,limit)) {
        const {record,note}=row
        const button=action(container,'record',join([date(record.timestamp),shortName(record.workflow?.profile?.title || '')]),()=>open('review',record.id),'dial-list-row')
        const bean=record.workflow?.context?.coffeeName || note.bag
        append('small',join([exclusions()[note.excluded] || (row.excluded && t('待核对')),bean,note.mill,grindText(note.grind),rpmText(note.rpm),
          tastes()[note.taste],speeds()[note.speed],...flavorKeys(note).map(k=>flavorLabels()[k]),results()[note.result],note.next]),button)
        const text=join([button.textContent,note.text,note.bag,roastLabels()[note.roast],record.workflow?.profile?.title]).toLocaleLowerCase()
        entries.push({node:button,row,text})
      }
      filterList()
      if (history.more) action(container,'more',t('下一页'),()=>show(tab,id,limit+100))
      append('small',t('已读取 {n} 条',{n:history.checked}),container)
      return filterList
    }
    function trends(history) {
      const box=append('div','',right)
      const tools=append('div','',right,'filters')
      const more=action(tools,'moreTrends',t('更多同组记录'),async()=>{
        more.disabled=true
        message.textContent=t('读取中…')
        await history.moreSeries()
        if (!current()) return
        message.textContent=history.error?.message || ''
        more.disabled=false
        render()
        filterList()
      })
      function render(){
        box.replaceChildren()
        beanTrends(ui,box,history,action,open,date,results())
        more.hidden=!history.moreSeries
      }
      render()
      const conversation=append('section','',right)
      action(tools,'ask',t('对话助手'),dialChat(panel,conversation,history,dialSummary,person))
      const records=append('details','',right,'dial-details')
      append('summary',t('萃取历史')+' · '+t('已读取 {n} 条',{n:history.checked}),records)
      const filterList=list(records,history)
    }
    function reasons(history,parent,drinker) {
      const {reference,series}=history
      if (!series.length) return
      const details=append('details','',parent,'dial-reasons')
      append('summary',t('建议依据'),details)
      const goal=activeGoal(drinker)
      if (goal) append('p',t('口味目标')+' · '+goal,details)
      const records=series.slice(0,3)
      for (const entry of [reference,history.baseline]) {
        if (entry && !records.some(row=>row.record.id===entry.record.id)) records.push(entry)
      }
      for (const row of records) {
        const {record,note,facts}=row
        const part=facts.windows[0]
        const button=action(details,'basis',join([date(record.timestamp),grindText(note.grind),rpmText(note.rpm),seconds(facts.duration),
          note.taste==='repeat' && t('满意杯')]),()=>open('review',record.id),'dial-list-row')
        append('small',join([t('首滴≈')+seconds(facts.first),t('出液时长')+' '+seconds(facts.output),part && t('平均')+' '+
          pretty(part.pressure)+' bar · '+pretty(part.inlet)+' mL/s · '+pretty(part.outlet)+' g/s']),button)
      }
    }
    function evidence(history) {
      const {current,reference,previous}=history
      const {shot,note,facts,record}=current
      const drinker=people.find(item=>item.id===personOf(note))
      if (tab==='review') {
        user.parentElement.hidden=true
        context.replaceChildren()
        append('strong',shortName(shot.title),context)
        append('span',join([shot.plan.context.coffeeName || note.bag,drinker && personName(drinker),activeGoal(drinker)]),context)
      }
      const advice=dialAdvice(history,mill)
      const lead=append('div','',tab==='review'?left:right,'dial-advice')
      if (advice.action==='check') append('strong',exclusions()[note.excluded] || t('待核对'),lead)
      else if (advice.action==='guest') append('strong',t('为常客添加饮用者，可单独对照口味。'),lead)
      else if (advice.step) append('strong',join([advice.action==='finer'?t('试着调细一格'):t('试着调粗一格'),note.grind+' → '+advice.setting]),lead)
      else if (advice.setting) append('strong',t('试回满意杯的刻度 {value}',{value:advice.setting}),lead)
      else if (['keep','repeat'].includes(advice.action) && note.grind) append('strong',t('按喜欢的这杯复做，先保持刻度和转速。'),lead)
      else append('strong',note.grind ? t('先用刻度 {value} 复做，观察能否重复。',{value:note.grind}) : t('请手动核对本杯读数。'),lead)
      const trend=drift(history.series)
      if (trend) {
        append('p',trend==='fast'?t('同一刻度，近三杯用时缩短，进水和杯流上升。'):t('同一刻度，近三杯用时延长，进水和杯流下降。'),lead)
        append('small',history.series.slice(0,3).reverse().map(row=>seconds(row.facts.duration)).join(' → '),lead)
      }
      append('p',guide(facts,note),lead)
      const reading=phaseReading(facts)
      if (!note.excluded && reading) append('small',reading,lead)
      if (facts.inferred) append('small',t('旧记录按运行目标推断分段。'),lead)
      if (facts.transition) append('small',t('加压末进水 {inlet} → 控流起点目标 {target} mL/s',{
        inlet:pretty(facts.transition.inlet),target:pretty(facts.transition.target)
      }),lead)
      if (facts.decline) append('small',join([t('开始降压')+' '+seconds(facts.decline.start),
        facts.decline.weight!=null && t('液重')+' '+pretty(facts.decline.weight)+' g',t('降压')+' '+seconds(facts.decline.seconds),
        t('压力')+' '+pretty(facts.decline.pressure)+' bar']),lead)
      else if (['gentle','overall'].includes(facts.family)) append('small',t('未确认进入降压段。'),lead)
      if (note.next && advice.action!=='check') append('p',t('下杯计划')+' · '+note.next,lead)
      reasons(history,lead,drinker)
      const target=left.querySelector('[data-dial=setting]')
      const suggested=advice.setting || (['repeat','keep','observe'].includes(advice.action) && note.grind)
      if (suggested && target && mill && mill.key===note.millKey) {
        const rpm=left.querySelector('[data-dial=rpm]')
        const suggestedRpm=mill.kind==='variable' && note.rpm
        const apply=action(lead,'useSuggestion',t('带入下一杯草稿'),()=>{
          target.value=suggested
          if (suggestedRpm) rpm.value=suggestedRpm
          target.dispatchEvent(new window.Event('input',{bubbles:true}))
          target.focus()
        })
        const refresh=()=>{apply.hidden=target.value===suggested && (!suggestedRpm || rpm.value===suggestedRpm)}
        target.addEventListener('input',refresh)
        rpm.addEventListener('input',refresh)
        refresh()
      }
      append('small',join([date(record.timestamp),shortName(shot.title),note.mill,grindText(note.grind),rpmText(note.rpm),roastLabels()[note.roast],
        facts.dose>0 && (facts.doseSource==='recipe'?t('配方粉量'):t('登记粉量'))+' '+pretty(facts.dose)+' g',
        facts.stop ? t(stopReasons[facts.stop]) : t('停机原因未知')]),right)
      if (note.planFrom) append('small',join([t('上次计划'),grindText(note.plannedGrind),rpmText(note.plannedRpm),
        t('核对本杯'),grindText(note.grind) || t('待核对'),rpmText(note.rpm)]),right)
      numbers(ui,right,[[t('总时长'),seconds(facts.duration)],[t('首滴≈'),seconds(facts.first)],
        [t('出液时长'),seconds(facts.output)],[t('液重'),facts.weight>0?pretty(facts.weight)+' g':'—']])
      append('small',join([tastes()[note.taste],speeds()[note.speed],...flavorKeys(note).map(k=>flavorLabels()[k]),results()[note.result]]),right)
      if (note.text) append('p',note.text,right,'dial-note')
      if (previous?.note.next && previous.record.id!==record.id) append('small',t('上次计划')+' · '+previous.note.next,right)
      if (shot.points.length) traceInspector(ui,right,history,action,tab==='review')
      if (tab==='prepare' && (history.favorite || note.taste==='repeat' && history.series.length)) {
        const favorite=note.taste==='repeat'?current:history.favorite
        action(left,'lastLiked',join([t('最近满意杯'),date(favorite.record.timestamp),grindText(favorite.note.grind),
          seconds(favorite.facts.duration)]),()=>open('review',favorite.record.id),'dial-list-row')
      }
      if (reference) {
        const box=append('div','',tab==='review'?left:right,'dial-delta')
        append('small',join([reference.note.taste==='repeat'?t('满意杯'):reference===previous?t('上一杯'):t('对照杯'),date(reference.record.timestamp),
          grindText(reference.note.grind),seconds(reference.facts.duration)]),box)
        timeBars(ui,box,facts,reference.facts)
        const firstDiff=facts.first-reference.facts.first
        const flowDiff=facts.output-reference.facts.output
        if (Math.abs(flowDiff)>Math.abs(firstDiff) && Math.abs(flowDiff)>.5) {
          append('p',flowDiff<0?t('时间主要短在首滴后。'):t('时间主要长在首滴后。'),box)
        } else if (Math.abs(firstDiff)>.5 && Math.abs(firstDiff)>Math.abs(flowDiff)) append('p',t('差异主要在首滴前。'),box)
        const delta=key=>{
          const difference=facts[key]-reference.facts[key]
          return (difference>0?'+':'')+seconds(difference)
        }
        append('strong',join([t('本杯')+' − '+t('对照杯'),t('总时长')+' '+delta('duration'),t('首滴')+' '+delta('first'),
          t('出液时长')+' '+delta('output')]),box)
        if (alignedWindows(reference.facts,facts)) {
          append('small',join([t('主段对齐'),traceDelta(reference.facts.windows[0],facts.windows[0])]),box)
        }
        const switches=append('div','',box,'filters')
        for (const [key,label] of [['previous',t('上一杯')],['favorite',t('满意杯')],['baseline',t('调整前')]]) {
          if (history[key] && history[key]!==reference && (key!=='baseline' || ![previous,history.favorite].includes(history[key])) &&
              (key!=='previous' || previous!==history.favorite)) {
            action(switches,'compare-'+key,label,()=>show(tab,tab==='review'?record.id:id,limit,key))
          }
        }
        action(switches,'reference',t('查看曲线'),()=>open('review',reference.record.id))
      }
      const back=()=>show(tab,tab==='review'?record.id:id,limit,comparison)
      const actions=append('div','',right,'filters')
      if (tab!=='review') action(actions,'reviewShot',t('本杯复盘'),()=>open('review',record.id),'emphasis')
      if (tab==='prepare') action(actions,'trends',t('这包豆的趋势'),()=>open('memory'))
      action(actions,'detail',t('萃取详情'),()=>openShot(record.id,false,'',null,back,t('AI 调豆')))
      const conversation=append('section','',right)
      action(actions,'ask',t('对话助手'),dialChat(panel,conversation,history,dialSummary,drinker))
      if (reference) action(actions,'pair',t('两杯对比'),()=>compare(reference.shot,shot,back,t('AI 调豆')))
      if (tab==='prepare') right.insertBefore(actions,lead.nextSibling)
    }
    function feedback(history) {
      const {record,note}=history.current
      left.classList.add('dial-review')
      left.dataset.shot=record.id
      const evaluation=append('div','',left,'dial-tasting')
      append('h3',t('这杯喝起来怎么样？'),evaluation)
      const quick=append('div','',evaluation,'filters dial-ratings')
      const rating=append('input','',quick)
      rating.type='hidden'
      rating.value=note.rating || ''
      const scores=ratings().map((label,i)=>action(quick,'rating-'+(i+1),label,()=>{
        const dirty=panel.remember()
        rating.value=String(i+1)
        taste.set(intents[i])
        edited(taste.input)
        refresh()
        panel.remember()
        if (!dirty) saveFeedback(true)
      }))
      const pairSource=history.reference
      const expected=pairSource && shotKey(pairSource.record)
      const result=pairSource && choices(evaluation,join([pairSource===history.previous?t('与上一杯相比'):t('对照杯'),date(pairSource.record.timestamp)]),results(),'')
      if (note.result && !history.baseline) append('small',t('原评价缺少可核对的对照杯。')+' '+results()[note.result],evaluation)
      const speed=choices(evaluation,t('流速感受'),speeds(),note.speed)
      const flavors=append('details','',evaluation,'dial-details')
      const summary=append('summary','',flavors)
      const tags=append('div','',flavors,'filters')
      const flavorField=append('input','',tags)
      flavorField.type='hidden'
      flavorField.value=flavorKeys(note).join(' ')
      const labels=flavorLabels()
      const flavorButtons=Object.keys(labels).map(key=>action(tags,'flavor-'+key,labels[key],()=>{
        const selected=flavorField.value.split(' ').filter(Boolean)
        const remove=flavorGroups.find(group=>group.includes(key))
        const next=selected.filter(item=>!remove.includes(item))
        if (!selected.includes(key)) next.push(key)
        flavorField.value=next.join(' ')
        refresh()
        panel.remember()
      }))
      const details=append('details','',left,'dial-details')
      append('summary',join([t('核对本杯'),grindText(note.grind),rpmText(note.rpm)]),details)
      const audience=select(details,'drinker',t('这杯给谁喝？'),people.map(item=>[item.id,personName(item)]),personOf(note))
      const source=note.millKey ? mills.find(item=>item.key===note.millKey) : undefined
      const options=mills.map(item=>[item.key,millLabel(item)])
      if (!source) options.unshift(['',note.mill || '—'])
      const selected=select(details,'usedMill',t('磨豆机'),options,source?.key)
      const pair=append('div','',details,'dial-inputs')
      const actual=input(pair,'actual',t('研磨刻度'),note.grind)
      const rpm=input(pair,'actualRpm',t('转速')+' · rpm',note.rpm,'numeric')
      const use=action(evaluation,'usePlan','',()=>{
        if (!current() || use.hidden) return
        details.open=true
        actual.value=note.plannedGrind || ''
        rpm.value=note.plannedRpm || ''
        edited(actual)
        edited(rpm)
        panel.remember()
      })
      function update() {
        const item=mills.find(m=>m.key===selected.value)
        const same=note.millKey && (!selected.value || selected.value===note.millKey)
        use.hidden=!same || !note.plannedGrind && !note.plannedRpm ||
          !!note.grind && note.grind===note.plannedGrind && note.rpm===note.plannedRpm
        use.textContent=use.hidden?'':join([t('已用'),note.mill,grindText(note.plannedGrind),rpmText(note.plannedRpm)])
        rpm.parentElement.hidden=(item?.kind || note.millKind)==='hand'
      }
      const bag=input(details,'usedBag',t('豆袋名'),note.bag)
      bag.parentElement.hidden=!!record.workflow?.context?.beanBatchId
      const roast=select(details,'roast',t('烘焙程度'),[['','—'],...Object.entries(roastLabels())],note.roast)
      const taste=choices(details,t('口感反馈'),tastes(),note.taste)
      const text=input(details,'note',t('用输入法麦克风听写或打字'),note.text,'textarea')
      const tools=append('div','',details,'filters')
      const next=input(details,'next',t('下杯计划'),note.next)
      const excluded=select(details,'excluded',t('排除原因'),[['','—'],...Object.entries(exclusions())],note.excluded)
      const fields={grind:actual,rpm,roast,taste:taste.input,speed:speed.input}
      const compared=append('input','',left)
      compared.type='hidden'
      compared.value=JSON.stringify([note.comparedTo,note.result])
      const inputs=[audience,selected,bag,...Object.values(fields),text,next,excluded,flavorField,rating,compared]
      ui.protectForm(panel,'dial:'+record.id,inputs,JSON.stringify([record.timestamp,record.updatedAt,note]))
      details.open=!!note.excluded || !note.grind && !note.plannedGrind || panel.remember()
      const [anchor,choice]=JSON.parse(compared.value)
      if (result) {
        result.set(expected===anchor ? choice : '')
        result.input.oninput=()=>{compared.value=JSON.stringify([expected,result.input.value])}
      }
      const sourceOf=key=>[history.previous,history.favorite,history.baseline].find(row=>row && shotKey(row.record)===key)
      if (choice && anchor && anchor!==expected) {
        const original=sourceOf(anchor)
        if (original) append('small',join([t('对照杯'),date(original.record.timestamp),results()[choice]]),evaluation)
      }
      function refresh() {
        taste.set(taste.input.value)
        speed.set(speed.input.value)
        result?.set(result.input.value)
        scores.forEach((control,i)=>control.setAttribute('aria-pressed',rating.value===String(i+1)))
        const picked=flavorKeys({flavors:flavorField.value})
        summary.textContent=join([t('风味标签'),...picked.map(key=>labels[key])])
        for (const control of flavorButtons) control.setAttribute('aria-pressed',picked.includes(control.dataset.dial.slice(7)))
        update()
      }
      taste.input.addEventListener('input',()=>{rating.value='';refresh()})
      refresh()
      const extracted=new Set()
      const protectedFields=new Set(Object.values(fields).filter(input=>input.value))
      function edited(input) {
        apply.hidden=true
        extracted.delete(input)
        if (input.value) protectedFields.add(input)
        else protectedFields.delete(input)
      }
      for (const input of Object.values(fields)) {
        input.addEventListener('input',()=>edited(input))
        input.addEventListener('change',()=>edited(input))
      }
      selected.onchange=()=>{
        actual.value=rpm.value=''
        edited(actual)
        edited(rpm)
        update()
      }
      audience.onchange=bag.oninput=()=>{apply.hidden=true;update()}
      action(tools,'parse',t('提取信息'),()=>{
        const parsed=spokenFields(text.value)
        const labels={grind:grindText,rpm:rpmText,taste:value=>tastes()[value],speed:value=>speeds()[value],roast:value=>roastLabels()[value]}
        const candidates=Object.keys(fields).filter(key=>parsed[key] && !protectedFields.has(fields[key]) && (key!=='rpm' || !rpm.parentElement.hidden))
        apply.hidden=!candidates.length
        message.textContent=candidates.length?'':t('请手动核对本杯读数。')
        apply.textContent=join([t('确认'),...candidates.map(key=>labels[key](parsed[key]))])
        apply.onclick=()=>{
          if (!current() || apply.hidden) return
          for (const key of candidates) {
            fields[key].value=parsed[key]
            extracted.add(fields[key])
          }
          refresh()
          panel.remember()
          apply.hidden=true
        }
      })
      const apply=action(tools,'apply','',()=>{})
      apply.hidden=true
      text.oninput=()=>{
        apply.hidden=true
        for (const input of extracted) input.value=''
        extracted.clear()
        refresh()
      }
      function saveFeedback(quickSave=false) {
        if (!current()) return
        if (rpm.value && !rpm.parentElement.hidden && !validRpm(rpm.value)) return ui.error(panel,Error(t('请手动核对本杯读数。')))
        if (!audience.value || source && !selected.value) return ui.error(panel,Error(t('记录已更新，请重新打开。')))
        const changed=selected.value && selected.value!==note.millKey
        const values={...note,drinker:audience.value,grind:actual.value,rpm:rpm.parentElement.hidden?'':rpm.value,
          roast:roast.value,taste:taste.input.value,speed:speed.input.value,text:text.value,next:next.value,
          bag:bag.value,excluded:excluded.value,flavors:flavorField.value,rating:rating.value}
        if (compared.value!==JSON.stringify([note.comparedTo,note.result])) {
          const [key,feedback]=JSON.parse(compared.value)
          const original=sourceOf(key)
          if (!original || JSON.stringify(log.read(original.record))!==JSON.stringify(original.note)) return ui.error(panel,Error(t('记录已更新，请重新打开。')))
          values.result=feedback
          values.comparedTo=feedback?key:''
        }
        if (changed) {
          Object.assign(values,millIdentity(mills.find(item=>item.key===selected.value)))
          delete values.plannedGrind
          delete values.plannedRpm
        }
        if (values.drinker!==personOf(note) || changed || values.bag!==(note.bag || '') || values.excluded) {
          values.result=values.comparedTo=values.planFrom=''
        }
        try {
          const stored=log.save(record,values,note)
          panel.discard()
          status()
          ui.notice(stored?t('已保存到本机。'):t('仅本次打开有效。'))
          if (quickSave) show('review',record.id,limit,comparison)
          else open('prepare')
        } catch (error) { ui.error(panel,error) }
      }
      action(left,'saveFeedback',t('保存本机补记'),()=>saveFeedback(),'emphasis')
      action(left,'prepareNext',t('下杯计划'),()=>open('prepare'))
    }
    function retry() {
      action(right,'reload',t('重新读取'),()=>show(tab,id,limit,comparison))
    }
    if (tab==='grinders') return grinders()
    if (tab==='prepare') prepare()
    if (tab==='memory') profile()
    message.textContent=t('读取中…')
    dialHistory(gateway,log,state,{workflow,id,limit,signal,latest:tab==='review',listOnly:tab==='memory',group:tab==='memory',recorder:ui.recorder}).then(history=>{
      if (!current() || !history) return
      index=history
      analytics.disabled=!index.rows.length
      message.textContent=history.error?.message || ''
      if (tab==='memory' && history.series.length) return trends(history)
      if (tab==='memory' || !history.current) {
        if (tab==='review') left.remove()
        if (history.error) retry()
        else append('p',person.id==='guest'?t('为常客添加饮用者，可单独对照口味。'):t('暂无同条件记录，请选一杯核对。'),right)
        return list(right,history)
      }
      if (comparison && history[comparison]) history.reference=history[comparison]
      if (tab==='review') user.value=personOf(history.current.note)
      evidence(history)
      if (tab==='review') feedback(history)
      if (history.more) action(right,'more',t('下一页'),()=>show(tab,tab==='review'?history.current.record.id:'',limit+100))
    }).catch(error=>{
      if (!current()) return
      message.textContent=error.message
      retry()
    })
  }
  return show
}
