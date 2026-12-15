import test from 'node:test'
import assert from 'node:assert/strict'
import { Gateway } from '../src/gateway.js'
import { patchOf, planOf } from '../src/recipe.js'
import { Recorder, recordedPoints, summary } from '../src/session.js'
import * as graph from '../src/graph.js'

function connected(state='espresso') {
  const host = new Gateway('http://localhost', () => {})
  Object.assign(host, {online:true, state, machineTime:performance.now(), machineId:'machine-a', info:{serialNumber:'A'}})
  return host
}

test('stop remains available for stalled or reconnecting snapshots and a pending start', async () => {
  for (const mode of ['stale','retry','starting','cleaning','descaling','steamRinse','airPurge']) {
    const host = connected()
    if (mode === 'stale') host.machineTime -= 3500
    else if (mode === 'retry') host.forgetMachine()
    else if (mode === 'starting') Object.assign(host,{state:'idle',pending:'start'})
    else host.state = mode
    const writes = []
    host.request = async (path,method) => {
      if (method === 'PUT') writes.push(path)
      if (path === 'machine/info') return {serialNumber:'A'}
    }
    assert.ok(host.canStop, mode)
    await host.stop()
    await assert.rejects(host.stop())
    assert.deepEqual(writes,['machine/state/idle'])
  }
})

test('a replacement machine never receives a stale stop request', async () => {
  const host = connected()
  host.forgetMachine()
  const writes = []
  host.request = async (path,method) => {
    if (method === 'PUT') writes.push(path)
    return {serialNumber:'B'}
  }
  await assert.rejects(host.stop())
  assert.deepEqual(writes,[])
  assert.equal(host.canStop,true)
})

test('a missing history target leaves current yield intact while explicit zero turns it off', () => {
  const current = {profile:{steps:[]},context:{targetYield:36,targetDoseWeight:18}}
  const past = planOf({profile:current.profile})
  assert.deepEqual(patchOf(current,past),{})
  past.weight = 0
  assert.deepEqual(patchOf(current,past),{context:{targetYield:0}})
})

test('validation and superseded writes are distinct from uncertain writes', async t => {
  const host = connected('idle')
  host.loadWorkflow = () => {}
  for (const status of [400,409,503]) {
    const fn = t.mock.method(globalThis,'fetch',async () => new Response('{}',{status}))
    const error = await host.writeWorkflow({}).catch(e=>e)
    assert.equal(error.status,status)
    assert.equal(Boolean(error.writeUnconfirmed),status === 503)
    fn.mock.restore()
  }
})

const stamp = index => new Date(1700000000000 + index*100).toISOString()
function samples(weights) {
  return weights.map((weight,i)=>({
    machine:{state:{state:'espresso',substate:i<50?'preinfusion':'pouring'},timestamp:stamp(i),profileFrame:i<50?0:1},
    scale:weight == null ? null : {timestamp:stamp(i),weight}
  }))
}

const readings = fn => Array.from({length:150},(_,i)=>fn(i) + Math.max(0,i-50)*.4)
const stats = weights => summary(recordedPoints({measurements:samples(weights)}))

test('replace a cup before flow, including a lighter, heavier or late cup, and recover from one missing reading', () => {
  for (const cup of [80,120,200,-100]) {
    const weights = readings(i=>i<20?120:i<25?0:cup)
    weights[40] = null
    const result = stats(weights)
    assert.equal(result.first,5.1)
    assert.equal(result.netWeight.toFixed(1),'39.6')
    assert.equal(result.average.toFixed(2),'4.04')
  }
  assert.equal(stats(readings(i=>i<5?0:300)).first,5.1)
})

test('a mid-flow cup change or lost baseline never reports gross mass as net yield', () => {
  for (const change of [100,-100]) {
    const weights = readings(i=>i<80?0:change)
    const result = stats(weights)
    assert.equal(result.first,5.1)
    assert.equal(result.netWeight,null)
    assert.equal(result.average,null)
    assert.ok(result.issue)
    assert.equal(summary(recordedPoints({measurements:samples(weights)}),39.6).netWeight,39.6)
  }
  assert.equal(stats([120,121,122,123]).netWeight,null)
})

test('stable post-stop drips update net mass without changing shot time or overriding a saved yield', () => {
  const recorder = new Recorder()
  for (const {machine,scale} of samples(readings(()=>120))) recorder.receive(machine,null,scale)
  recorder.shotId='shot'
  recorder.receive({state:{state:'idle'},timestamp:stamp(150)},null,null)
  for(let i=150;i<=169;i++) recorder.settle({weight:160.4,timestamp:stamp(i)})
  assert.equal(recorder.finalMass.toFixed(1),'40.4')
  assert.equal(recorder.points.at(-1).time,14.9)
  recorder.saved({id:'shot',annotations:{actualYield:40.6}})
  recorder.settle({weight:167,timestamp:stamp(170)})
  assert.equal(recorder.finalMass,40.6)
})

