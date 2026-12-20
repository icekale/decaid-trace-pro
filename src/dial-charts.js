import { countLabel, t } from './i18n.js'
import { clamp, pretty, stageName } from './recipe.js'
import { seriesAt } from './analysis.js'
import { graph, timeline } from './reports.js'
import { adjustment, comparisonOf, drift, flavorLabels } from './dial-insights.js'
import { flavorKeys } from './espresso.js'
import { alignedWindows, nextSetting, readSetting, shotKey } from './memory.js'

const join=parts=>parts.filter(Boolean).join(' · ')
const seconds=n=>pretty(n)+' s'
const secRange=part=>pretty(part.from)+'–'+seconds(part.to)
const units={pressure:'bar',inlet:'mL/s',outlet:'g/s'}
const flows=()=>({pressure:t('压力')+' bar',inlet:t('进水')+' mL/s',outlet:t('杯流')+' g/s'})

export function grindScale(ui,container,mill,field,move) {
  const ruler=ui.append('div','',container,'grind-scale')
  ruler.setAttribute('aria-hidden','true')
  let drag
  const update=()=>{
    ruler.replaceChildren()
    ruler.hidden=nextSetting({...mill,setting:field.value},'coarser')==null && nextSetting({...mill,setting:field.value},'finer')==null
    if (ruler.hidden) return
    for (let i=-2;i<=2;i++) {
      let setting=field.value
      for (let j=0;j<Math.abs(i);j++) setting=nextSetting({...mill,setting},i<0?'finer':'coarser')
      const tick=ui.append('span',setting || '',ruler)
      if (i===0) tick.className='current'
    }
  }
  ruler.onpointerdown=event=>{
    if (!event.isPrimary || event.button!==0) return
    drag={x:event.clientX,id:event.pointerId,step:Math.max(24,ruler.clientWidth/5)}
    ruler.setPointerCapture(event.pointerId)
  }
  ruler.onpointermove=event=>{
    if (!drag || drag.id!==event.pointerId) return
    const delta=event.clientX-drag.x
    const steps=Math.trunc(delta/drag.step)
    for (let i=0;i<Math.abs(steps);i++) move(steps>0?'finer':'coarser')
    drag.x+=steps*drag.step
  }
  ruler.onlostpointercapture=ruler.onpointercancel=ruler.onpointerup=()=>{drag=null}
  return update
}

