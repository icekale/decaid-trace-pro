import { test } from 'node:test'
import assert from 'node:assert/strict'
import { analyze } from '../src/analysis.js'
import { brewFacts, grindChange, compareContext, roastLevel, tastingLog, confirmedFeedback } from '../src/espresso.js'
import { spokenFields } from '../src/dictation.js'
import { Demo } from '../src/demo.js'

const step = (pump,goal,seconds,limit=0,transition='fast')=>({
  name:'',pump,[pump]:String(goal),seconds,limiter:{value:limit},temperature:90,sensor:'coffee',transition
})
const fill = (seconds,pressure=4)=>({...step('flow',8,seconds),exit:{type:'pressure',condition:'over',value:pressure}})
function italian(legacy=false) {
  const soak = legacy ? [fill(8)] : [fill(2),fill(6)]
  return [...soak,step('pressure',9,3),step('pressure',9,32,4.5)]
}
function decline(bar=6,end=4,limit=4) {
  return [fill(2),fill(18),step('pressure',bar,3),step('pressure',bar,bar===6?13:7,limit),step('pressure',end,30,limit,'smooth')]
}
function adaptive() {
  return [step('flow',8,5),fill(12,3),{...step('pressure',3,12),exit:{type:'flow',condition:'under',value:3}},step('pressure',.1,6),
    {...step('pressure',11,6,3.5,'smooth'),exit:{type:'pressure',condition:'over',value:7.7}},
    {...step('flow',1.5,0,8.6),exit:{type:'pressure',condition:'over',value:0}},step('flow',3.5,60,8.6,'smooth')]
}
function sample(steps,spans) {
  const measurements = []
  for (const [phase,seconds,target,source=phase] of spans) {
    const pump = steps[source].pump
    for (let i=0;i<seconds*4;i++) {
      const time = measurements.length/4
      const timestamp = new Date(1700000000000+1000*time).toISOString()
      measurements.push({machine:{timestamp,state:{state:'espresso',substate:time<2?'preinfusion':'pouring'},profileFrame:phase,
        targetPressure:pump==='pressure'?target:-1,targetFlow:pump==='flow'?target:-1,pressure:pump==='pressure'?target:6,
        flow:pump==='flow'?target:2,mixTemperature:94,targetMixTemperature:93,groupTemperature:90,targetGroupTemperature:91},
        scale:{timestamp,weightFlow:time<4?0:1.2,weight:Math.max(0,time-4)*1.2}})
    }
  }
  const context = {beanBatchId:'batch',grinderId:'grinder',grinderBurrs:'flat',targetDoseWeight:18,grinderSetting:'14.30',targetYield:35}
  return {id:'s',timestamp:'2026-01-01',workflow:{profile:{title:'Any name',beverage_type:'espresso',steps},context},measurements,stopReason:'targetWeight'}
}
const classic = ()=>sample(italian(),[[0,2,8],[1,2,8],[2,3,9],[3,9,9]])

test('demo includes the selected temperature sensor and setpoint in a review',()=>{
  const shot=analyze(new Demo(()=>{}).shots[0])
  const window=brewFacts(shot).windows[0]
  assert.equal(window.sensor,'coffee')
  assert.equal(window.targetTemp,93)
  assert.ok(Math.abs(window.temperature-93)<.4)
})

test('classic uses real pressure hold, scale flow and group sensor, without inventing a decline',()=>{
  const facts = brewFacts(analyze(classic()))
  assert.equal(facts.family,'classic')
  assert.equal(facts.duration,15.75)
  assert.equal(facts.first+facts.output,facts.duration)
  assert.equal(facts.stop,'targetWeight')
  assert.equal(facts.phaseStart,7)
  assert.equal(facts.windows[0].from,8)
  assert.equal(facts.windows[0].to,11)
  assert.equal(facts.windows[0].pressure,9)
  assert.equal(facts.windows[0].inlet,2)
  assert.equal(facts.windows[0].outlet,1.2)
  assert.equal(facts.windows[0].sensor,'coffee')
  assert.equal(facts.windows[0].temperature,90)
  assert.equal(facts.windows[0].targetTemp,91)
  assert.equal(facts.decline,null)
  const old = sample(italian(true),[[0,4,8],[1,3,9],[2,5,9]])
  old.workflow.profile.steps.at(-1).sensor='water'
  old.workflow.profile.steps[0].flow=4.5
  assert.equal(brewFacts(analyze(old)).windows[0].temperature,94)
  assert.equal(brewFacts(analyze(old)).family,'classic')
})

