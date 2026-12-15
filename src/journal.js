import { planOf, pretty, shortName } from './recipe.js'
import { recordedPoints, summary } from './session.js'

const id = encodeURIComponent
const compact = items => items.filter(Boolean).join(' · ')
const date = value => new Date(value).toLocaleString('zh-CN',{hour12:false})
const contextLine = ctx => compact([ctx.coffeeName,ctx.grinderModel,ctx.grinderSetting && '刻度 ' + ctx.grinderSetting])
const doseLine = plan => pretty(plan.dose) + ' → ' + pretty(plan.weight) + ' g'
const roastDay = batch => batch.roastDate?.slice(0,10) || ''

function batchLine(batch) {
  const day = roastDay(batch)
  const now = new Date()
  const days = Math.round((Date.UTC(now.getFullYear(),now.getMonth(),now.getDate()) - Date.parse(day)) / 86400000)
  return compact([day, days >= 0 && '养豆 ' + days + ' 天',batch.roastLevel, batch.weightRemaining != null ? '余 ' + pretty(batch.weightRemaining) + ' g' : '库存未记'])
}

export function journal(ui) {
  const {gateway, sheet, append, button, field, submit, error, close, selectProfile, setGhost, current, draftContext} = ui
  const request = (...args) => gateway.request(...args)
  const bestKey = 'trace-pro:best'
  const best = new Map()
  try {
    if (!gateway.demo) {
      for (const [key,value] of JSON.parse(localStorage.getItem(bestKey) || '[]')) best.set(key,value)
    }
  } catch {}

  function item(container, title, description, click, value = '', meta = '') {
    const row = button(container, '', click, 'journal-row')
    const main = append('span', '', row)
    append('strong', title, main)
    if (description) append('small', description, main)
    if (value || meta) {
      const aside = append('span', '', row, 'journal-aside')
      if (value) append('span', value, aside, 'journal-stat')
      if (meta) append('small', meta, aside)
    }
    return row
  }

  async function beans() {
    const panel = sheet('beans','我的咖啡豆')
    if (!panel) return
    const actions = append('div','',panel,'filters')
    button(actions,'＋ 添加豆子',()=>beanForm())
    button(actions,'磨豆机与刻度',()=>grinders())
    const wait = append('p','正在读取…',panel)
    try {
      const [all,batches] = await Promise.all([request('beans'),request('bean-batches')])
      if (!panel.isConnected) return
      wait.textContent = all.length ? '选择咖啡豆查看批次、库存和上次参数。' : '先添加咖啡豆，再登记烘焙批次。'
      for (const bean of all) {
        const stock = batches.filter(batch=>batch.beanId === bean.id)
        const total = stock.reduce((sum,batch)=>sum+(batch.weightRemaining || 0),0)
        const left = stock.length && stock.every(batch=>batch.weightRemaining != null) ? pretty(total) + ' g' : ''
        const active = stock.some(batch=>batch.id === draftContext().beanBatchId)
        const row = item(panel, bean.name, compact([bean.roaster,bean.processing]),
          () => details(bean), left, stock.length + ' 批')
        if (active) {
          row.setAttribute('aria-current', 'true')
          append('span', '当前', row.querySelector('strong'), 'current-bean')
        }
      }
    } catch (err) { error(panel,err) }
  }

  function beanForm(bean) {
    const panel = sheet('editBean',bean ? '编辑咖啡豆' : '添加咖啡豆')
    if (!panel) return
    const name = field(panel,'豆名',bean?.name)
    const roaster = field(panel,'烘焙商',bean?.roaster)
    const region = field(panel,'产区',bean?.region)
    const processing = field(panel,'处理方式',bean?.processing)
    const notes = field(panel,'风味笔记',bean?.notes,'textarea')
    submit(panel,'保存咖啡豆',async()=>{
      if (!name.value.trim() || !roaster.value.trim()) throw Error('请填写豆名和烘焙商。')
      const data = {name:name.value.trim(),roaster:roaster.value.trim(),region:region.value,processing:processing.value,notes:notes.value}
      const saved = await request(bean ? 'beans/'+id(bean.id) : 'beans',bean ? 'PUT' : 'POST',data)
      if (panel.isConnected) saved?.id ? details(saved) : beans()
    })
  }

  async function details(bean) {
    const panel = sheet('bean',bean.name)
    if (!panel) return
    append('p',compact([bean.roaster,bean.region,bean.processing,bean.notes]),panel)
    const actions = append('div','',panel,'filters')
    button(actions,'全部豆子',beans)
    button(actions,'编辑资料',()=>beanForm(bean))
    button(actions,'＋ 添加批次',()=>batchForm(bean))
    button(actions,'萃取记录',()=>history(bean.id))
    try {
      const [stock,page] = await Promise.all([request('beans/'+id(bean.id)+'/batches'),request('shots?beanId='+id(bean.id)+'&limit=1')])
      if (!panel.isConnected) return
      const last = page.items[0]
      if (last) {
        const plan = planOf(last.workflow)
        item(panel, '上次 · ' + shortName(plan.profile.title), contextLine(plan.context),
          () => shot(last.id,bean.id), doseLine(plan), date(last.timestamp))
      }
      if (best.get(bean.id)) button(panel,'查看最佳记录',()=>shot(best.get(bean.id),bean.id))
      append('h3','烘焙批次',panel)
      if (!stock.length) append('p','添加烘焙批次后即可选用这款豆子。',panel)
      for (const batch of stock) {
        const row = append('div','',panel,'stock')
        append('p',batchLine(batch),row)
        button(row,'选用此批',()=>grinders(bean,batch))
        button(row,'调整库存',()=>batchForm(bean,batch))
      }
    } catch (err) { error(panel,err) }
  }

  function batchForm(bean,batch) {
    const panel = sheet('batch',batch ? '调整库存' : '添加批次')
    if (!panel) return
    const roasted = field(panel,'烘焙日期',batch ? roastDay(batch) : '','date')
    const level = field(panel,'烘焙程度',batch?.roastLevel)
    const weight = field(panel,batch ? '剩余克数' : '初始克数',batch?.weightRemaining,'number',0,1000000,.1)
    if (batch) {
      const dose = gateway.plan?.dose
      if (dose > 0 && batch.weightRemaining != null) button(panel,'扣除一杯 ' + pretty(dose) + ' g',()=>{
        weight.value = Math.max(0, Math.round((+weight.value-dose)*10)/10)
      })
    }
    submit(panel,'保存批次',async()=>{
      if (!weight.value || !weight.checkValidity()) throw Error('请输入有效克数。')
      const data = {roastDate:roasted.value ? roasted.value + 'T00:00:00Z' : null,roastLevel:level.value || null}
      if (batch) {
        const path = 'bean-batches/'+id(batch.id)
        const fresh = await request(path)
        if (fresh.updatedAt !== batch.updatedAt || fresh.weightRemaining !== batch.weightRemaining) throw Error('库存有变，请重新打开批次。')
        await request(path,'PUT',{...data,weightRemaining:+weight.value})
      } else await request('beans/'+id(bean.id)+'/batches','POST',{...data,weight:+weight.value})
      if (panel.isConnected) details(bean)
    })
  }

  async function grinders(bean,batch) {
    const panel = sheet('grinder',bean ? bean.name : '磨豆机与刻度')
    if (!panel) return
    if (batch) append('p',batchLine(batch),panel)
    const context = draftContext()
    try {
      const list = await request('grinders')
      if (!panel.isConnected) return
      const options = append('select','',panel,'entry')
      options.setAttribute('aria-label','磨豆机')
      append('option',context.grinderModel || '沿用当前磨豆机',options).value = ''
      for (const grinder of list) append('option',grinder.model,options).value = grinder.id
      append('option','＋ 新增磨豆机',options).value = 'new'
      const model = field(panel,'新磨豆机型号','')
      model.parentElement.hidden = true
      const setting = field(panel,'研磨刻度',context.grinderSetting)
      options.onchange = () => {
        model.parentElement.hidden = options.value !== 'new'
        setting.value = options.value && options.value !== context.grinderId ? '' : context.grinderSetting || ''
      }
      submit(panel,'带入下一杯草稿',async()=>{
        if (!gateway.workflowReady) throw Error('请先读取当前配方。')
        if (options.value === 'new' && !model.value.trim()) throw Error('请填写磨豆机型号。')
        const grinder = options.value === 'new' ? await request('grinders','POST',{model:model.value.trim()}) : list.find(g=>g.id===options.value)
        if (!panel.isConnected) return
        const changes = {grinderSetting:setting.value.trim() || null}
        if (bean) Object.assign(changes,{coffeeName:bean.name,coffeeRoaster:bean.roaster,beanBatchId:batch.id})
        if (grinder) Object.assign(changes,{grinderModel:grinder.model,grinderId:grinder.id,grinderBurrs:grinder.burrs ?? null,grinderRpm:null})
        ui.setContext(changes)
      })
    } catch (err) { error(panel,err) }
  }

  async function history(beanId = '', offset = 0) {
    const panel = sheet('shots',beanId ? '这款豆子的记录' : '萃取历史')
    if (!panel) return
    const actions = append('div','',panel,'filters')
    if (beanId) button(actions,'全部记录',()=>history())
    if (ui.ghost()) button(actions,'移除参考曲线',()=>{setGhost(null);close()})
    const status = append('p','读取中…',panel)
    try {
      const query = new URLSearchParams({offset,limit:20})
      if (beanId) query.set('beanId',beanId)
      const page = await request('shots?'+query)
      if (!panel.isConnected) return
      status.textContent = page.items.length ? (offset+1)+'–'+(offset+page.items.length)+' / '+page.total+' 杯' : '暂无记录。'
      for (const record of page.items) {
        const plan = planOf(record.workflow)
        const rating = record.annotations?.enjoyment
        const row = item(panel, shortName(plan.profile.title), contextLine(plan.context),
          () => shot(record.id,beanId,offset), rating != null ? rating + ' 分' : '', doseLine(plan))
        append('small', date(record.timestamp), row.firstElementChild, 'journal-date')
        if ([...best.values()].includes(record.id)) {
          append('span', '★ 最佳', row.querySelector('strong'), 'journal-best')
        }
      }
      if (offset) button(panel,'上一页',()=>history(beanId,offset-20))
      if (offset+20 < page.total) button(panel,'下一页',()=>history(beanId,offset+20))
    } catch (err) { error(panel,err) }
  }

  async function shot(shotId,beanId='',offset=0) {
    const panel = sheet('record','萃取详情')
    if (!panel) return
    button(panel,'返回历史',()=>history(beanId,offset))
    try {
      const path = 'shots/'+id(shotId)
      const record = await request(path)
      if (!panel.isConnected) return
      const plan = planOf(record.workflow)
      const samples = recordedPoints(record)
      const stats = summary(samples,record.annotations?.actualYield)
      const title = shortName(plan.profile.title)
      append('h3',title+' · '+doseLine(plan),panel)
      append('p',compact([date(record.timestamp),contextLine(plan.context)]),panel)
      const actions = append('div','',panel,'filters')
      if (samples.length) button(actions,'叠加参考曲线',()=>{setGhost({title,points:samples,stats});close()})
      button(actions,'复用配方',()=>selectProfile(plan.profile,plan))
      const bucket = beanId || (plan.context.beanBatchId ? (await request('bean-batches/'+id(plan.context.beanBatchId)).catch(()=>null))?.beanId : '')
      if (!panel.isConnected) return
      if (bucket) button(actions,best.get(bucket) === shotId ? '取消最佳' : '设为此豆最佳',()=>{
        if (best.get(bucket) === shotId) best.delete(bucket)
        else best.set(bucket,shotId)
        try { if (!gateway.demo) localStorage.setItem(bestKey,JSON.stringify([...best])) } catch { return error(panel,Error('最佳记录仅在本次打开期间有效。')) }
        shot(shotId,beanId,offset)
      })
      comparison(panel,stats,current())
      const rating = field(panel,'评分 · 0–10',record.annotations?.enjoyment,'number',0,10,.1)
      const notes = field(panel,'口感笔记',record.annotations?.espressoNotes ?? record.shotNotes,'textarea')
      submit(panel,'保存评分与笔记',async()=>{
        if (!rating.checkValidity()) throw Error('请填写 0 至 10 的分数。')
        const fresh = await request(path)
        if (fresh.updatedAt !== record.updatedAt) throw Error('记录已更新，请重新打开。')
        await request(path,'PUT',{annotations:{enjoyment:rating.value ? +rating.value : null,espressoNotes:notes.value}})
        if (panel.isConnected) history(beanId,offset)
      })
    } catch (err) { error(panel,err) }
  }

  function comparison(panel,reference,actual) {
    const table = append('table','',panel,'comparison')
    const header = append('tr','',table)
    for (const label of ['指标','所选记录','本页上杯','差值']) append('th',label,header)
    const metrics = [
      ['first', '首滴估算 s', 1], ['peak', '峰压 bar', 2], ['average', '平均杯流 g/s', 2],
      ['duration', '总时长 s', 1], ['output', '出液时长 s', 1], ['weight', '液重 g', 1]
    ]
    for (const [key, label, digits] of metrics) {
      const row = append('tr', '', table)
      const format = value => Number.isFinite(value) ? value.toFixed(digits) : '—'
      const from = format(reference[key])
      const to = format(actual[key])
      const delta = Number(to) - Number(from)
      const sign = delta > 0 ? '+' : delta < 0 ? '−' : ''
      for (const text of [label, from, to, sign + format(Math.abs(delta))]) append('td', text, row)
    }
  }
  return { beans, history, comparison }
}
