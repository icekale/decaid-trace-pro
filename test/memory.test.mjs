import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Demo } from '../src/demo.js'
import { analyze } from '../src/analysis.js'
import { brewFacts, tastingLog } from '../src/espresso.js'
import { dialMemory, nextSetting, plannedMill, snapshot, sameSetup, recommendation, dialHistory, eligible, matchKey, shotKey } from '../src/memory.js'
import { dialAdvice, dialSummary, adjustment } from '../src/dial-insights.js'

function storage() {
  const items=new Map()
  return {getItem:key=>items.get(key),setItem:(key,value)=>items.set(key,value),removeItem:key=>items.delete(key)}
}
const ultra={name:'Ultra',burr:'98LS',zero:'1',kind:'variable',setting:'4.20',step:'0.10',rpm:'900',direction:'smaller'}

test('grinders keep precise scales, independent selections, calibration epochs and anonymous guest notes',()=>{
  const disk=storage()
  const memory=dialMemory({},disk)
  const mill=memory.saveMill(ultra)
  assert.equal(nextSetting(mill,'finer'),'4.10')
  assert.equal(nextSetting({...mill,setting:'21',step:'1'},'finer'),'20')
  assert.equal(nextSetting({...mill,setting:'0.1',step:'0.1'},'finer'),'0.0')
  assert.equal(nextSetting({...mill,setting:'4B'},'finer'),null)
  assert.equal(nextSetting({...mill,direction:'larger'},'finer'),'4.30')
  const hand=memory.saveMill({...ultra,name:'Hand',kind:'hand',setting:'2.4'})
  assert.equal(hand.rpm,'')
  memory.selectMill(mill.id)
  memory.selectPerson('guest')
  memory.selectMill(hand.id)
  const wife=memory.addPerson('B')
  assert.equal(memory.current().person.id,wife.id)
  memory.selectPerson('self')
  assert.equal(memory.current().mill.setting,'4.20')
  const updated=memory.saveMill({...mill,setting:'4.10'})
  assert.equal(updated.key,mill.key)
  const changed=memory.saveMill({...updated,zero:'2'})
  assert.notEqual(changed.key,mill.key)
  assert.notEqual(memory.saveMill({...changed,zero:'1'}).key,mill.key)
  assert.equal(dialMemory({},disk).current().mill.setting,'4.10')
  assert.equal(dialMemory({demo:true},disk).current().mill,undefined)
  assert.throws(()=>memory.saveMill({...changed,step:'-1'}))
  assert.throws(()=>memory.saveMill({...changed,rpm:'0'}))
})

test('planned settings never masquerade as actual settings and frozen profiles survive changes',()=>{
  const mem=dialMemory({demo:true})
  const mill=mem.saveMill(ultra)
  const row=new Demo(()=>{}).shots[0]
  const log=tastingLog({demo:true})
  const plan=snapshot(mem.current())
  log.save(row,plan,{})
  assert.equal(log.read(row).grind,undefined)
  assert.equal(log.read(row).rpm,undefined)
  assert.equal(log.read(row).plannedGrind,'4.20')
  mem.saveMill({...mill,burr:'other',setting:'24'})
  assert.equal(log.read(row).millKey,mill.key)
  assert.equal(log.read(row).plannedRpm,'900')
  assert.ok(!sameSetup(row,plan,row,snapshot(mem.current())))
  assert.ok(!sameSetup(row,plan,row,{...plan,drinker:'guest'}))
  assert.ok(!sameSetup(row,plan,row,{...plan,bag:'other',millKey:'else'}))
  const other=structuredClone(row)
  other.workflow.context.beanBatchId='x'
  assert.ok(!sameSetup(row,plan,other,plan))
  other.workflow=structuredClone(row.workflow)
  other.workflow.profile.steps[0].temperature++
  assert.ok(!sameSetup(row,plan,other,plan))
  assert.notEqual(matchKey(row,plan),matchKey(other,plan))
})

