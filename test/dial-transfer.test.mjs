import test from 'node:test'
import assert from 'node:assert/strict'
import { Demo } from '../src/demo.js'
import { dialMemory, plannedMill } from '../src/memory.js'
import { readPreferences } from '../src/preferences.js'
import { exportDial, previewDial } from '../src/dial-transfer.js'

function disk() {
  const items=new Map()
  return {get length(){return items.size},key:i=>[...items.keys()][i],getItem:key=>items.get(key) ?? null,
    setItem:(key,value)=>items.set(key,value),removeItem:key=>items.delete(key)}
}
const note='trace-pro:shot-note:'
const memory='trace-pro:dial:v1'
const data={selected:'self',people:[{id:'self',millId:'one',bag:'Costa',cadence:'daily'},{id:'guest'}],
  mills:[{id:'one',key:'ultra',name:'Ultra',burr:'98LS',direction:'smaller',kind:'variable',zero:'',step:'0.1',setting:'4.2',rpm:'900'}]}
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
