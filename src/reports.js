import { countLabel, dateLocale, t } from './i18n.js'
import { clamp, one, pretty, shortName } from './recipe.js'
import { analyze, detailsFor, deviation, exportCsv, metadata, seriesAt, statsFor } from './analysis.js'

export function numbers(ui,panel,entries) {
  const grid = ui.append('div','',panel,'report-numbers')
  for (const [label,value] of entries) {
    const cell = ui.append('div','',grid)
    ui.append('small',label,cell)
    ui.append('strong',value,cell)
  }
}

export function ratioText(shot) {
  return shot.ratio ? '1∶'+pretty(shot.ratio) : '—'
}

export function pressurePreview(ui,row,shot) {
  if (!shot?.trace) return
  const canvas = ui.append('canvas','',row,'pressure-preview')
  canvas.width = 176
  canvas.height = 72
  canvas.setAttribute('aria-hidden','true')
  canvas.title = t('压力')+' · '+t('峰压')+' '+pretty(shot.stats.peak)+' bar'
  row.insertBefore(canvas,row.querySelector('.journal-aside'))
  const pen = canvas.getContext('2d')
  if (!pen) return canvas.remove()
  row.classList.add('with-preview')
  pen.strokeStyle = getComputedStyle(canvas).getPropertyValue('--pressure')
  pen.lineWidth = 4
  pen.lineJoin = 'round'
  pen.beginPath()
  const {trace} = shot
  for (let i=0;i<trace.length;i+=3) {
    const x = 3+trace[i]*170
    const y = 68-64*trace[i+1]/Math.max(10,shot.stats.peak)
    if (!i || trace[i+2]) pen.moveTo(x,y)
    else pen.lineTo(x,y)
  }
  pen.stroke()
}

function graph(canvas, shots, channel, align, cursor) {
  const width = canvas.width
  const height = canvas.height
  const pen = canvas.getContext('2d')
  const styles = getComputedStyle(canvas)
  const color = name=>styles.getPropertyValue('--'+name).trim()
  const left = 88
  const right = width-48
  const top = 38
  const bottom = height-62
  const shift = shot=>align ? shot.stats.first : 0
  const start = Math.min(...shots.map(shot=>-shift(shot)))
  const end = Math.max(0,...shots.map(shot=>shot.stats.duration-shift(shot)))
  if (!pen) return {start,end,left,right}
  const x = time=>end===start ? (left+right)/2 : left+(right-left)*(time-start)/(end-start)
  let min = channel === 'temperature' ? Infinity : 0
  let max = -Infinity
  for (const shot of shots) for (const point of shot.points) {
    if (!Number.isFinite(point[channel])) continue
    min = Math.min(min,point[channel])
    max = Math.max(max,point[channel])
  }
  min = Number.isFinite(min) ? Math.floor(min) : 0
  max = Math.max(min+1,Math.ceil(max))
  const y = value=>bottom-(bottom-top)*(value-min)/(max-min)
  pen.fillStyle = color('paper')
  pen.fillRect(0,0,width,height)
  pen.font = '27px Inter, sans-serif'
  pen.fillStyle = color('soft')
  pen.lineWidth = 2
  for (let i=0;i<=4;i++) {
    const value = min+(max-min)*i/4
    const time = start+(end-start)*i/4
    pen.textAlign = 'right'
    pen.fillText(one(value),left-12,y(value)+9,left-17)
    pen.textAlign = 'center'
    if (end!==start || i===0) pen.fillText(one(time)+'s',x(time),bottom+42,96)
    pen.strokeStyle = color('line')
    pen.beginPath()
    pen.moveTo(left,y(value))
    pen.lineTo(right,y(value))
    pen.stroke()
  }
  if (cursor != null) {
    pen.strokeStyle = color('soft')
    pen.beginPath()
    pen.moveTo(x(cursor),top)
    pen.lineTo(x(cursor),bottom)
    pen.stroke()
  }
  shots.forEach((shot,index)=>{
    const tint = color(shots.length===1 ? channel : index ? 'inlet' : 'pressure')
    pen.strokeStyle = pen.fillStyle = tint
    pen.lineWidth = 5
    pen.setLineDash(index ? [13,9] : [])
    pen.beginPath()
    let connected = false
    for (const point of shot.points) {
      const value = point[channel]
      if (!Number.isFinite(value)) { connected = false; continue }
      const horizontal = x(point.time-shift(shot))
      if (connected && !point.gap) pen.lineTo(horizontal,y(value))
      else pen.moveTo(horizontal,y(value))
      connected = true
    }
    pen.stroke()
    pen.setLineDash([])
    if (cursor == null) return
    const value = seriesAt(shot,cursor,align)?.[channel]
    if (Number.isFinite(value)) {
      pen.beginPath()
      pen.arc(x(cursor),y(value),9,0,Math.PI*2)
      pen.fill()
    }
  })
  return {start,end,left,right}
}