test('cross-day history favors confirmed happy shots, skips changed scales, crossed setups and future shots',async()=>{
  const demo=new Demo(()=>{})
  demo.online=true
  const log=tastingLog(demo)
  const mem=dialMemory(demo)
  mem.saveMill(ultra)
  const state=mem.current()
  const base={...snapshot(state),grind:'4.20',rpm:'900',taste:'repeat'}
  const source=demo.shots[0]
  demo.shots=[]
  function add(id,values,patch=()=>{}) {
    const row=structuredClone(source)
    row.id=id
    row.timestamp=new Date(Date.parse(source.timestamp)-demo.shots.length*86400000).toISOString()
    patch(row)
    demo.shots.push(row)
    log.save(row,{...base,...values},{})
  }
  add('latest',{taste:'ok',next:'try again'})
  add('guest',{drinker:'guest'})
  add('different',{millKey:'old'})
  add('failed',{excluded:'failed'})
  add('bad',{},shot=>{for (const m of shot.measurements.slice(-40)) m.scale.weight=0})
  add('previous',{taste:'ok'})
  add('favorite',{})
  add('old',{})
  const load=async(id='')=>dialHistory(demo,log,state,{workflow:source.workflow,id,signal:new AbortController().signal})
  const result=await load()
  assert.equal(result.current.record.id,'latest')
  assert.equal(result.reference.record.id,'favorite')
  assert.equal(result.previous.record.id,'previous')
  assert.equal(result.rows.some(row=>row.record.id==='guest'),false)
  assert.equal((await load('favorite')).reference.record.id,'old')
  const latest=demo.shots[0]
  log.save(latest,{...base,excluded:'failed'},log.read(latest))
  assert.equal((await load()).current.record.id,'previous')
  const interrupted=await dialHistory(demo,log,state,{workflow:source.workflow,latest:true,signal:new AbortController().signal})
  assert.equal(interrupted.current.record.id,'latest')
  mem.preferences({cadence:'testing',goal:'sweet',bag:''})
  const consecutive=await dialHistory(demo,log,mem.current(),{workflow:source.workflow,signal:new AbortController().signal})
  assert.equal(consecutive.reference.record.id,'favorite')
  log.save(latest,{...base,taste:'ok'},log.read(latest))
  const testing=await dialHistory(demo,log,mem.current(),{workflow:source.workflow,signal:new AbortController().signal})
  assert.equal(testing.reference.record.id,'previous')
  const failed=await load('failed')
  assert.equal(failed.current.record.id,'failed')
  assert.equal(failed.reference,null)
  assert.ok(!eligible(brewFacts(analyze(demo.shots[4])),{}))
  const controller=new AbortController()
  controller.abort()
  assert.equal(await dialHistory(demo,log,state,{workflow:source.workflow,signal:controller.signal}),null)
})

test('a single fast shot or an unconfirmed RPM cannot justify a grind change',()=>{
  const record=new Demo(()=>{}).shots[0]
  const shot=analyze(record)
  const facts={...brewFacts(shot),family:'classic',stop:'targetWeight',phaseStart:7,duration:31,windows:[{pump:'pressure',phase:3,from:8,to:11,pressure:9,inlet:1.6,outlet:1.3,target:9,temperature:93}]}
  const note={drinker:'self',mill:'Ultra',millKey:'a',direction:'smaller',grind:'4.1',rpm:'900',taste:'repeat'}
  const ref={record,shot,facts,note}
  const current={record:{...record,id:'next',timestamp:new Date(Date.parse(record.timestamp)+60000).toISOString()},shot,facts:{...facts,duration:23,windows:[{...facts.windows[0],pressure:8.99,inlet:2.2,outlet:1.9}]},note:{...note,speed:'fast',taste:'adjust',grind:'4.2'}}
  assert.equal(recommendation(current,ref).setting,'4.1')
  const asGuest=row=>({...row,note:{...row.note,drinker:'guest'}})
  assert.ok(!recommendation(asGuest(current),asGuest(ref)).setting)
  assert.ok(!recommendation(current,null).setting)
  assert.ok(!recommendation(current,{...ref,record:current.record}).setting)
  assert.ok(!recommendation(current,{...ref,record:{...record,timestamp:'2100-01-01'}}).setting)
  for (const fields of [{rpm:''},{rpm:'1200'},{drinker:'guest'},{millKey:'b'},{excluded:'test'},{taste:'ok'},{grind:'4B'}]) {
    assert.ok(!recommendation({...current,note:{...current.note,...fields}},ref).setting)
  }
  assert.ok(!recommendation({...current,facts:{...current.facts,windows:[]}},ref).setting)
  assert.ok(!recommendation({...current,facts:{...current.facts,stop:'appStop'}},ref).setting)
  assert.ok(!recommendation({...current,facts:{...current.facts,windows:[{...current.facts.windows[0],nearLimit:true}]}},ref).setting)
})