test('gentle and best overall use the observed decline, not a transient dip or nominal endpoint',()=>{
  const record = sample(decline(),[[0,2,8],[1,4,8],[2,3,6],[3,10,6]])
  record.measurements.at(-8).machine.pressure=3.8
  const gentle = brewFacts(analyze(record))
  assert.equal(gentle.family,'gentle')
  assert.equal(gentle.decline,null)
  assert.equal(gentle.phaseStart,9)
  const early = sample([fill(20),...decline().slice(2)],[[0,3,4],[1,3,6],[2,13,6]])
  early.workflow.profile.steps[0].flow=4
  assert.equal(brewFacts(analyze(early)).family,'gentle')
  const overall = sample(decline(8.4,6,3.5),[[0,2,8],[1,2,8],[2,3,8.4],[3,7,8.4],[4,6,8]])
  overall.measurements.at(-1).machine.pressure=7.9
  const facts = brewFacts(analyze(overall))
  assert.equal(facts.family,'overall')
  assert.equal(facts.decline.start,14)
  assert.equal(facts.decline.seconds,5.75)
  assert.equal(facts.decline.target,8)
  assert.equal(facts.decline.pressure,7.9)
  assert.equal(facts.windows.at(-1).from,15)
  overall.workflow.profile.title='Best overall pressure profile'
  overall.workflow.profile.steps[4].pressure=7
  assert.equal(brewFacts(analyze(overall)).family,null)
})

test('adaptive v3 aligns the post-pressurization inlet target, including collapsed legacy frames',()=>{
  for (const legacy of [false,true]) {
    const spans = legacy ? [[0,2,8],[1,5,3,2],[2,6,.2,3],[3,4,8,4],[4,8,1.7,6]] :
      [[0,2,8],[1,2,8],[2,5,3],[3,6,.2],[4,4,8],[6,8,1.7]]
    const record = sample(adaptive(),spans)
    const shot = analyze(record)
    const facts = brewFacts(shot)
    assert.equal(facts.family,'adaptive')
    assert.equal(facts.inferred,legacy)
    assert.equal(facts.phaseStart,legacy ? 17 : 19)
    assert.equal(facts.transition.inlet,2)
    assert.equal(facts.transition.target,1.7)
    assert.equal(facts.windows.at(-1).from,facts.phaseStart+2)
    assert.equal(facts.windows.at(-1).to,facts.phaseStart+5)
    assert.equal(shot.points.at(-1).target,1.7)
    assert.equal(shot.points.at(-1).phase,6)
    assert.equal(record.measurements.at(-1).machine.profileFrame,legacy ? 4 : 6)
    record.workflow.profile.title='Adaptive v3'
    record.workflow.profile.steps[4].exit.value=8.8
    assert.equal(brewFacts(analyze(record)).family,null)
  }
})

test('a legacy v3 with the zero-duration stage omitted keeps the two distinct fill stages',()=>{
  const record=sample(adaptive(),[[0,2,8],[1,2,8],[2,5,3],[3,6,.18],[4,4,8],[5,8,1.7,6]])
  const inferred=brewFacts(analyze(record))
  assert.equal(inferred.inferred,true)
  assert.equal(inferred.phaseStart,19)
  assert.equal(inferred.transition.target,1.7)
  for (const m of record.measurements.slice(-32)) m.machine.targetFlow=-1
  const uncertain=brewFacts(analyze(record))
  assert.equal(uncertain.phaseStart,null)
  assert.equal(uncertain.transition,null)
})

test('a skipped preinfusion needs corroborated targets and an observed, continuous hold',()=>{
  const record=sample(italian(true),[[0,3,9,1],[1,12,9,2]])
  record.workflow.profile.steps[0].flow=4.5
  for (const [i,m] of record.measurements.slice(0,12).entries()) m.machine.targetPressure=Math.min(9,i+1)
  const facts=brewFacts(analyze(record))
  assert.equal(facts.inferred,true)
  assert.equal(facts.phaseStart,3)
  for (const m of record.measurements.slice(12)) m.machine.targetPressure=3
  assert.equal(brewFacts(analyze(record)).phaseStart,null)
})