function channels() {
  return {pressure:t('压力')+' bar',inlet:t('进水')+' mL/s',outlet:t('杯流')+' g/s',temperature:t('水温')+' °C',weight:t('液重')+' g'}
}

function timeline(ui,panel,shots,label,readings) {
  const plot = ui.append('canvas','',panel,'pair-chart')
  plot.width = 1040
  plot.height = 400
  const range = ui.append('input','',panel,'pair-range')
  range.type = 'range'
  range.step = '.01'
  range.setAttribute('aria-label',label)
  let bounds, channel, align, position
  function render(time) {
    position = time
    bounds = graph(plot,shots,channel,align,time)
    range.min = bounds.start
    range.max = bounds.end
    range.value = time
    range.setAttribute('aria-valuetext',pretty(time)+' s')
    readings(time,align)
  }
  function seek(event) {
    const area = plot.getBoundingClientRect()
    if (!area.width) return
    const x = (event.clientX-area.left)*plot.width/area.width
    const fraction = clamp((x-bounds.left)/(bounds.right-bounds.left),0,1)
    render(bounds.start+(bounds.end-bounds.start)*fraction)
  }
  range.oninput = ()=>render(+range.value)
  plot.onpointerdown = event=>{plot.setPointerCapture(event.pointerId);seek(event)}
  plot.onpointermove = event=>{if (plot.hasPointerCapture(event.pointerId)) seek(event)}
  return (key,alignFirst=align,time=position)=>{
    channel = key
    align = alignFirst
    render(time)
  }
}

export function shotChart(ui,panel,shot) {
  const labels = channels()
  const available = Object.keys(labels).filter(key=>shot.points.some(point=>Number.isFinite(point[key])))
  if (!available.length) return ui.append('p',t('缺少曲线采样。'),panel)
  const section = ui.append('section','',panel,'shot-chart')
  const top = ui.append('div','',section,'shot-heading')
  ui.append('strong',t('实测曲线'),top)
  const stamp = ui.append('span','',top)
  const controls = ui.append('div','',section,'shot-channels')
  const fields = new Map()
  const show = timeline(ui,section,[shot],t('拖动曲线查看本杯读数'),time=>{
    const point = seriesAt(shot,time,false)
    ui.put(stamp,pretty(point?.time ?? time)+' s')
    for (const [key,field] of fields) ui.put(field,pretty(point?.[key]))
  })
  function select(key,time) {
    for (const [name,field] of fields) field.parentElement.setAttribute('aria-pressed',name===key)
    show(key,false,time)
  }
  for (const [key,label] of Object.entries(labels)) {
    const button = ui.button(controls,'',()=>select(key))
    button.dataset.channel = key
    button.disabled = !available.includes(key)
    button.style.setProperty('--trace','var(--'+key+')')
    ui.append('small',label,button)
    fields.set(key,ui.append('strong','',button))
  }
  select(available[0],shot.stats.duration)
}

