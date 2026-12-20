import test from 'node:test'
import assert from 'node:assert/strict'
import { Demo } from '../src/demo.js'
import { tastingLog } from '../src/espresso.js'
import { dialMemory, plannedMill, snapshot, shotKey } from '../src/memory.js'
import { readPreferences } from '../src/preferences.js'
import { exportDial, previewDial } from '../src/dial-transfer.js'

function disk() {
  const items=new Map()
  return {get length(){return items.size},key:i=>[...items.keys()][i],getItem:key=>items.get(key) ?? null,
    setItem:(key,value)=>items.set(key,value),removeItem:key=>items.delete(key)}
}
const note='trace-pro:shot-note:'
const memory='trace-pro:dial:v1'
test('plan origin, feedback and comparison survive export and a clean import',()=>{
  const store=disk(),target=disk(),source=new Demo(()=>{}).shots[0]
  const mem=dialMemory({},store)
  mem.saveMill({...data.mills[0],id:''})
  mem.plan(source.workflow,'4.1','900',source)
  const anchor=shotKey(source)
  const values={flavors:'sweet rich',taste:'repeat',planFrom:anchor,comparedTo:anchor,result:'better'}
  store.setItem(note+'later',JSON.stringify({timestamp:'2026-01-01T00:00:00Z',values}))
  previewDial(target,exportDial(store)).apply()
  assert.deepEqual(tastingLog({},target).read({id:'later',timestamp:'2026-01-01T00:00:00Z'}),values)
  const restored=dialMemory({},target).current()
  assert.equal(snapshot({...restored,mill:plannedMill(source.workflow,restored)}).planFrom,anchor)
  assert.equal(previewDial(target,exportDial(target)).changes,0)
  const invalid=JSON.parse(exportDial(store))
  invalid.memory.people[0].plans[0].from='missing timestamp'
  assert.throws(()=>previewDial(disk(),JSON.stringify(invalid)),/备份格式/)
})
const data={selected:'self',people:[{id:'self',millId:'one',bag:'Costa',cadence:'daily'},{id:'guest'}],
  mills:[{id:'one',key:'ultra',name:'Ultra',burr:'98LS',direction:'smaller',kind:'variable',zero:'',step:'0.1',setting:'4.2',rpm:'900'}]}

function linkedMemory(store) {
  store.setItem(memory,JSON.stringify(data))
  const mem=dialMemory({},store)
  const source=new Demo(()=>{}).shots[0]
  mem.preferences({bag:'Costa',goal:'sweet',goalMode:'paused',cadence:'daily'})
  mem.plan(source.workflow,'4.1','900',source)
  return {source,mem}
}

test('v0.104.2 can read shared fields and backups while new data survives import and restart',()=>{
  const store=disk(),restored=disk()
  const {source}=linkedMemory(store)
  const later={id:'next',timestamp:'2026-02-01T00:00:00Z'}
  const values={taste:'repeat',rating:'4',flavors:'sweet',planFrom:shotKey(source),comparedTo:shotKey(source),result:'better'}
  tastingLog({},store).save(later,values,{})
  const text=exportDial(store)
  const file=JSON.parse(text)
  for (const base of [JSON.parse(store.getItem(memory)),file.memory]) {
    assert.equal(base.people[0].goal,'sweet')
    assert.equal('goalMode' in base.people[0],false)
    assert.deepEqual(Object.keys(base.people[0].plans[0]).sort(),['key','rpm','setting'])
  }
  assert.deepEqual(file.notes[0].values,{taste:'repeat'})
  assert.deepEqual(JSON.parse(store.getItem(note+later.id)).values,{taste:'repeat'})
  previewDial(restored,text).apply()
  for (const target of [store,restored]) {
    const state=dialMemory({},target).current()
    assert.equal(state.person.goalMode,'paused')
    assert.equal(plannedMill(source.workflow,state).planFrom,shotKey(source))
    assert.deepEqual(tastingLog({},target).read(later),values)
    assert.equal(previewDial(target,text).changes,0)
  }
  file.notes[0].feedback.grind='5.1'
  assert.throws(()=>previewDial(disk(),JSON.stringify(file)),/备份格式/)
})