test('remaps only consistent legacy signals and rejects contradictory, incomplete or interrupted stages',()=>{
  const legacy = sample(decline(),[[0,4,8],[1,3,6,2],[2,13,6,3],[3,8,5,4]])
  assert.equal(brewFacts(analyze(legacy)).decline.start,20)
  assert.equal(brewFacts(analyze(legacy)).inferred,true)
  const missing = sample(italian(true),[[0,3,9,1],[1,12,9,2]])
  assert.equal(brewFacts(analyze(missing)).conflict,true)
  assert.equal(brewFacts(analyze(missing)).phaseStart,null)
  const faulty = classic()
  for (const {machine} of faulty.measurements.slice(-30)) Object.assign(machine,{targetPressure:-1,targetFlow:2})
  assert.equal(brewFacts(analyze(faulty)).phaseStart,null)
  const gaps = classic()
  gaps.measurements.splice(36,7)
  const interrupted = brewFacts(analyze(gaps))
  assert.equal(interrupted.usable,false)
  assert.ok(!interrupted.windows.some(w=>w.from<9&&w.to>10))
  const failed = classic()
  failed.stopReason='error'
  assert.equal(brewFacts(analyze(failed)).usable,false)
  failed.stopReason='targetWeight'
  failed.workflow.profile.beverage_type='cleaning'
  assert.equal(brewFacts(analyze(failed)).usable,false)
  const short = classic()
  short.measurements=short.measurements.slice(20)
  assert.equal(brewFacts(analyze(short)).usable,false)
  assert.equal(brewFacts(analyze({})).duration,null)
})

test('scale loss and frozen samples keep the independent measurements',()=>{
  const row = classic()
  for (const m of row.measurements) m.scale=null
  const facts=brewFacts(analyze(row))
  assert.equal(facts.windows[0].outlet,null)
  assert.equal(facts.windows[0].pressure,9)
  assert.equal(facts.first,null)
  assert.equal(facts.output,null)
  const stuck=classic()
  for (const m of stuck.measurements.slice(32)) m.scale=stuck.measurements[31].scale
  assert.equal(brewFacts(analyze(stuck)).windows[0].outlet,null)
})

test('comparable shots need a real batch or a matching explicit bag, profile and known mill direction',()=>{
  const a = analyze(classic()), b = analyze(classic())
  const logA = {grind:'4.20',rpm:'800',direction:'smaller'}
  const logB = {...logA,grind:'4.10'}
  assert.equal(compareContext(a,b,logA,logB).sameBatch,true)
  assert.equal(grindChange(a,b,logA,logB),'finer')
  assert.equal(grindChange(b,a,logB,logA),'coarser')
  assert.equal(grindChange(a,b,logA,{...logB,rpm:''}),null)
  b.plan.context.beanBatchId=null
  a.plan.context.beanBatchId=null
  assert.equal(compareContext(a,b,logA,logB).sameBatch,false)
  assert.equal(compareContext(a,b,{bag:'July'},{bag:'July'}).sameBatch,true)
  b.plan.profile.steps.at(-1).temperature=92
  assert.equal(compareContext(a,b).sameRecipe,false)
  b.plan.profile.steps.at(-1).temperature=90
  b.plan.profile.target_volume_count_start=3
  assert.equal(compareContext(a,b).sameRecipe,false)
  b.plan.profile.target_volume_count_start=undefined
  b.plan.weight=45
  assert.equal(compareContext(a,b).sameRecipe,false)
  b.plan.weight=a.plan.weight
  b.record.workflow.context.targetWaterVolume=42
  assert.equal(compareContext(a,b).sameRecipe,false)
  b.record.workflow.context.targetWaterVolume=undefined
  b.plan.dose=17.5
  assert.equal(compareContext(a,b).sameRecipe,false)
  assert.equal(roastLevel('medium-light'),'medium-light')
  assert.equal(roastLevel('中深烘焙'),'medium-dark')
  assert.equal(roastLevel('unreported'),'')
  assert.deepEqual(confirmedFeedback({bag:'private',mill:'private',text:'private',grind:'23.00',rpm:'880',taste:'ok',speed:'fast',roast:'medium'}),
    {grind:'23.00',rpm:880,taste:'ok',speed:'fast',roast:'medium'})
  assert.deepEqual(confirmedFeedback({grind:'private',rpm:'undocumented',taste:'private',speed:'private',roast:'private',direction:'private'}),{})
})