export function compareShots(ui,a,b,comparison,back) {
  const {append,button,sheet} = ui
  const panel = sheet('pair',t('两杯对比'))
  if (!panel) return
  button(panel,t('返回历史'),back)
  const shots = [a,b]
  for (const [i,shot] of shots.entries()) {
    const name = (i ? 'B · ' : 'A · ')+shortName(shot.title)+' · '+new Date(shot.record.timestamp).toLocaleString(dateLocale())
    const line = append('div','',panel,'pair-key')
    append('strong',name,line)
    button(line,t('设为参考'),()=>{ui.setGhost(shot);ui.close()}).disabled = !shot.points.length
  }
  const labels = channels()
  if (shots.every(shot=>shot.points.length)) {
    const controls = append('div','',panel,'filters')
    const field = append('select','',controls,'entry')
    for (const [key,name] of Object.entries(labels)) append('option',name,field).value = key
    field.setAttribute('aria-label',t('对比曲线'))
    const byStart = button(controls,t('起点对齐'),()=>show(field.value,false,0))
    const byDrop = button(controls,t('首滴对齐'),()=>show(field.value,true,0))
    byDrop.disabled = shots.some(shot=>shot.stats.first == null)
    const show = timeline(ui,panel,shots,t('对比时刻'),(time,align)=>{
      byStart.setAttribute('aria-pressed',!align)
      byDrop.setAttribute('aria-pressed',align)
      samples.replaceChildren()
      for (const [index,shot] of shots.entries()) {
        const point = seriesAt(shot,time,align)
        const line = append('div','',samples)
        append('strong',(index ? 'B  ' : 'A  ')+one(point?.time)+' s',line)
        for (const key of Object.keys(labels)) append('span',pretty(point?.[key]),line).title = labels[key]
      }
    })
    const heading = append('div','',panel,'pair-head')
    for (const name of [t('时间 s'),...Object.values(labels)]) append('small',name,heading)
    const samples = append('div','',panel,'pair-samples')
    field.onchange = ()=>show(field.value)
    show(field.value,false,0)
  } else append('p',t('缺少曲线采样。'),panel)
  comparison(panel,a.stats,b.stats,shots)
  exportActions(ui,panel,shots)
}

function shareImage(ui,panel,shot) {
  const image = ui.append('canvas','',panel,'share-card')
  image.width = 1200
  image.height = 820
  const pen = image.getContext('2d')
  const styles = getComputedStyle(image)
  pen.fillStyle = styles.getPropertyValue('--paper')
  pen.fillRect(0,0,1200,820)
  pen.fillStyle = styles.getPropertyValue('--ink')
  pen.font = 'bold 48px Inter, sans-serif'
  pen.fillText('Trace Pro   /   '+shortName(shot.title),60,90,1080)
  pen.font = '32px Inter, sans-serif'
  pen.fillText([pretty(shot.dose)+' g → '+one(shot.stats.netWeight)+' g',ratioText(shot),one(shot.stats.duration)+' s',t('峰压')+' '+pretty(shot.stats.peak)+' bar'].join('    ·    '),60,171,1080)
  pen.fillText(t('压力')+'  /  bar',60,251)
  const plot = document.createElement('canvas')
  plot.width = 1110
  plot.height = 460
  panel.append(plot)
  graph(plot,[shot],'pressure',false,null)
  pen.drawImage(plot,45,280)
  plot.remove()
  pen.fillText(new Date(shot.record.timestamp).toLocaleString(dateLocale()),60,780)
  const url = image.toDataURL('image/png')
  const preview = ui.append('img','',panel,'share-card')
  preview.alt = t('萃取总结')
  preview.src = url
  image.remove()
  return url
}