test('legacy plan and goal changes invalidate linked details independently',()=>{
  const store=disk()
  const {source}=linkedMemory(store)
  const state=()=>dialMemory({},store).current()
  const legacy=JSON.parse(store.getItem(memory))
  legacy.people[0].plans[0].setting='4.0'
  store.setItem(memory,JSON.stringify(legacy))
  assert.equal(state().person.goalMode,'paused')
  assert.equal(plannedMill(source.workflow,state()).setting,'4.0')
  assert.equal(plannedMill(source.workflow,state()).planFrom,undefined)
  legacy.people[0].goal='fruity'
  store.setItem(memory,JSON.stringify(legacy))
  assert.equal(state().person.goalMode,undefined)
  assert.equal(state().person.goal,'fruity')
})

test('import preserves local goals and never attaches a pause or reference from a conflicting profile',()=>{
  const source=disk(),target=disk()
  const {source:shot}=linkedMemory(source)
  target.setItem(memory,JSON.stringify(data))
  const local=dialMemory({},target)
  local.preferences({bag:'Costa',goal:'bright',cadence:'daily'})
  local.plan(shot.workflow,'4.0','900')
  const preview=previewDial(target,exportDial(source))
  assert.ok(preview.conflicts>0)
  preview.apply()
  const state=dialMemory({},target).current()
  assert.equal(state.person.goal,'bright')
  assert.equal(state.person.goalMode,undefined)
  assert.equal(plannedMill(shot.workflow,state).planFrom,undefined)
})

test('feedback with no legacy fields survives a backup and a second import',()=>{
  const store=disk(),target=disk()
  const shot={id:'taste',timestamp:'2026-12-01T00:00:00Z'}
  const values={flavors:'sweet',rating:'3'}
  assert.equal(tastingLog({},store).save(shot,values,{}),true)
  const text=exportDial(store)
  previewDial(target,text).apply()
  const log=tastingLog({},target)
  assert.deepEqual(log.read(shot),values)
  assert.equal(previewDial(target,text).changes,0)
  log.save(shot,{},values)
  assert.equal(target.length,0)
})

test('alpha.1 inline plans and paused goals migrate on opening and on backup import',()=>{
  const store=disk(),other=disk()
  const {source,mem}=linkedMemory(disk())
  const original={...data,people:mem.current().people}
  store.setItem(memory,JSON.stringify(original))
  const file=JSON.stringify({format:'trace-pro-dial',version:1,source:'trace-pro',memory:original,notes:[]})
  previewDial(other,file).apply()
  for (const target of [store,other]) {
    const state=dialMemory({},target).current()
    assert.equal(state.person.goalMode,'paused')
    assert.equal(plannedMill(source.workflow,state).planFrom,shotKey(source))
    assert.doesNotMatch(target.getItem(memory),/"goalMode"|"from"/)
  }
})

test('a competing plan completion invalidates both the memory editor and pending import',()=>{
  const store=disk()
  const {mem,source}=linkedMemory(store)
  const preview=previewDial(store,backup())
  const person=mem.current().person
  dialMemory({},store).consume({drinker:person.id,planKey:person.plans[0].key,planFrom:shotKey(source),plannedGrind:'4.1',millKind:'variable',plannedRpm:'900'})
  assert.throws(()=>preview.apply(),/记录已更新/)
  assert.throws(()=>mem.selectPerson('guest'),/记录已更新/)
  assert.equal(plannedMill(source.workflow,dialMemory({},store).current()).planFrom,undefined)
})

test('reading an alpha.1 comparison keeps the verdict with its anchor on rollback',()=>{
  const store=disk()
  const record={id:'trial',timestamp:'2026-12-18T01:00:00Z'}
  const values={taste:'ok',result:'better',comparedTo:shotKey({id:'favorite',timestamp:'2026-12-16T01:00:00Z'}),rating:'3'}
  const key=note+record.id
  const inline=JSON.stringify({timestamp:record.timestamp,values})
  store.setItem(key,inline)
  const log=tastingLog({},store)
  assert.deepEqual(log.read({...record,timestamp:'2026-11-01'}),{})
  assert.equal(store.getItem(key),inline)
  assert.deepEqual(log.read(record),values)
  assert.deepEqual(JSON.parse(store.getItem(key)).values,{taste:'ok'})
  assert.deepEqual(tastingLog({},store).read(record),values)
  const old={taste:'ok',result:'better'}
  log.save(record,old,values)
  assert.deepEqual(log.read(record),old)
  assert.deepEqual(JSON.parse(store.getItem(key)).values,old)
})