test('plans follow the person, grinder, recipe and batch, including after a restart',()=>{
  const disk=storage()
  const mem=dialMemory({},disk)
  const mill=mem.saveMill(ultra)
  const {workflow}=new Demo(()=>{})
  mem.plan(workflow,'4.10','850')
  const restored=dialMemory({},disk)
  const planned=()=>plannedMill(workflow,restored.current())
  assert.equal(planned().setting,'4.10')
  restored.selectPerson('guest')
  restored.selectMill(mill.id)
  assert.equal(planned().setting,'4.20')
  restored.selectPerson('self')
  assert.equal(planned().rpm,'850')
  const other=structuredClone(workflow)
  other.context.beanBatchId='other'
  assert.equal(plannedMill(other,restored.current()).setting,'4.20')
  other.context.beanBatchId=workflow.context.beanBatchId
  other.profile.steps[0].temperature++
  assert.equal(plannedMill(other,restored.current()).rpm,'900')
  restored.saveMill({...mill,zero:'2'})
  assert.equal(planned().setting,'4.20')
  assert.throws(()=>mem.plan(workflow,'4.00','850'))
})

test('history lists metadata only and handles a failing index for an explicit shot',async()=>{
  const host=new Demo(()=>{})
  host.online=true
  const log=tastingLog(host)
  const state=dialMemory(host).current()
  const opts={workflow:host.workflow,signal:new AbortController().signal}
  const request=host.request.bind(host)
  let requests=0
  host.request=(path,...args)=>{requests++;return request(path,...args)}
  const page=await dialHistory(host,log,state,{...opts,listOnly:true,limit:1})
  assert.ok(page.more)
  assert.equal(requests,1)
  host.request=(path,...args)=>{
    if(path.startsWith('shots?')) throw Error('index offline')
    return request(path,...args)
  }
  const result=await dialHistory(host,log,state,{...opts,id:host.shots[0].id})
  assert.equal(result.current.record.id,host.shots[0].id)
  assert.match(result.error.message,/offline/)
  assert.equal(result.reference,null)
})

test('large discrepancy between saved yield and the last scale sample goes to review',()=>{
  const record=new Demo(()=>{}).shots[0]
  const settled=record.annotations.actualYield
  record.annotations.actualYield=settled+2.9
  assert.ok(eligible(brewFacts(analyze(record)),{}))
  record.annotations.actualYield=settled+9.1
  const facts=brewFacts(analyze(record))
  assert.equal(facts.scaleIssue,true)
  assert.equal(eligible(facts,{}),false)
  assert.equal(facts.weight,settled+9.1)
})

