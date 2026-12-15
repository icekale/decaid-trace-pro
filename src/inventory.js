import { t } from './i18n.js'
import { tenth } from './recipe.js'

export function beanPatch(original, fresh, values) {
  const patch = {}
  for (const [key,value] of Object.entries(values)) {
    if ((original[key] ?? '') === value || (fresh[key] ?? '') === value) continue
    if ((original[key] ?? '') !== (fresh[key] ?? '')) throw Error(t('豆子资料已变更，请重新打开后核对。'))
    patch[key] = value
  }
  return patch
}

export function saveMark(marks, bean, shot, persist) {
  const next = new Map(marks)
  if (next.get(bean) === shot) next.delete(bean)
  else next.set(bean,shot)
  persist([...next])
  if (next.has(bean)) marks.set(bean,shot)
  else marks.delete(bean)
}

export function shotDose(record) {
  const actual = record.annotations?.actualDoseWeight
  const dose = actual > 0 ? actual : record.workflow?.context?.targetDoseWeight
  return Number.isFinite(dose) && dose > 0 ? dose : null
}

export function stockSkipReason(record, recorder, interrupted) {
  if (interrupted || recorder.partial || recorder.points.some(point=>point.gap)) return t('记录中断，请核对批次余量。')
  if (record.workflow?.profile?.beverage_type!=='espresso' || !recorder.points.some(point=>point.pouring) ||
      ['error','disconnected','tareUnconfirmed','noScale'].includes(record.stopReason)) {
    return t('未确认正常萃取，请核对批次余量。')
  }
  if (!shotDose(record) || !record.workflow?.context?.beanBatchId) return t('缺少批次或粉量。')
  return ''
}

export function remaining(weight, dose) {
  if (weight == null || !String(weight).trim() || !Number.isFinite(+weight) || +weight < 0 || !Number.isFinite(dose) || dose <= 0) {
    throw Error(t('请输入有效克数。'))
  }
  if (+weight < dose) throw Error(t('剩余库存不足一杯，请核对批次。'))
  return tenth(+weight - dose)
}

export async function dyeManagesStock(host) {
  if (host.demo) return false
  const plugins = await host.request('plugins')
  const dye = plugins.find(plugin=>plugin.id==='dye2.reaplugin')
  if (!dye || dye.loaded===false) return false
  const settings = await host.request('plugins/dye2.reaplugin/settings')
  return settings?.decrementBatchWeight !== false
}

async function applyDose(host, record) {
  const batch = record.workflow?.context?.beanBatchId
  const dose = shotDose(record)
  if (!batch || !dose || !record.id) throw Error(t('缺少批次或粉量。'))
  if (await dyeManagesStock(host)) throw Error(t('库存由 DYE2 管理，请查看批次余量。'))
  const key = 'store/trace-pro/dose-' + encodeURIComponent(record.id)
  const path = 'bean-batches/' + encodeURIComponent(batch)
  const existing = await host.request(key).catch(error=>{
    if (error.status !== 404) throw error
    return null
  })
  if (existing?.done) return false
  const uncertain = t('扣减结果待核对，请在批次中检查余量。')
  if (existing) throw Error(uncertain)
  const before = await host.request(path)
  const weightRemaining = remaining(before.weightRemaining,dose)
  const entry = {batch,dose,weightRemaining,token:Date.now() + '-' + Math.random()}
  await host.request(key,'POST',entry)
  try {
    const check = await host.request(path)
    if (before.weightRemaining !== check.weightRemaining || before.updatedAt !== check.updatedAt) throw Error(uncertain)
    if ((await host.request(key))?.token !== entry.token) throw Error(uncertain)
    const result = await host.request(path,'PUT',{weightRemaining})
    if (result?.weightRemaining !== weightRemaining) throw Error(uncertain)
    await host.request(key,'POST',{...entry,done:true})
    return true
  } catch { throw Error(uncertain) }
}

let pending = Promise.resolve()
export function deduct(host,record) {
  const run = () => applyDose(host,record)
  const task = pending.then(()=>globalThis.navigator?.locks?.request('trace-pro:stock',run) ?? run())
  pending = task.catch(()=>{})
  return task
}