test('a failed alpha.1 note migration leaves the full saved note readable',()=>{
  const store=disk()
  const record={id:'trial',timestamp:'2026-12-18T01:00:00Z'}
  const values={taste:'ok',result:'better',comparedTo:shotKey({id:'favorite',timestamp:'2026-12-16T01:00:00Z'}),rating:'3'}
  const raw=JSON.stringify({timestamp:record.timestamp,values})
  store.setItem(note+record.id,raw)
  store.setItem=()=>{throw Error('quota')}
  assert.deepEqual(tastingLog({},store).read(record),values)
  assert.equal(store.getItem(note+record.id),raw)
})

test('an explicit backup also migrates unvisited alpha.1 comparisons and keeps the standalone copy intact',()=>{
  const store=disk()
  const record={id:'older',timestamp:'2026-12-18T01:00:00Z'}
  const values={taste:'ok',result:'same',comparedTo:shotKey({id:'favorite',timestamp:'2026-12-16T01:00:00Z'})}
  const inline=JSON.stringify({timestamp:record.timestamp,values})
  const standalone='trace-pro-ai:shot-note:older'
  store.setItem(standalone,inline)
  store.setItem(note+record.id,inline)
  exportDial(store,'trace-pro-ai')
  assert.equal(store.getItem(standalone),inline)
  const backup=JSON.parse(exportDial(store))
  assert.equal(backup.notes[0].feedback.result,'same')
  assert.deepEqual(JSON.parse(store.getItem(note+record.id)).values,{taste:'ok'})
  assert.deepEqual(tastingLog({},store).read(record),values)
})

test('a failed multi-key dial write restores the previous plan and keeps a temporary copy',()=>{
  const store=disk()
  const {source,mem}=linkedMemory(store)
  const previous=exportDial(store)
  const set=store.setItem
  let count=0
  store.setItem=(key,value)=>{
    if (++count===2) throw Error('quota')
    set(key,value)
  }
  mem.plan(source.workflow,'3.9','900',source)
  assert.equal(mem.temporaryData().people[0].plans[0].setting,'3.9')
  assert.equal(exportDial(store),previous)
  const target=disk()
  const apply=target.setItem
  count=0
  target.setItem=(key,value)=>{
    if (++count===2) throw Error('quota')
    apply(key,value)
  }
  assert.throws(()=>previewDial(target,previous).apply(),/存储空间/)
  assert.equal(target.length,0)
})
function backup() {
  const source=disk()
  source.setItem('trace-pro-ai:dial:v1',JSON.stringify(data))
  for (const id of ['a','b']) source.setItem('trace-pro-ai:shot-note:'+id,JSON.stringify({timestamp:'2026-01-01T00:00:00Z',values:{text:'good',taste:'repeat'}}))
  source.setItem('trace-pro-ai:history-cleanup','private')
  source.setItem('trace-pro-ai:preferences:unified','private')
  source.setItem('trace-pro-ai:service','private')
  return exportDial(source,'trace-pro-ai')
}

test('existing preferences keep a quiet home page and new installations show the launcher',()=>{
  const store=disk()
  assert.equal(readPreferences('unified',store).dialHome,true)
  store.setItem('trace-pro:preferences:unified','{}')
  assert.equal(readPreferences('unified',store).dialHome,false)
})

test('first launch recognizes existing Trace Pro data and keeps the original launcher default',()=>{
  for (const key of ['library','best','shot-note:example','theme:unified']) {
    const store=disk()
    store.setItem('trace-pro:'+key,'existing')
    assert.equal(readPreferences('unified',store).dialHome,false)
    store.removeItem('trace-pro:'+key)
    assert.equal(readPreferences('unified',store).dialHome,false)
  }
  const store=disk()
  store.setItem('trace-pro-ai:library','standalone')
  assert.equal(readPreferences('unified',store).dialHome,true)
  store.setItem('trace-pro:library','created after install')
  assert.equal(readPreferences('unified',store).dialHome,true)
})