function coffeeWeek(){
  const base=new Demo(()=>{}).shots[0]
  const mill={...ultra,key:'ultra'}
  const series=[0,1,2].map(i=>{
    const record={...base,id:'day-'+i,timestamp:new Date(Date.parse(base.timestamp)-86400000*i).toISOString()}
    const shot=analyze(record)
    const window={pump:'pressure',phase:1,from:8,to:11,pressure:9,target:9,inlet:2-i*.2,outlet:1.8-i*.2,temperature:93}
    const facts={...brewFacts(shot),duration:24+i*2,output:18+i*2,family:'classic',phaseStart:7,stop:'targetWeight',windows:[window]}
    const note={millKey:mill.key,millKind:mill.kind,direction:'smaller',grind:'4.10',rpm:'900',taste:i?'repeat':'adjust',speed:i?'right':'fast',roast:'medium'}
    return {record,note,shot,facts}
  })
  return {mill,series,current:series[0],previous:series[1],reference:series[1]}
}

test('a one-step experiment needs three comparable shots and corroborating flow, pressure and taste',()=>{
  const h=coffeeWeek()
  assert.equal(dialAdvice(h,h.mill).setting,'4.00')
  assert.equal(dialAdvice(h,{...h.mill,key:'other'}).setting,undefined)
  assert.equal(dialAdvice({...h,series:h.series.slice(0,2)},h.mill).setting,undefined)
  for(const change of [
    h=>h.current.note.taste='repeat',h=>h.current.note.speed='slow',h=>h.previous.note.rpm='901',
    h=>h.previous.note.grind='4.2',h=>h.previous.note.roast='dark',h=>h.previous.note.excluded='failed',
    h=>h.previous.facts.windows[0].nearLimit=true,h=>h.previous.facts.windows[0].inlet=1,
    h=>h.previous.facts.windows[0].temperature=90,h=>h.previous.facts.windows[0].pump='flow',
    h=>h.previous.facts.windows[0].outlet=null,h=>h.previous.facts.windows[0].pressure=7,
    h=>h.previous.facts.stop='appStop',h=>h.previous.facts.dose=16,h=>h.previous.facts.output=10,
    h=>h.series[2].note.drinker='guest',h=>h.current.note.grind='4B',h=>h.series[2].record.timestamp=h.current.record.timestamp
  ]){
    const sample=coffeeWeek()
    change(sample)
    assert.equal(dialAdvice(sample,sample.mill).setting,undefined,String(change))
  }
  for(const row of h.series)row.note.direction='larger'
  assert.equal(dialAdvice(h,{...h.mill,direction:'larger'}).setting,'4.20')
})

test('adjustments follow the confirmed comparison even after a backfill, without sharing private labels',()=>{
  const h=coffeeWeek()
  const [current,previous,source]=h.series
  const note=current.note
  Object.assign(note,{text:'private',bag:'private',mill:'secret',flavors:'sweet thin private',plannedGrind:'4.1',plannedRpm:'900',result:'worse',comparedTo:shotKey(source.record)})
  source.note.grind='4.20'
  assert.equal(adjustment(current,previous),null)
  assert.equal(adjustment(current,source).move,'finer')
  assert.equal(dialAdvice(h,h.mill).setting,'4.20')
  const summary=dialSummary(h.series)
  assert.equal(summary.length,3)
  assert.deepEqual(summary[2].feedback.flavors,['sweet','thin'])
  assert.equal(summary[2].comparedTo,1)
  assert.doesNotMatch(JSON.stringify(summary),/private|secret|day-|measurements|serialNumber|timestamp|coffeeName/)
  note.rpm='1000'
  assert.equal(adjustment(current,source),null)
  note.rpm='900'
  source.note.excluded='failed'
  assert.equal(adjustment(current,source),null)
  assert.equal(dialSummary(h.series).length,2)
  assert.equal(dialSummary(h.series)[1].comparedTo,undefined)
})