export function traceInspector(ui,parent,history,action,review) {
  const {current,reference}=history
  const {shot,facts}=current
  const {append,put}=ui
  const choices=append('div','',parent,'filters dial-channels')
  const phases=[]
  if (review && !facts.conflict) {
    for (const point of shot.points) {
      const previous=phases[phases.length-1]
      if (previous && !point.gap) previous.to=point.time
      if (point.gap || previous?.index!==point.phase) {
        const step=shot.plan.profile.steps[point.phase]
        const name=stageName(step,shot.plan.profile.beverage_type) || (step && (point.flow?t('控流段'):t('控压段'))) || ''
        phases.push({index:point.phase,from:point.time,to:point.time,name})
      }
    }
  }
  const enabled=new Set(Object.keys(flows()))
  let overlay=!!reference && review,marked=review,part=facts.windows[0]
  for (const [key,name] of Object.entries(flows())) {
    const control=action(choices,key,name,()=>{
      if (enabled.has(key)) {
        if (enabled.size===1) return
        enabled.delete(key)
      } else enabled.add(key)
      control.setAttribute('aria-pressed',enabled.has(key))
      show()
    })
    control.style.setProperty('--trace','var(--'+key+')')
    control.setAttribute('aria-pressed',true)
  }
  if (reference) {
    const toggle=action(choices,'overlay',t('虚线'),()=>{
      overlay=!overlay
      toggle.setAttribute('aria-pressed',overlay)
      show()
    })
    toggle.setAttribute('aria-pressed',overlay)
  }
  const inspect=append('div','',parent,'dial-plot')
  const readout=append('div','',parent,'dial-readout')
  const cells=[current,reference].filter(Boolean).map(()=>{
    const line=append('div','',readout)
    const values=Object.keys(flows()).map(key=>{
      const cell=append('span','',line)
      cell.style.color='var(--'+key+')'
      return [key,cell]
    })
    const stamp=append('strong','',line)
    line.prepend(stamp)
    return {line,stamp,values}
  })
  const target=append('small','',parent)
  const show=timeline(ui,inspect,t('拖动曲线查看本杯读数'),(canvas,time)=>{
    const shots=overlay?[shot,reference.shot]:[shot]
    const cursor=Math.min(time,Math.max(...shots.map(item=>item.stats.duration)))
    for (const [i,{line,stamp,values}] of cells.entries()) {
      line.hidden=!shots[i]
      if (line.hidden) continue
      const point=seriesAt(shots[i],cursor,false)
      put(stamp,(i?t('虚线')+' ':'')+(point?seconds(point.time):'—'))
      for (const [key,cell] of values) {
        put(cell,enabled.has(key) && point?.[key]!=null ? pretty(point[key])+' '+units[key] : '—')
      }
    }
    const point=seriesAt(shot,cursor,false)
    const water=shot.plan.profile.steps[point?.phase]?.sensor==='water'
    const temperature=water ? point?.temperature : point?.groupTemperature
    put(target,point ? join([point.target!=null && (point.flow?t('目标流量'):t('目标压力'))+' '+pretty(point.target)+(point.flow?' mL/s':' bar'),
      temperature>0 && (water?t('混水实测'):t('冲煮头实测'))+' '+pretty(temperature)+' °C']) : '')
    if (review && canvas.height!==480) canvas.height=480
    return graph(canvas,shots,'combined',null,cursor,{layers:[...enabled],window:marked && part,phases})
  })
  const windows=append('div','',parent,'filters dial-windows')
  const buttons=facts.windows.map((sample,i)=>{
    const label=sample.pump==='flow'?t('控流段'):facts.decline && sample.from>=facts.decline.start?t('降压'):t('控压段')
    return action(windows,'window-'+i,label+' '+secRange(sample),()=>{
      marked=sample!==part || !marked
      part=sample
      focus()
    })
  })
  const summary=append('small','',parent,'dial-window-summary')
  if (review) {
    const help=append('details','',parent)
    append('summary',t('压力和流量怎么看？'),help)
    if (reference) append('p',join([t('实线')+' '+t('本杯'),t('虚线')+' '+t('对照杯')]),help)
    append('p',t('控压时，机器会调整进水来跟随目标压力。杯流来自电子秤。'),help)
    append('p',t('控流时，先看进水是否跟上目标。压力接近上限时，进水可能低于目标。'),help)
  }
  function focus(){
    buttons.forEach((node,i)=>node.setAttribute('aria-pressed',marked && part===facts.windows[i]))
    summary.hidden=!marked || !part
    if (!summary.hidden) {
      const flow=part.pump==='flow'
      const sensor=part.sensor==='coffee'?t('冲煮头实测'):t('混水实测')
      summary.textContent=join([t('平均'),t('压力')+' '+pretty(part.pressure)+' bar',t('进水')+' '+pretty(part.inlet)+' mL/s',
        t('杯流')+' '+pretty(part.outlet)+' g/s',part.sensor && sensor+' '+pretty(part.temperature)+' °C',
        (flow?t('目标流量'):t('目标压力'))+' '+pretty(part.target)+(flow?' mL/s':' bar'),
        part.limit>0 && (flow?t('压力上限'):t('进水上限'))+' '+pretty(part.limit)+(flow?' bar':' mL/s'),part.nearLimit && t('接近上限')])
    }
    show(part?(part.from+part.to)/2:facts.first ?? 0)
  }
  focus()
}

export function timeBars(ui,parent,first,second) {
  const max=Math.max(first.duration,second.duration)
  const box=ui.append('div','',parent,'dial-times')
  ui.append('small',t('首滴前')+' / '+t('出液时长'),box)
  for (const [i,facts] of [first,second].entries()) {
    const row=ui.append('div','',box)
    ui.append('span',i?t('对照杯'):t('本杯'),row)
    const line=ui.append('div','',row)
    const fill=ui.append('span','',line)
    fill.style.width=100*facts.duration/max+'%'
    ui.append('span','',fill).style.width=100*clamp(facts.first/facts.duration,0,1)+'%'
    ui.append('strong',seconds(facts.first)+' + '+seconds(facts.output),row)
  }
}