test('import is explicit, preserves existing notes and does not duplicate mills or people',()=>{
  const store=disk()
  const encoded=backup()
  assert.doesNotMatch(encoded,/private/)
  const original=JSON.stringify({timestamp:'2026-01-01T00:00:00Z',values:{text:'great'}})
  store.setItem(note+'a',original)
  const preview=previewDial(store,encoded)
  assert.equal(store.length,1)
  assert.equal(preview.conflicts,1)
  preview.apply()
  assert.equal(store.getItem(note+'a'),original)
  assert.equal(JSON.parse(store.getItem(note+'b')).values.taste,'repeat')
  previewDial(store,encoded).apply()
  assert.deepEqual(JSON.parse(store.getItem(memory)),data)
  assert.equal(previewDial(store,exportDial(store)).changes,0)
})

test('an old-version taste edit keeps the whole local note when restoring a newer backup',()=>{
  const store=disk()
  const record={id:'trial',timestamp:'2026-12-18T01:00:00Z'}
  const comparedTo=shotKey({id:'favorite',timestamp:'2026-12-16T01:00:00Z'})
  const values={taste:'ok',rating:'3',flavors:'sweet',comparedTo,result:'better'}
  const log=tastingLog({},store)
  log.save(record,values,{})
  const file=exportDial(store)
  const saveLegacy=taste=>store.setItem(note+record.id,JSON.stringify({timestamp:record.timestamp,values:{taste}}))
  saveLegacy('adjust')
  const preview=previewDial(store,file)
  assert.equal(preview.conflicts,1)
  assert.equal(preview.changes,0)
  preview.apply()
  assert.deepEqual(log.read(record),{taste:'adjust'})
  saveLegacy('ok')
  const compatible=previewDial(store,file)
  assert.equal(compatible.conflicts,0)
  assert.equal(compatible.changes,1)
  compatible.apply()
  assert.deepEqual(log.read(record),values)
})

test('a preparation note accepts compatible feedback only at the same timestamp',()=>{
  const store=disk()
  const timestamp='2026-01-01T00:00:00Z'
  const values={drinker:'self',millKey:'ultra',plannedGrind:'4.2'}
  store.setItem(note+'a',JSON.stringify({timestamp,values}))
  store.setItem(note+'b',JSON.stringify({timestamp:'2025-01-01T00:00:00Z',values}))
  const encoded=backup()
  const preview=previewDial(store,encoded)
  assert.equal(preview.conflicts,1)
  preview.apply()
  assert.deepEqual(JSON.parse(store.getItem(note+'a')).values,{...values,text:'good',taste:'repeat'})
  assert.deepEqual(JSON.parse(store.getItem(note+'b')).values,values)
  assert.equal(previewDial(store,encoded).changes,0)
})

for (const source of ['trace-pro','trace-pro-ai']) test(source+' export normalizes old note values and preserves recognized feedback',()=>{
  const store=disk()
  const prefix=source+':shot-note:'
  const timestamp='2026-12-01T08:00:00Z'
  const original={taste:'repeat',legacyMood:'happy',text:'  cocoa  '}
  store.setItem(prefix+'a',JSON.stringify({timestamp,values:original}))
  store.setItem(prefix+'b',JSON.stringify({timestamp,values:{grind:' 4.1 '}}))
  store.setItem(prefix+'bad',JSON.stringify({timestamp:'broken',values:{taste:'ok'}}))
  const backup=JSON.parse(exportDial(store,source))
  assert.deepEqual(backup.notes,[{id:'a',timestamp,values:{taste:'repeat',text:'cocoa'}},{id:'b',timestamp,values:{grind:'4.1'}}])
  assert.equal(previewDial(disk(),JSON.stringify(backup)).changes,2)
  backup.notes[0].values=original
  assert.throws(()=>previewDial(disk(),JSON.stringify(backup)),/备份格式/)
})

test('an invalid local dial record is distinguished from an invalid backup and can be explicitly replaced',()=>{
  const store=disk()
  store.setItem(memory,'{bad')
  assert.throws(()=>previewDial(store,backup()),/本机调豆数据/)
  assert.throws(()=>previewDial(store,'{}'),/备份格式/)
  const preview=previewDial(store,backup(),{replaceDamaged:true})
  assert.equal(store.getItem(memory),'{bad')
  preview.apply()
  assert.deepEqual(JSON.parse(store.getItem(memory)),data)
})