test('fixed-speed grinders compare missing RPMs without bridging contradictory readings',()=>{
  const h=coffeeWeek()
  Object.assign(h.mill,{kind:'fixed',rpm:''})
  for (const {note} of h.series) {
    note.millKind='fixed'
    delete note.rpm
  }
  assert.deepEqual(dialAdvice(h,h.mill),{action:'finer',setting:'4.00',step:true})
  h.current.note.rpm='1400'
  assert.equal(dialAdvice(h,h.mill).setting,'4.00')
  h.series[2].note.rpm='1200'
  assert.equal(dialAdvice(h,h.mill).setting,undefined)
  h.series[2].note.rpm='1400'
  h.previous.note.grind='3.90'
  assert.equal(dialAdvice(h,h.mill).setting,'3.90')
  h.current.note.comparedTo=shotKey(h.previous.record)
  h.current.note.result='worse'
  assert.equal(adjustment(h.current,h.previous).move,'coarser')
  assert.equal(dialAdvice(h,h.mill).action,'restore')
  for (const rpm of ['1500','0','oops']) {
    h.previous.note.rpm=rpm
    assert.equal(adjustment(h.current,h.previous),null)
    assert.equal(dialAdvice(h,h.mill).setting,undefined)
  }
  h.previous.note.rpm='1400'
  h.previous.note.millKind='variable'
  assert.equal(adjustment(h.current,h.previous),null)
  assert.equal(recommendation(h.current,h.previous).setting,undefined)
})

test('only fixed and hand grinders accept missing actual speed even with a saved RPM',()=>{
  for (const kind of ['fixed','hand','variable']) {
    const h=coffeeWeek()
    h.mill.kind=kind
    for (const {note} of h.series) {
      note.millKind=kind
      note.plannedRpm='900'
      delete note.rpm
    }
    assert.equal(dialAdvice(h,h.mill).setting,kind==='variable'?undefined:'4.00')
    h.previous.note.grind='3.90'
    assert.equal(recommendation(h.current,h.previous).setting,kind==='variable'?undefined:'3.90')
  }
})

test('confirmed preferences take priority over reverting to an earlier favorite and noisy shots block trials',()=>{
  const h=coffeeWeek()
  h.previous.note.grind='4.00'
  Object.assign(h.current.note,{result:'better',comparedTo:shotKey(h.previous.record)})
  assert.equal(dialAdvice(h,h.mill).action,'keep')
  h.current.note.result='worse'
  h.previous.facts.windows[0].nearLimit=true
  assert.equal(dialAdvice(h,h.mill).setting,undefined)
  const missing=coffeeWeek()
  for (const row of missing.series) row.note.rpm='0'
  assert.equal(dialAdvice(missing,missing.mill).setting,undefined)
})

test('a cancelled plan returns to the grinder default and a late completion preserves a revised plan',()=>{
  const mem=dialMemory({demo:true})
  mem.saveMill(ultra)
  const source=new Demo(()=>{}).shots[0]
  const workflow=source.workflow
  mem.plan(workflow,'4.1','900',source)
  const current=()=>plannedMill(workflow,mem.current())
  const plan={...snapshot({...mem.current(),mill:current()}),planKey:mem.current().person.plans[0].key}
  mem.plan(workflow,'4.0','900',source)
  mem.consume(plan)
  assert.equal(current().planFrom,shotKey(source))
  mem.cancelPlan(workflow)
  assert.equal(current().setting,ultra.setting)
  assert.equal(current().planFrom,undefined)
})

test('an explicit comparison outside the index page is restored by exact timestamp and setup only',async()=>{
  const host=new Demo(()=>{})
  host.online=true
  const mem=dialMemory(host),log=tastingLog(host)
  mem.saveMill(ultra)
  const state=mem.current()
  const [latest,source]=host.shots
  source.workflow=structuredClone(latest.workflow)
  const note=snapshot(state)
  log.save(latest,{...note,planFrom:shotKey(source)},{})
  log.save(source,note,{})
  const opts={id:latest.id,limit:1,signal:new AbortController().signal}
  const h=await dialHistory(host,log,state,opts)
  assert.equal(h.baseline.record.id,source.id)
  assert.equal(h.rows.length,1)
  assert.equal(h.series.length,1)
  log.save(source,{...note,drinker:'guest'},note)
  assert.equal((await dialHistory(host,log,state,opts)).baseline,null)
  source.timestamp='2019-01-01T00:00:00Z'
  log.save(source,note,{})
  assert.equal((await dialHistory(host,log,state,opts)).baseline,null)
})

