import { countLabel, language, t } from './i18n.js'
import { planOf, pretty, shortName } from './recipe.js'
import { recordedShot, summary, weightNotice } from './session.js'

const id = encodeURIComponent
const compact = items => items.filter(Boolean).join(' · ')
const date = value => new Date(value).toLocaleString(language === 'en' ? 'en-GB' : 'zh-CN',{hour12:false})
const contextLine = ctx => compact([ctx.coffeeName,ctx.grinderModel,ctx.grinderSetting && t('刻度 ') + ctx.grinderSetting])
const doseLine = plan => pretty(plan.dose) + ' → ' + pretty(plan.weight) + ' g'
const roastDay = batch => batch.roastDate?.slice(0,10) || ''

function batchLine(batch) {
  const day = roastDay(batch)
  const now = new Date()
  const days = Math.round((Date.UTC(now.getFullYear(),now.getMonth(),now.getDate()) - Date.parse(day)) / 86400000)
  return compact([day, days >= 0 && t('养豆 ') + countLabel(days,'天'),batch.roastLevel, batch.weightRemaining != null ? t('余 ') + pretty(batch.weightRemaining) + ' g' : t('库存未记')])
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
    const panel = sheet('beans',t('我的咖啡豆'))
    if (!panel) return
    const actions = append('div','',panel,'filters')
    button(actions,t('＋ 添加豆子'),()=>beanForm())
    button(actions,t('磨豆机与刻度'),()=>grinders())
    const wait = append('p',t('正在读取…'),panel)
    try {
      const [all,batches] = await Promise.all([request('beans'),request('bean-batches')])
      if (!panel.isConnected) return
      wait.textContent = all.length ? t('选择咖啡豆查看批次、库存和上次参数。') : t('先添加咖啡豆，再登记烘焙批次。')
      for (const bean of all) {
        const stock = batches.filter(batch=>batch.beanId === bean.id)
        const total = stock.reduce((sum,batch)=>sum+(batch.weightRemaining || 0),0)
        const left = stock.length && stock.every(batch=>batch.weightRemaining != null) ? pretty(total) + ' g' : ''
        const active = stock.some(batch=>batch.id === draftContext().beanBatchId)
        const row = item(panel, bean.name, compact([bean.roaster,bean.processing]),
          () => details(bean), left, countLabel(stock.length,'批'))
        if (active) {
          row.setAttribute('aria-current', 'true')
          append('span', t('当前'), row.querySelector('strong'), 'current-bean')
        }
      }
    } catch (err) { error(panel,err) }
  }

  function beanForm(bean) {
    const panel = sheet('editBean',bean ? t('编辑咖啡豆') : t('添加咖啡豆'))
    if (!panel) return
    const name = field(panel,t('豆名'),bean?.name)
    const roaster = field(panel,t('烘焙商'),bean?.roaster)
    const region = field(panel,t('产区'),bean?.region)
    const processing = field(panel,t('处理方式'),bean?.processing)
    const notes = field(panel,t('风味笔记'),bean?.notes,'textarea')
    submit(panel,t('保存咖啡豆'),async()=>{
      if (!name.value.trim() || !roaster.value.trim()) throw Error(t('请填写豆名和烘焙商。'))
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
    button(actions,t('全部豆子'),beans)
    button(actions,t('编辑资料'),()=>beanForm(bean))
    button(actions,t('＋ 添加批次'),()=>batchForm(bean))
    button(actions,t('萃取记录'),()=>history(bean.id))
    try {
      const [stock,page] = await Promise.all([request('beans/'+id(bean.id)+'/batches'),request('shots?beanId='+id(bean.id)+'&limit=1')])
      if (!panel.isConnected) return
      const last = page.items[0]
      if (last) {
        const plan = planOf(last.workflow)
        item(panel, t('上次 · ') + shortName(plan.profile.title), contextLine(gateway.displayContext(plan.context)),
          () => shot(last.id,bean.id), doseLine(plan), date(last.timestamp))
      }
      if (best.get(bean.id)) button(panel,t('查看最佳记录'),()=>shot(best.get(bean.id),bean.id))
      append('h3',t('烘焙批次'),panel)
      if (!stock.length) append('p',t('添加烘焙批次后即可选用这款豆子。'),panel)
      for (const batch of stock) {
        const row = append('div','',panel,'stock')
        append('p',batchLine(batch),row)
        button(row,t('选用此批'),()=>grinders(bean,batch))
        button(row,t('调整库存'),()=>batchForm(bean,batch))
      }
    } catch (err) { error(panel,err) }
  }

  function batchForm(bean,batch) {
    const panel = sheet('batch',batch ? t('调整库存') : t('添加批次'))
    if (!panel) return
    const roasted = field(panel,t('烘焙日期'),batch ? roastDay(batch) : '','date')
    const level = field(panel,t('烘焙程度'),batch?.roastLevel)
    const weight = field(panel,batch ? t('剩余克数') : t('初始克数'),batch?.weightRemaining,'number',0,1000000,.1)
    if (batch) {
      const dose = gateway.plan?.dose
      if (dose > 0 && batch.weightRemaining != null) button(panel,t('扣除一杯 ') + pretty(dose) + ' g',()=>{
        weight.value = Math.max(0, Math.round((+weight.value-dose)*10)/10)
      })
    }
    submit(panel,t('保存批次'),async()=>{
      if (!weight.value || !weight.checkValidity()) throw Error(t('请输入有效克数。'))
      const data = {roastDate:roasted.value ? roasted.value + 'T00:00:00Z' : null,roastLevel:level.value || null}
      if (batch) {
        const path = 'bean-batches/'+id(batch.id)
        const fresh = await request(path)
        if (fresh.updatedAt !== batch.updatedAt || fresh.weightRemaining !== batch.weightRemaining) throw Error(t('库存有变，请重新打开批次。'))
        await request(path,'PUT',{...data,weightRemaining:+weight.value})
      } else await request('beans/'+id(bean.id)+'/batches','POST',{...data,weight:+weight.value})
      if (panel.isConnected) details(bean)
    })
  }

  async function grinders(bean,batch) {
    const panel = sheet('grinder',bean ? bean.name : t('磨豆机与刻度'))
    if (!panel) return
    if (batch) append('p',batchLine(batch),panel)
    const context = draftContext()
    try {
      const list = await request('grinders')
      if (!panel.isConnected) return
      const options = append('select','',panel,'entry')
      options.setAttribute('aria-label',t('磨豆机'))
      append('option',context.grinderModel || t('沿用当前磨豆机'),options).value = ''
      for (const grinder of list) append('option',grinder.model,options).value = grinder.id
      append('option',t('＋ 新增磨豆机'),options).value = 'new'
      const model = field(panel,t('新磨豆机型号'),'')
      model.parentElement.hidden = true
      const setting = field(panel,t('研磨刻度'),context.grinderSetting)
      options.onchange = () => {
        model.parentElement.hidden = options.value !== 'new'
        setting.value = options.value && options.value !== context.grinderId ? '' : context.grinderSetting || ''
      }
      submit(panel,t('带入下一杯草稿'),async()=>{
        if (!gateway.workflowReady) throw Error(t('请先读取当前配方。'))
        if (options.value === 'new' && !model.value.trim()) throw Error(t('请填写磨豆机型号。'))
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
    const panel = sheet('shots',beanId ? t('这款豆子的记录') : t('萃取历史'))
    if (!panel) return
    const actions = append('div','',panel,'filters')
    if (beanId) button(actions,t('全部记录'),()=>history())
    if (ui.ghost()) button(actions,t('移除参考曲线'),()=>{setGhost(null);close()})
    const status = append('p',t('读取中…'),panel)
    try {
      const query = new URLSearchParams({offset,limit:20})
      if (beanId) query.set('beanId',beanId)
      const page = await request('shots?'+query)
      if (!panel.isConnected) return
      status.textContent = page.items.length ? (offset+1)+'–'+(offset+page.items.length)+' / '+countLabel(page.total,'杯') : t('暂无记录。')
      for (const record of page.items) {
        const plan = planOf(record.workflow)
        const rating = record.annotations?.enjoyment
        const row = item(panel, shortName(plan.profile.title), contextLine(gateway.displayContext(plan.context)),
          () => shot(record.id,beanId,offset), rating != null ? rating + t(' 分') : '', doseLine(plan))
        append('small', date(record.timestamp), row.firstElementChild, 'journal-date')
        if ([...best.values()].includes(record.id)) {
          append('span', t('★ 最佳'), row.querySelector('strong'), 'journal-best')
        }
      }
      if (offset) button(panel,t('上一页'),()=>history(beanId,offset-20))
      if (offset+20 < page.total) button(panel,t('下一页'),()=>history(beanId,offset+20))
    } catch (err) { error(panel,err) }
  }

  async function shot(shotId,beanId='',offset=0) {
    const panel = sheet('record',t('萃取详情'))
    if (!panel) return
    button(panel,t('返回历史'),()=>history(beanId,offset))
    try {
      const path = 'shots/'+id(shotId)
      const record = await request(path)
      if (!panel.isConnected) return
      const plan = planOf(record.workflow)
      const shotData = recordedShot(record)
      const samples = shotData.points
      const saved = record.annotations?.actualYield
      const stats = summary(samples, saved > 0 ? saved : shotData.finalMass)
      const title = shortName(plan.profile.title)
      append('h3',title+' · '+doseLine(plan),panel)
      append('p',compact([date(record.timestamp),contextLine(gateway.displayContext(plan.context))]),panel)
      const actions = append('div','',panel,'filters')
      if (samples.length) button(actions,t('叠加参考曲线'),()=>{setGhost({title:plan.profile.title,points:samples.map((point,i)=>({...point,weight:stats.net[i]})),stats});close()})
      button(actions,t('复用配方'),()=>selectProfile(plan.profile,plan))
      const bucket = beanId || (plan.context.beanBatchId ? (await request('bean-batches/'+id(plan.context.beanBatchId)).catch(()=>null))?.beanId : '')
      if (!panel.isConnected) return
      if (bucket) button(actions,best.get(bucket) === shotId ? t('取消最佳') : t('设为此豆最佳'),()=>{
        if (best.get(bucket) === shotId) best.delete(bucket)
        else best.set(bucket,shotId)
        try { if (!gateway.demo) localStorage.setItem(bestKey,JSON.stringify([...best])) } catch { return error(panel,Error(t('最佳记录仅在本次打开期间有效。'))) }
        shot(shotId,beanId,offset)
      })
      comparison(panel,stats,current())
      const rating = field(panel,t('评分 · 0–10'),record.annotations?.enjoyment,'number',0,10,.1)
      const notes = field(panel,t('口感笔记'),record.annotations?.espressoNotes ?? record.shotNotes,'textarea')
      submit(panel,t('保存评分与笔记'),async()=>{
        if (!rating.checkValidity()) throw Error(t('请填写 0 至 10 的分数。'))
        const fresh = await request(path)
        if (fresh.updatedAt !== record.updatedAt) throw Error(t('记录已更新，请重新打开。'))
        await request(path,'PUT',{annotations:{enjoyment:rating.value ? +rating.value : null,espressoNotes:notes.value}})
        if (panel.isConnected) history(beanId,offset)
      })
    } catch (err) { error(panel,err) }
  }

  function comparison(panel,reference,actual) {
    if (reference.issue || actual.issue) append('p',weightNotice(reference.issue || actual.issue),panel,'warning')
    const table = append('table','',panel,'comparison')
    const header = append('tr','',table)
    for (const label of [t('指标'),t('所选记录'),t('本页上杯'),t('差值')]) append('th',label,header)
    const metrics = [
      ['first', t('首滴估算 s'), 1], ['peak', t('峰压 bar'), 2], ['average', t('平均杯流 g/s'), 2],
      ['duration', t('总时长 s'), 1], ['output', t('出液时长 s'), 1], ['weight', t('液重 g'), 1]
    ]
    const valueOf = (stats, key) => key === 'weight' && 'netWeight' in stats ? stats.netWeight : stats[key]
    for (const [key, label, digits] of metrics) {
      const row = append('tr', '', table)
      const format = value => Number.isFinite(value) ? value.toFixed(digits) : '—'
      const from = format(valueOf(reference, key))
      const to = format(valueOf(actual, key))
      const delta = Number(to) - Number(from)
      const sign = delta > 0 ? '+' : delta < 0 ? '−' : ''
      for (const text of [label, from, to, sign + format(Math.abs(delta))]) append('td', text, row)
    }
  }
  function restore(entries) {
    best.clear()
    for (const [bean,shot] of entries) best.set(bean,shot)
  }
  return { beans, history, comparison, snapshot:()=>[...best], restore }
}