test('stock stages require consistent timing, conditional exits and inlet or pressure caps',()=>{
  const row=sample(adaptive(),[[0,2,8],[1,2,8],[2,5,3],[3,6,.18],[4,4,8],[6,8,1.7]])
  row.workflow.profile.steps[2].exit.condition='over'
  assert.equal(brewFacts(analyze(row)).family,null)
  const altered=sample(decline(8.4,6,3.5),[[0,2,8],[1,2,8],[2,3,8.4],[3,7,8.4],[4,6,8]])
  altered.workflow.profile.steps[4].seconds=5
  assert.equal(brewFacts(analyze(altered)).family,null)
  const custom=classic()
  custom.workflow.profile.steps.at(-1).exit={type:'flow',condition:'under',value:2}
  assert.equal(brewFacts(analyze(custom)).family,null)
})

test('a hole in scale coverage and a replacement cup cannot produce confident cup feedback',()=>{
  const row=classic()
  for (const m of row.measurements.slice(34,40)) m.scale=null
  assert.equal(brewFacts(analyze(row)).windows[0].outlet,null)
  const changed=classic()
  changed.annotations={actualYield:32}
  for (const m of changed.measurements.slice(-12)) m.scale.weight=0
  assert.equal(brewFacts(analyze(changed)).first,null)
  assert.equal(brewFacts(analyze(changed)).windows[0].outlet,null)
  const legacy=classic()
  for (const {machine} of legacy.measurements) {
    machine.targetGroupTemperature=-1
    machine.groupTemperature=0
  }
  const window=brewFacts(analyze(legacy)).windows[0]
  assert.equal(window.temperature,null)
  assert.equal(window.targetTemp,null)
})

test('unknown and malformed plans do not trigger stock advice or disrupt legacy analysis',()=>{
  const missing=classic()
  missing.workflow.profile.steps=null
  assert.equal(brewFacts(analyze(missing)).phaseStart,null)
  const malformed=classic()
  malformed.workflow.profile.steps[3]=null
  assert.equal(brewFacts(analyze(malformed)).family,null)
  const unknown=classic()
  unknown.workflow.profile.steps[1].pump='steam'
  assert.equal(brewFacts(analyze(unknown)).family,null)
  const wrong=classic()
  for (const {machine} of wrong.measurements.slice(28)) machine.targetPressure=4
  assert.equal(brewFacts(analyze(wrong)).phaseStart,null)
  const gap=classic()
  gap.measurements.splice(24,6)
  const partial=brewFacts(analyze(gap))
  assert.equal(partial.phaseStart,null)
  assert.equal(partial.usable,false)
})

test('local observations round-trip precisely, isolate sessions and detect competing writes',()=>{
  const storage=new Map()
  const disk={getItem:key=>storage.get(key),setItem:(key,value)=>storage.set(key,value),removeItem:key=>storage.delete(key)}
  const row=classic()
  const log=tastingLog({demo:false},disk)
  const other=tastingLog({demo:false},disk)
  const draft=log.read(row)
  log.save(row,{bag:'A',grind:'23.00',excluded:'failed'},draft)
  assert.equal(other.read(row).grind,'23.00')
  assert.equal(other.read(row).excluded,'failed')
  assert.throws(()=>other.save(row,{grind:'25'},draft))
  assert.deepEqual(log.read({...row,timestamp:'2026-01-02'}),{})
  const demo=tastingLog({demo:true},disk)
  assert.deepEqual(demo.read(row),{})
  demo.save(row,{grind:'1.20'},{})
  assert.equal(demo.read(row).grind,'1.20')
  log.remove(row.id)
  assert.deepEqual(log.read(row),{})
  assert.equal(storage.size,0)
})