test('group history is bounded and skips guests, other machines, excluded shots and future records',async()=>{
  const host=new Demo(()=>{})
  host.online=true
  const log=tastingLog(host),mem=dialMemory(host),source=host.shots[0]
  mem.saveMill(ultra)
  const state=mem.current()
  host.shots=Array.from({length:24},(_,i)=>{
    const row=structuredClone(source)
    row.id='r'+i
    row.timestamp=new Date(Date.parse(source.timestamp)-i*60000).toISOString()
    row.workflow.machine={serialNumber:i===4?'other':'demo'}
    const note={...snapshot(state),grind:'4.20',rpm:'900',taste:i===18?'repeat':'ok'}
    if(i===2) note.drinker='guest'
    if(i===3) note.excluded='test'
    if(i===5) note.millKey='old'
    log.save(row,note,{})
    return row
  })
  const controller=new AbortController()
  let requests=0
  const request=host.request.bind(host)
  host.request=(path,...args)=>{if(path.startsWith('shots/')) requests++;return request(path,...args)}
  const h=await dialHistory(host,log,state,{id:'r1',signal:controller.signal,group:true})
  assert.equal(h.reference.record.id,'r18')
  assert.equal(h.previous.record.id,'r6')
  assert.deepEqual(h.series.slice(0,3).map(v=>v.record.id),['r1','r6','r7'])
  assert.ok(requests<=12)
  assert.ok(h.moreSeries)
  await h.moreSeries()
  assert.equal(h.series.length,19)
  assert.equal(new Set(h.series.map(row=>row.record.id)).size,19)
  assert.equal(h.moreSeries,null)
  assert.equal(h.series.at(-1).record.measurements,undefined)
  assert.equal(h.series.at(-1).shot,undefined)
})

test('group paging skips a deleted shot once, retries an outage and keeps the remaining order',async()=>{
  const host=new Demo(()=>{})
  host.online=true
  const log=tastingLog(host),mem=dialMemory(host)
  const source=host.shots[0]
  mem.saveMill(ultra)
  const state=mem.current()
  host.shots=Array.from({length:18},(_,i)=>{
    const row={...source,id:'r'+i,timestamp:new Date(Date.parse(source.timestamp)-i*60000).toISOString()}
    log.save(row,snapshot(state),{})
    return row
  })
  const counts=new Map()
  const request=host.request.bind(host)
  host.request=(path,...args)=>{
    counts.set(path,(counts.get(path) || 0)+1)
    if (path==='shots/r4' || path==='shots/r13') throw Object.assign(Error('gone'),{status:404})
    if (path==='shots/r15' && counts.get(path)===1) throw Object.assign(Error('offline'),{status:503})
    return request(path,...args)
  }
  const h=await dialHistory(host,log,state,{id:'r0',signal:new AbortController().signal,group:true})
  assert.equal(h.error,null)
  assert.equal(h.series.length,11)
  assert.equal(h.rows.find(row=>row.record.id==='r4').unavailable,true)
  await h.moreSeries()
  assert.equal(h.error.status,503)
  await h.moreSeries()
  assert.equal(h.error,null)
  assert.equal(h.moreSeries,null)
  assert.deepEqual(h.series.map(row=>row.record.id),host.shots.map(row=>row.id).filter(id=>!['r4','r13'].includes(id)))
  assert.equal(counts.get('shots/r4'),1)
  assert.equal(counts.get('shots/r13'),1)
  assert.equal(counts.get('shots/r15'),2)
})