test('overlapping 44px handles select the nearest center', () => {
  const nodes = [[115,212],[130,204]].map(([x,y])=>({getBoundingClientRect:()=>({left:x-22,top:y-22,width:44,height:44})}))
  assert.equal(graph.nearestNode(nodes,115,212),0)
  assert.equal(graph.nearestNode(nodes,128,207),1)
})


test('Decaid backup round-trips bookmarks and rejects malformed values before replacing them', async () => {
  const { saveBookmarks, loadBookmarks } = await import('../src/preferences.js')
  let saved
  const host = {request:async (path,method,value)=>{
    assert.equal(path,'store/trace-pro/bookmarks')
    if (method === 'POST') saved = structuredClone(value)
    return saved
  }}
  const data = {library:{pins:[{id:'lever',title:'Lever'},null,null,null,null],stars:['lever'],recent:[]},best:[['bean','shot']]}
  await saveBookmarks(host,data)
  assert.deepEqual(await loadBookmarks(host),data)
  saved.best = [['bean',{}]]
  await assert.rejects(loadBookmarks(host))
  await assert.rejects(saveBookmarks({...host,demo:true},data))
})

test('late callbacks from disconnected sockets cannot acknowledge a stop', async t => {
  const host = connected()
  t.mock.property(globalThis,'WebSocket',class { close() {} })
  host.subscribe('machine','machine/snapshot')
  const socket = host.links.get('machine').socket
  host.disconnect()
  host.pending = 'stop'
  socket.onmessage({data:JSON.stringify({state:{state:'idle'},timestamp:stamp(1)})})
  assert.equal(host.pending,'stop')
})

test('a transient shot read failure retries once and loads only the requested shot', async t => {
  const host = connected('idle')
  const events = []
  let reads = 0
  host.notify = kind=>events.push(kind)
  host.request = async () => {
    if (++reads === 1) throw Error('unavailable')
    return {id:'one'}
  }
  t.mock.timers.enable({apis:['setTimeout']})
  host.loadRecord(host.epoch,'one')
  t.mock.timers.tick(480)
  await Promise.resolve()
  t.mock.timers.tick(1250)
  await Promise.resolve()
  assert.deepEqual(events,['saved'])
})


test('stop confirmation waits for a subsequent idle snapshot and reports the finalize reason', async t => {
  const host = connected()
  const events = []
  host.notify = event => events.push(event)
  t.mock.property(globalThis,'WebSocket',class { close() {} })
  host.subscribe('machine','machine/snapshot')
  const frame = state => host.links.get('machine').socket.onmessage({data:JSON.stringify({state:{state},timestamp:stamp(1)})})
  host.request = async () => frame('idle')
  await host.stop()
  assert.equal(events.includes('stopped'),false)
  frame('idle')
  assert.equal(events.filter(event=>event === 'stopped').length,1)
  assert.equal(host.canStop,false)
  host.disconnect()
  const recorder = new Recorder()
  recorder.shotEvent({decision:{kind:'finalize',reason:'stoppingBackstop'}})
  assert.equal(recorder.reason,'stoppingBackstop')
})

test('a cup lift after the first drop leaves comparison cells blank even when the saved yield is zero', () => {
  const record = recordedPoints({measurements:samples(readings(i=>i<70?120:220))})
  const result = summary(record,0)
  assert.equal(result.issue,'changed')
  assert.equal(result.netWeight,null)
})


test('settling timeout only supplies a fallback until the matching saved reason arrives', () => {
  for (const reason of ['targetWeight','apiStop']) {
    const recorder = new Recorder()
    recorder.reset(null,'cup')
    recorder.points = [{time:1,weight:30}]
    const finalize = {shotId:'cup',decision:{kind:'finalize',reason:'stoppingBackstop'}}
    recorder.shotEvent({shotId:'cup',decision:{kind:'stop',reason}})
    recorder.shotEvent(finalize)
    assert.equal(recorder.reason,reason)
    recorder.reason = ''
    recorder.shotEvent(finalize)
    assert.equal(recorder.reason,'stoppingBackstop')
    recorder.saved({id:'cup',stopReason:reason})
    recorder.shotEvent(finalize)
    assert.equal(recorder.reason,reason)
  }
})