test('spoken observations distinguish past, plans, uncertainty, roast names and a separate preference',()=>{
  const note = spokenFields('昨天刻度十七，这杯刻度二十三，八百转，中深烘焙。味道还行，流速稍微快了一点。下杯想试二十。')
  assert.equal(note.grind,'23')
  assert.equal(note.rpm,'800')
  assert.equal(note.speed,'fast')
  assert.equal(note.taste,'ok')
  assert.equal(note.roast,'medium-dark')
  assert.equal(spokenFields('研磨刻度四点一零，转速没动').grind,'4.10')
  for (const phrase of ['刻度可能是19','昨天刻度24','下杯调到24','刻度4.2，刻度4.3','刻度忘了','是不是要磨到19？','刻度21，记不清了']) {
    assert.equal(spokenFields(phrase).grind,undefined,phrase)
  }
  assert.equal(spokenFields('中度烘焙 V3，满意想复现').roast,undefined)
  assert.equal(spokenFields('满意，想复现').taste,undefined)
  assert.deepEqual(spokenFields('想复现，流速正好，入口醇厚'),{speed:'right'})
  assert.deepEqual(spokenFields('今天刻度十一，流速比昨天快'),{grind:'11',speed:'fast'})
  assert.equal(spokenFields('感觉不快，转速没动').rpm,undefined)
})

test('spoken readings keep traditional decimals and the final value of explicit corrections',()=>{
  assert.deepEqual(spokenFields('刻度四點三，八百轉'),{grind:'4.3',rpm:'800'})
  assert.deepEqual(spokenFields('刻度十二點五'),{grind:'12.5'})
  assert.deepEqual(spokenFields('研磨刻度二十三點零五'),{grind:'23.05'})
  for (const phrase of ['刻度12调到11','刻度12改成11','刻度由12调到11','刻度十二換成十一','刻度12，调回了11']) {
    assert.deepEqual(spokenFields(phrase),{grind:'11'},phrase)
  }
  assert.deepEqual(spokenFields('這杯刻度從4.20調到4.10，轉速從八百轉調到九百轉，還想調'),{grind:'4.10',rpm:'900',taste:'adjust'})
  assert.deepEqual(spokenFields('轉速兩千改成一千兩百，刻度十三調到十二又調回十三'),{grind:'13',rpm:'1200'})
  assert.deepEqual(spokenFields('刻度12调整到11，轉速九百轉調高到一千轉'),{grind:'11',rpm:'1000'})
  for (const phrase of ['刻度12改成','刻度12换成多少忘了','刻度12调到11或10','刻度十二調細一點','下次刻度12改成11',
    '轉速八百轉改成','轉速八百轉調高','转速900 rpm 改高一点','刻度12调到11？','刻度四點二改成四點一嗎']) {
    assert.deepEqual(spokenFields(phrase),{},phrase)
  }
})

test('dictation skips suggestions, negation and questions in both Chinese scripts',()=>{
  for (const phrase of [
    '建議刻度調到四點一','準備把刻度調到四點一','想讓刻度調到四點一','這杯刻度調到四點一會怎樣',
    '這杯刻度調到四點一會怎麼樣','別用刻度四點三','並非刻度四點三','應該刻度四點一','考慮試刻度四點三',
    '幾號刻度，是刻度四嗎','刻度12號','建议这杯刻度调到四点一','建議這杯刻度調到四點一',
    '是否要把刻度調到四點一','如果這杯刻度是四點三','計畫把轉速調到一千轉','別用九百轉',
    '建議用淺烘焙，刻度四點一','下一杯改成刻度十一，轉速八百轉','請把刻度調成四點三','下回用刻度四點三',
    '請問用刻度十二可以嗎','推薦刻度四點二','如果調到刻度十二呢','建议把转速提到八百转',
    '我想要刻度四点一','想提问，刻度四点二','要用刻度21','约刻度21','預計用刻度四點二','假設刻度四點三',
    '以後用刻度四點三','我會選刻度四點三','建議，今天用刻度四點一','我想問問，刻度四點二','试一下刻度四点二',
    '可以用刻度四点一','要把刻度調到四點一','提議先用刻度十二','應否用刻度十二','需要刻度四点一','这包豆昨天用刻度十二'
  ]) assert.deepEqual(spokenFields(phrase),{},phrase)
  assert.deepEqual(spokenFields('建議刻度四點三，實際用了刻度四點二，轉速九百轉'),{grind:'4.2',rpm:'900'})
  assert.deepEqual(spokenFields('上次是刻度四點三，現在刻度四點二'),{grind:'4.2'})
})