test('a damaged extension preserves the readable profile and exposes both raw values for recovery',()=>{
  const store=disk()
  const {source}=linkedMemory(store)
  const details='trace-pro:dial:details:v1'
  const raw=store.getItem(memory)
  store.setItem(details,'{bad')
  const state=dialMemory({},store).current()
  assert.equal(state.temporary,true)
  assert.equal(state.mill.name,'Ultra')
  assert.equal(plannedMill(source.workflow,state).setting,'4.1')
  assert.equal(plannedMill(source.workflow,state).planFrom,undefined)
  assert.throws(()=>previewDial(store,backup()),error=>{
    assert.deepEqual(JSON.parse(error.damaged),{memory:raw,details:'{bad'})
    return true
  })
  const incoming=JSON.parse(backup())
  incoming.memory.people[0].goal='other'
  const restore=previewDial(store,JSON.stringify(incoming),{replaceDamaged:true})
  assert.ok(restore.conflicts>0)
  assert.equal(store.getItem(details),'{bad')
  restore.apply()
  assert.equal(store.getItem(memory),raw)
  assert.equal(store.getItem(details),null)
})

test('direct export upgrades the alpha.1 profile even when the home shortcut is hidden',()=>{
  const store=disk()
  const {source,mem}=linkedMemory(disk())
  store.setItem(memory,JSON.stringify({...data,people:mem.current().people}))
  const backup=JSON.parse(exportDial(store))
  assert.equal(backup.details[0].plans[0].from,shotKey(source))
  assert.doesNotMatch(store.getItem(memory),/"goalMode"|"from"/)
  assert.equal(dialMemory({},store).current().person.goalMode,'paused')
})

test('plan overflow is counted separately from conflicts',()=>{
  const store=disk()
  const local=structuredClone(data)
  const plan=i=>({key:JSON.stringify(['recipe','ultra',null,String(i)]),setting:'4.0',rpm:'900'})
  local.people[0].plans=Array.from({length:60},(_,i)=>plan(i))
  store.setItem(memory,JSON.stringify(local))
  const incoming=JSON.parse(backup())
  incoming.memory.people[0].plans=[plan(60)]
  const preview=previewDial(store,JSON.stringify(incoming))
  assert.equal(preview.skippedPlans,1)
  assert.equal(preview.conflicts,0)
})

test('malformed, stale and quota-failed imports keep local data intact',()=>{
  const store=disk()
  const encoded=backup()
  assert.throws(()=>previewDial(store,encoded.replace('variable','other')))
  const preview=previewDial(store,encoded)
  store.setItem(note+'b','newer')
  assert.throws(()=>preview.apply())
  assert.equal(store.length,1)
  store.removeItem(note+'b')
  const set=store.setItem
  store.setItem=(key,value)=>{if (key===note+'b') throw Error('full'); set(key,value)}
  assert.throws(()=>previewDial(store,encoded).apply())
  assert.equal(store.length,0)
})

test('the same plan survives the standalone format, with local plans taking priority after edits',()=>{
  const source=disk()
  const memoryState=dialMemory({},source)
  const workflow=new Demo(()=>{}).workflow
  memoryState.addPerson('Jo')
  memoryState.saveMill({...data.mills[0],id:''})
  memoryState.preferences({bag:'Costa',goal:'sweet',cadence:'testing'})
  memoryState.plan(workflow,'4.1','900')
  const backup=exportDial(source).replace('"source":"trace-pro"','"source":"trace-pro-ai"')
  const target=disk()
  previewDial(target,backup).apply()
  const migrated=dialMemory({},target)
  assert.equal(migrated.current().person.name,'Jo')
  assert.equal(plannedMill(workflow,migrated.current()).setting,'4.1')
  migrated.plan(workflow,'4.0','900')
  const repeated=previewDial(target,backup)
  assert.equal(repeated.conflicts,1)
  assert.equal(repeated.changes,0)
  repeated.apply()
  assert.equal(plannedMill(workflow,dialMemory({},target).current()).setting,'4.0')
})