function metrics(facts) {
  const value=(row,key)=>alignedWindows(facts,row.facts) ? row.facts.windows[0][key] : null
  return {
    duration:[t('总时长'),'s',row=>row.facts.duration],
    first:[t('首滴'),'s',row=>row.facts.first],
    output:[t('出液时长'),'s',row=>row.facts.output],
    grind:[t('研磨刻度'),'',row=>readSetting(row.note.grind)],
    pressure:[t('压力'),'bar',row=>value(row,'pressure')],
    inlet:[t('进水'),'mL/s',row=>value(row,'inlet')],
    outlet:[t('杯流'),'g/s',row=>value(row,'outlet')],
    rating:[t('口感反馈'),'/ 4',row=>row.note.rating ? +row.note.rating : null]
  }
}

function trendPlot(plot,rows,key,metric,selected) {
  const pen=plot.getContext('2d')
  const styles=getComputedStyle(plot)
  const color=name=>styles.getPropertyValue('--'+name).trim()
  const {width,height}=plot
  const left=62,right=width-62,bottom=height-52,top=48
  const values=rows.map(metric[2])
  const observed=values.filter(Number.isFinite)
  const low=Math.min(...observed),high=Math.max(...observed)
  const x=i=>rows.length===1?width/2:left+(right-left)*i/(rows.length-1)
  const y=value=>low===high?(bottom+top)/2:bottom-(bottom-top)*(value-low)/(high-low)
  const tint=color(['inlet','outlet','pressure'].includes(key)?key:'pressure')
  if (pen) {
    pen.fillStyle=color('paper')
    pen.fillRect(0,0,width,height)
    pen.strokeStyle=color('line')
    pen.lineWidth=2
    pen.beginPath()
    for (let i=0;i<=3;i++) {
      const line=top+(bottom-top)*i/3
      pen.moveTo(left,line)
      pen.lineTo(right,line)
    }
    pen.stroke()
    pen.strokeStyle=tint
    pen.lineWidth=4
    pen.beginPath()
    for (const [i,value] of values.entries()) {
      if (!Number.isFinite(value)) continue
      if (!Number.isFinite(values[i-1])) pen.moveTo(x(i),y(value))
      else pen.lineTo(x(i),y(value))
    }
    pen.stroke()
    pen.font='25px Inter, sans-serif'
    pen.textAlign='center'
    for (const [i,value] of values.entries()) {
      const active=i===selected
      pen.fillStyle=active?tint:color('soft')
      if (Number.isFinite(value)) {
        pen.beginPath()
        pen.arc(x(i),y(value),active?13:7,0,2*Math.PI)
        pen.fill()
      }
      if (rows.length>10 && !active && i%Math.ceil(rows.length/8)!==0) continue
      if (!active && rows.length>10 && Math.abs(x(i)-x(selected))<95) continue
      pen.fillText(pretty(value),x(i),Number.isFinite(value)?y(value)-20:height/2,84)
      const date=new Date(rows[i].record.timestamp)
      pen.fillText((date.getMonth()+1)+'/'+date.getDate(),x(i),height-13,89)
    }
  }
  return {start:0,end:rows.length-1,width,left,right,step:1}
}