test('linked corrections use the last explicit setting and discard unresolved changes',()=>{
  for (const phrase of [
    '这杯刻度12，然后调到11','这杯刻度12，接着调到11','刻度12，后来改成11','刻度12，改11','刻度12往细调到11',
    '刻度12，然後往細調到11','刻度12後來又換成11','刻度12，之後改成十三，最後調回了十一','刻度12 调到 11',
    '刻度12，但是后来调成11','刻度12，然後我把它改到11','刻度12，後來調回11了','刻度十二，调细到十一'
  ]) assert.deepEqual(spokenFields(phrase),{grind:'11'},phrase)
  assert.deepEqual(spokenFields('刻度七點五，然後調到七點四零，轉速八百轉，接著改成九百轉'),{grind:'7.40',rpm:'900'})
  for (const phrase of ['刻度12，然后调到','刻度12，接着调细了一格','刻度12，後來改成多少忘了','刻度12，后来改成11还是10',
    '刻度12，然后调到11吗','刻度12，之后又改了','刻度12往细调了一点','轉速八百轉，接著改高了一百轉',
    '转速九百往细调到十一','刻度十二，调高到九百','刻度十二，往高调到九百转','刻度12，往细调1']) {
    assert.deepEqual(spokenFields(phrase),{},phrase)
  }
  assert.deepEqual(spokenFields('刻度12，后来转速改成900转'),{grind:'12',rpm:'900'})
  assert.deepEqual(spokenFields('刻度12，下一杯调到11'),{grind:'12'})
  assert.deepEqual(spokenFields('刻度12，后来温度调到93度，转速800'),{grind:'12',rpm:'800'})
  assert.deepEqual(spokenFields('转速九百，调细到十一'),{grind:'11'})
  assert.deepEqual(spokenFields('转速从八百转调高到了九百转，刻度从十调细到九'),{grind:'9',rpm:'900'})
  assert.deepEqual(spokenFields('转速九百，接着往低调到了八百转'),{rpm:'800'})
  assert.deepEqual(spokenFields('这杯刻度十二，转速八百转，味道还想再调一下'),{grind:'12',rpm:'800',taste:'adjust'})
  assert.deepEqual(spokenFields('昨天刻度十二，今天刻度十五，中途又調回十二，轉速八百'),{grind:'12',rpm:'800'})
  for (const phrase of ['刻度12，流速快了，后来调到11','刻度12，调整一阵后换成11','刻度12，然后改成11，或者10',
    '刻度12.3、12.5之间','刻度12，或者13','刻度12，后来又改过，记不清了','刻度12，疑似11',
    '刻度12，还是用11','刻度12，后来是11','刻度12，最后11','刻度12，可能十一','刻度12，然后变成11',
    '刻度12，中间磨细一格','刻度12，記不太清','刻度12，再往细磨一格','刻度12，后来磨细到11',
    '原本刻度十二，萃取之前调回十一']) {
    assert.equal(spokenFields(phrase).grind,undefined,phrase)
  }
})

test('only statements about the current shot can supply a dial or motor setting',()=>{
  for (const phrase of ['下一次刻度调到四点一','下一次刻度調到四點一','下一次用刻度四点一','下一回刻度四点一',
    '我会把刻度调到四点一','我會把刻度調到四點一','该把刻度调到四点一了','該把刻度調到四點一了',
    '应当把刻度调到四点一','得把刻度调到四点一','等会儿把刻度调到四点一','待會刻度調到四點一',
    '回头把刻度调到四点一','最好用刻度四点一','若刻度调到四点一','目标刻度四点一','明早刻度四点一',
    '后天刻度四点一','下一回，轉速九百轉','回頭，刻度四點二，九百轉','目標轉速八百轉','下次再用刻度十一',
    '酌情把刻度调到十二','能否用十，甚至刻度十一','例如转速九百转','某款磨豆机推荐的刻度十二',
    '目标是刻度四点一，转速900','下一个杯子刻度四点一，转速900']) {
    assert.deepEqual(spokenFields(phrase),{},phrase)
  }
  assert.deepEqual(spokenFields('今天刻度十二，八百转，下一次刻度十一，转速九百'),{grind:'12',rpm:'800'})
  assert.deepEqual(spokenFields('上一次刻度十二，這杯刻度十三，轉速八百轉，流速有點兒快'),{grind:'13',rpm:'800',speed:'fast'})
  assert.deepEqual(spokenFields('下一回转速八百，这杯用的是刻度四点二零，转速九百'),{grind:'4.20',rpm:'900'})
  assert.deepEqual(spokenFields('我的研磨刻度是12，磨豆机转速900转'),{grind:'12',rpm:'900'})
  assert.deepEqual(spokenFields('这杯刻度4.20，九百转每分钟，味道还行'),{grind:'4.20',rpm:'900',taste:'ok'})
  assert.deepEqual(spokenFields('目标水温93，刻度十二，转速八百转'),{grind:'12',rpm:'800'})
  assert.deepEqual(spokenFields('上一次刻度十二，剛才刻度十一，轉速八百'),{grind:'11',rpm:'800'})
})