export function exportActions(ui,panel,shots) {
  const buttons = ui.append('div','',panel,'filters')
  const preview = ui.append('div','',panel,'export-preview')
  async function offer(type) {
    preview.replaceChildren()
    let values = shots
    let json
    if (type!=='csv' && !shots[0].points) {
      const wait = ui.append('p',t('读取中…'),preview)
      const parts = []
      for (const shot of shots) {
        if (!wait.isConnected) return
        const record = await ui.gateway.request('shots/'+encodeURIComponent(shot.record.id))
        if (!wait.isConnected) return
        if (record?.id!==shot.record.id) throw Error(t('记录不存在'))
        if (type==='png') values = [analyze(record)]
        else parts.push(JSON.stringify(record))
        wait.textContent = t('读取中…')+' '+parts.length+' / '+shots.length
      }
      wait.remove()
      if (type==='json') json = '['+parts.join(',')+']'
    }
    const filename = 'trace-pro-'+shots[0].record.id+'.'+type
    const link = ui.append('a',t('保存文件')+' · '+filename,preview)
    link.download = filename
    if (type === 'png') link.href = shareImage(ui,preview,values[0])
    else {
      const text = type==='csv' ? exportCsv(shots) : json ?? JSON.stringify(shots.map(shot=>shot.record),null,2)
      const blob = new Blob([text],{type:type==='csv'?'text/csv;charset=utf-8':'application/json'})
      const url = URL.createObjectURL(blob)
      link.href = url
      setTimeout(()=>URL.revokeObjectURL(url),120000)
      const area = ui.append('textarea','',preview,'entry')
      area.readOnly = true
      area.value = text
      area.onclick = ()=>area.select()
    }
    link.click()
  }
  for (const type of ['csv','json','png']) {
    if (type==='png' && (shots.length!==1 || !(shots[0].points?.length || shots[0].stats.duration!=null))) continue
    ui.button(buttons,t('导出')+' '+type.toUpperCase(),()=>offer(type).catch(err=>ui.error(panel,err)))
  }
}

export async function trends(ui,back,days=7) {
  const panel = ui.sheet('trends',t('萃取统计'))
  if (!panel) return
  const {append,button,gateway} = ui
  const bar = append('div','',panel,'filters')
  button(bar,t('返回历史'),back)
  for (const n of [7,30]) button(bar,countLabel(n,'天'),()=>trends(ui,back,n)).setAttribute('aria-pressed',n===days)
  const wait = append('p',t('读取中…'),panel)
  const active = ()=>panel.isConnected
  const start = new Date()
  start.setHours(0,0,0,0)
  start.setDate(start.getDate()-days+1)
  try {
    const rows = await metadata(gateway,active,{},start.getTime())
    if (!active()) return
    if (!rows.length) { wait.textContent = t('暂无记录。'); return }
    const stats = statsFor(rows)
    numbers(ui,panel,[[t('杯数'),rows.length],[t('用豆量'),pretty(stats.grams)+' g'],[t('平均评分'),pretty(stats.rating)]])
    const chart = append('div','',panel,'daily-chart')
    const counts = new Map()
    for (const row of rows) {
      const day = new Date(row.timestamp).toDateString()
      counts.set(day,(counts.get(day) || 0)+1)
    }
    const max = Math.max(...counts.values())
    for (let i=0;i<days;i++) {
      const day = new Date(start)
      day.setDate(day.getDate()+i)
      const n = counts.get(day.toDateString()) || 0
      const bar = append('div','',chart)
      bar.title = day.toLocaleDateString(dateLocale())+' · '+countLabel(n,'杯')
      const fill = append('span',n || '',bar)
      fill.style.height = 74*n/max+'%'
      append('small',days===7 || i%5===0 || i===29 ? day.getDate() : '',bar)
    }
    append('small',t('每日杯数 · 按本地日期'),panel)
    const values = []
    let loaded = 0
    await detailsFor(gateway,rows,active,(value,i)=>{
      if (value) values[i] = value
      wait.textContent = t('读取中…')+' '+(++loaded)+' / '+rows.length
    })
    if (!active()) return
    const ready = values.filter(Boolean)
    wait.textContent = t('已读取曲线')+' '+ready.length+' / '+rows.length
    append('h3',t('稳定性 · 标准差'),panel)
    numbers(ui,panel,[[t('总时长'),deviation(ready.map(v=>v.stats.duration))+' s'],[t('液重'),deviation(ready.map(v=>v.stats.netWeight))+' g'],[t('峰压'),deviation(ready.map(v=>v.stats.peak))+' bar']])
    append('small',t('各项忽略缺失值。标准差越小，波动越小，少于两杯时显示 —。'),panel)
    if (ready.length) exportActions(ui,panel,ready)
  } catch (err) { ui.error(panel,err) }
}