export function beanTrends(ui,container,history,action,open,date,results) {
  const {append}=ui
  const series=history.series
  const rows=series.slice().reverse()
  const section=append('section','',container,'dial-trends')
  const liked=rows.filter(row=>row.note.taste==='repeat')
  append('h3',join([t('这包豆的趋势'),countLabel(rows.length,'杯'),t('满意杯')+' '+liked.length]),section)
  const driftType=drift(series)
  if (driftType) append('p',driftType==='fast'?t('同一刻度，近三杯用时缩短，进水和杯流上升。'):t('同一刻度，近三杯用时延长，进水和杯流下降。'),section)
  else if (series.length>=3) {
    const recent=series.slice(0,3).reverse()
    const spread=key=>{
      const values=recent.map(row=>row.facts[key])
      return Math.max(...values)-Math.min(...values)
    }
    const first=spread('first'),output=spread('output')
    if (Math.max(first,output)>1 && Math.max(first,output)>2*Math.min(first,output)) {
      const key=first>output?'first':'output'
      append('p',join([first>output?t('差异主要在首滴前。'):t('差异主要在首滴后。'),
        recent.map(row=>seconds(row.facts[key])).join(' → ')]),section)
    }
  }
  const selectors=append('div','',section,'filters dial-metrics')
  const firstMeasured=series.find(row=>row.facts.windows.length)
  const fields=metrics(firstMeasured?.facts || series[0].facts)
  let key='duration', index=rows.length-1
  const buttons=Object.entries(fields).map(([name,[label]])=>{
    const node=action(selectors,'metric-'+name,label,()=>{key=name;show(index)})
    return {node,name}
  })
  const caption=append('small','',section)
  const chart=append('div','',section,'dial-history-chart')
  const detail=append('div','',section,'dial-selected')
  const stamp=append('strong','',detail)
  const actual=append('small','',detail)
  const feedback=append('small','',detail)
  const labels=flavorLabels()
  const show=timeline(ui,chart,t('选择记录'),(plot,position)=>{
    index=clamp(Math.round(position),0,rows.length-1)
    const row=rows[index],{record,note,facts}=row
    const metric=fields[key]
    for (const item of buttons) item.node.setAttribute('aria-pressed',item.name===key)
    const window=facts.windows[0]
    const flow=['pressure','inlet','outlet'].includes(key)
    caption.textContent=join([metric[0]+' '+metric[1],flow && (metric[2](row)==null ? t('主段证据不足，先对照时间和原始曲线。') :
      (window.pump==='pressure'?t('控压段'):t('控流段'))+' '+secRange(window)+' · '+t('平均'))])
    stamp.textContent=date(record.timestamp)+'　'+pretty(metric[2](row))+' '+metric[1]
    actual.textContent=join([note.grind && t('刻度 ')+note.grind,note.rpm && note.rpm+' rpm',seconds(facts.duration),
      window && t('杯流')+' '+pretty(window.outlet)+' g/s',window && t('进水')+' '+pretty(window.inlet)+' mL/s'])
    const source=comparisonOf(row,series)
    feedback.textContent=join([note.taste==='repeat' && t('满意杯'),...flavorKeys(note).map(k=>labels[k]),
      source && t('调整结果')+' '+results[note.result],note.text])
    return {...trendPlot(plot,rows,key,metric,index),label:stamp.textContent}
  })
  show(index)
  action(detail,'trendShot',t('查看曲线'),()=>open('review',rows[index].record.id),'emphasis')
  const memory=append('div','',section,'dial-learned')
  const queries=append('div','',memory,'filters')
  const answer=append('div','',memory)
  answer.setAttribute('aria-live','polite')
  const byKey=new Map(rows.map(row=>[shotKey(row.record),row]))
  const trials=series.flatMap(row=>{
    const trial=adjustment(row,byKey.get(row.note.comparedTo))
    return trial ? [{row,trial}] : []
  })
  const options=[['liked',t('哪几杯最喜欢？'),liked.slice().reverse()],['recent',t('最近三杯有什么变化？'),series.slice(0,3)],
    ['changes',t('上次怎么调的？'),trials.slice(0,1).map(item=>item.row)]]
  for (const [name,label,records] of options) {
    const control=action(queries,'query-'+name,label,()=>{
      const active=control.getAttribute('aria-pressed')!=='true'
      for (const button of queries.children) button.setAttribute('aria-pressed',button===control && active)
      answer.replaceChildren()
      if (!active) return
      if (!records.length) append('p',t('暂无记录。'),answer)
      for (const row of records) {
        const {record,note,facts}=row
        const trial=name==='changes' && trials[0].trial
        const grind=trial ? trial.from+' → '+trial.to : note.grind
        const button=action(answer,'queryShot',join([date(record.timestamp),grind && t('刻度 ')+grind,seconds(facts.duration),
          trial && results[trial.result]]),()=>open('review',record.id),'dial-list-row')
        const part=facts.windows[0]
        append('small',join([t('首滴≈')+seconds(facts.first),t('出液时长')+' '+seconds(facts.output),
          part && pretty(part.pressure)+' bar · '+pretty(part.inlet)+' mL/s · '+pretty(part.outlet)+' g/s',
          ...flavorKeys(note).map(key=>labels[key])]),button)
      }
    })
    control.setAttribute('aria-pressed',false)
  }
  const counts=new Map()
  for (const {note} of liked) for (const tag of flavorKeys(note)) counts.set(tag,(counts.get(tag)||0)+1)
  if (counts.size) {
    append('strong',t('满意杯的口感'),memory)
    append('p',join([...counts].sort((a,b)=>b[1]-a[1]).map(([key,n])=>labels[key]+' '+n+'/'+liked.length)),memory)
  }
  for (const {row,trial} of trials) {
    const label=join([date(row.record.timestamp),trial.move==='finer'?t('调细'):t('调粗'),trial.from+' → '+trial.to,
      (trial.duration>0?'+':'')+seconds(trial.duration),results[trial.result]])
    action(memory,'trial',label,()=>open('review',row.record.id),'dial-list-row')
  }
  return section
}