test('a later unlabelled reading invalidates an earlier setting independently of the correction verb',()=>{
  for (const suffix of ['后来用了11','後來用了11','最后用的是11','最后定在11','后来设成11','实际是11',
    '更正为11','后面用11','接下来11','后来变到11','最终用了11','后来拧到11','实际上是十一点五',
    '纠正一下，是十一','应该是十一才对','后来用了11流速偏慢','實際用了十一，轉速八百轉',
    '其实到了11啊','后面用了十一磨的','后来重新设在11才是','不是这个数，是11呀']) {
    assert.equal(spokenFields('刻度12，'+suffix).grind,undefined,suffix)
  }
  assert.deepEqual(spokenFields('刻度12，转速800，后来用了11'),{})
  assert.deepEqual(spokenFields('刻度12，转速800，刻度后来设成11'),{rpm:'800'})
  assert.deepEqual(spokenFields('刻度4.20，转速八百，后来调到4.10'),{})
  assert.deepEqual(spokenFields('刻度12，转速800，后来调到11'),{})
  assert.deepEqual(spokenFields('刻度12，转速800，后来调高到900'),{grind:'12',rpm:'900'})
  assert.deepEqual(spokenFields('刻度12，转速800，后来调到900转'),{grind:'12',rpm:'900'})
  assert.deepEqual(spokenFields('转速800，后来调到900'),{rpm:'900'})
  assert.deepEqual(spokenFields('刻度12，后来温度93，压力8.4，18克粉，萃取28秒，液重34克，转速八百转'),{grind:'12',rpm:'800'})
  assert.deepEqual(spokenFields('刻度12，转速800，水温调到93，进水是2.1，杯流1.6，时间28'),{grind:'12',rpm:'800'})
  assert.deepEqual(spokenFields('这次刻度十二，九百转，压力从八点四降到六，粉量18g，34秒，36克，流速快了一点'),
    {grind:'12',rpm:'900',speed:'fast'})
  assert.deepEqual(spokenFields('刻度十二，转速八百，口感一般般'),{grind:'12',rpm:'800',taste:'ok'})
  assert.equal(spokenFields('刻度十二，流速快了所以最后用了十一').grind,undefined)
  assert.equal(spokenFields('刻度12，流速快了之后才改到11').grind,undefined)
  assert.deepEqual(spokenFields('刻度12，转速800，流速快了就加了一百转'),{grind:'12',speed:'fast'})
  assert.deepEqual(spokenFields('刻度12，转速800，研磨度调细了一格'),{rpm:'800'})
  assert.deepEqual(spokenFields('刻度12，转速800，调整了压力到8.4bar'),{grind:'12',rpm:'800'})
  assert.deepEqual(spokenFields('刻度12，转速800，中度烘焙V3，口感还行，再来一杯'),{grind:'12',rpm:'800',taste:'ok'})
  assert.deepEqual(spokenFields('刻度12，后来调到了11，转速八百转'),{grind:'11',rpm:'800'})
})

test('a second RPM or a relative speed change invalidates only the previous RPM',()=>{
  for (const phrase of ['转速800，然后900转','转速800，后来900转','转速八百，最后用了九百转','转速八百，提高了一百转',
    '轉速八百，後來九百轉','转速800，后来用900转','八百转，后来九百转','转速800，后来是900转',
    '转速800，最后900rpm','这杯八百转，最后用了九百转','转速800，900转','转速八百，提高了100 RPM',
    '转速800，后来900转每分钟','转速八百，后来九百','转速八百，降了一百转，感觉流速稍快',
    '转速800，转速提高了一百转','转速八百，转速最后定在九百','转速800，转速加了100rpm']) {
    const result=spokenFields('刻度四点一零，'+phrase)
    assert.equal(result.rpm,undefined,phrase)
    if (phrase!=='转速八百，后来九百') assert.equal(result.grind,'4.10',phrase)
  }
  assert.deepEqual(spokenFields('转速800，刻度十二，最终用的900转'),{grind:'12'})
  assert.deepEqual(spokenFields('转速800，刻度十二，明天用900转'),{grind:'12',rpm:'800'})
  assert.deepEqual(spokenFields('刻度十二，转速八百转，后来改到九百转'),{grind:'12',rpm:'900'})
  assert.deepEqual(spokenFields('今天刻度12，800转，昨天是900转，明早准备加100转'),{grind:'12',rpm:'800'})
})

test('a digit at the start of a word is not a standalone grinder reading',()=>{
  for (const phrase of ['这杯刻度一样','这杯刻度一直是12','这杯刻度一开始是12','这杯刻度两次都是12',
    '這杯刻度一樣','刻度一模一样','刻度一共调了三次','刻度一会儿再记','刻度十几','刻度二十多','刻度12左右',
    '转速一样','轉速一開始是800','刻度一点也没动','研磨细了两格','转速提高了一百转','刻度十几转速八九百左右']) {
    assert.deepEqual(spokenFields(phrase),{},phrase)
  }
  assert.deepEqual(spokenFields('这杯刻度一样，转速800'),{rpm:'800'})
  assert.deepEqual(spokenFields('刻度一，转速两千转'),{grind:'1',rpm:'2000'})
  assert.deepEqual(spokenFields('今天刻度十二转速九百味道还行流速偏快'),{grind:'12',rpm:'900',taste:'ok',speed:'fast'})
  assert.deepEqual(spokenFields('這杯刻度十三轉速八百中深烘焙流速偏慢'),{grind:'13',rpm:'800',roast:'medium-dark',speed:'slow'})
  assert.deepEqual(spokenFields('這杯刻度十三轉速八百轉淺中烘焙'),{grind:'13',rpm:'800'})
  assert.deepEqual(spokenFields('研磨刻度4.20，转速900，一直没调过'),{grind:'4.20',rpm:'900'})
})

test('custom roast names and ranges never match an isolated suffix of the label',()=>{
  for (const name of ['浅中烘焙','淺中烘焙','深中烘焙','浅到中烘','淺至中度烘焙','中浅到中深烘焙','中偏深烘焙',
    '極深烘焙','中度烘焙或者浅烘焙','超浅烘','浅烘到中烘','very dark roast']) {
    assert.equal(roastLevel(name),'',name)
    assert.equal(spokenFields('这杯'+name).roast,undefined,name)
  }
  assert.deepEqual(spokenFields('這杯淺中烘焙，刻度十二，八百轉'),{grind:'12',rpm:'800'})
  assert.deepEqual(spokenFields('这包豆子是中浅烘焙，刻度十二'),{roast:'medium-light',grind:'12'})
})

test('five roast levels round-trip without leaking free text or treating profile names as roast observations',()=>{
  const levels={
    light:['light','Light roast','浅烘','浅度烘焙','淺烘焙'],
    'medium-light':['medium-light','Medium light roast','中浅烘','中淺烘焙'],
    medium:['medium','medium roast','中烘','中度烘焙'],
    'medium-dark':['medium-dark','medium-dark roast','中深烘焙'],
    dark:['dark','dark roast','深烘','深度烘焙']
  }
  for (const [roast,labels] of Object.entries(levels)) {
    assert.deepEqual(confirmedFeedback({roast}),{roast})
    for (const label of labels) {
      assert.equal(roastLevel(label),roast,label)
      if (/烘|roast/.test(label)) assert.equal(spokenFields('这杯'+label).roast,roast,label)
    }
  }
  assert.deepEqual(confirmedFeedback({roast:'personal blend'}),{})
  for (const phrase of ['淺烘焙或深烘焙','中度烘焙 V3','自適應淺烘焙曲線','極深烘焙','very dark roast']) {
    assert.equal(spokenFields(phrase).roast,undefined,phrase)
  }
})
