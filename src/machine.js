import { operations } from './gateway.js'
import { copy, one, pretty } from './recipe.js'

const titles = { steam:'蒸汽', hotWater:'热水', flush:'冲洗', sleeping:'休眠', wake:'唤醒', tare:'秤归零' }

export function machinePanel(ui,kind) {
  const {gateway,append,button,sheet,field,submit,notice,close} = ui
  if (kind === 'sleeping' && gateway.state === 'sleeping') kind = 'wake'
  const name = titles[kind]
  const section = operations[kind]
  if (!section) {
    const panel = sheet('control','确认' + name + '？','确认' + name,async()=>{
      await gateway.control(kind)
      notice('已发送' + name + '请求。')
    })
    if (panel) append('p',kind === 'tare' ? '确认秤上只有空杯或空容器。' : '请确认咖啡机状态。',panel)
    return
  }
  const panel = sheet('control',name + '设置')
  if (!panel) return
  if (!gateway.workflowReady || !gateway.workflow[section]) return append('p','请等待读取机器参数。',panel)
  const before = copy(gateway.workflow[section])
  const steam = kind === 'steam'
  const ceiling = /bengle/i.test(gateway.info?.model) ? 165 : 160
  const fields = {
    targetTemperature: field(panel,steam ? '蒸汽锅炉 °C' : '目标温度 °C',before.targetTemperature,'number',steam ? 135 : 1,steam ? ceiling : 100,1),
    duration: field(panel,'最长时长 · 秒',before.duration,'number',1,255,1)
  }
  if (kind === 'hotWater') fields.volume = field(panel,'目标水量 · mL',before.volume,'number',1,255,1)
  if (kind === 'flush') button(panel,'设为 3 秒',()=>{fields.duration.value = 3; refresh()})
  const message = append('p','',panel)
  const save = submit(panel,'保存参数',async()=>{
    const patch = {}
    for (const [key,input] of Object.entries(fields)) {
      if (!input.value || !input.checkValidity()) throw Error('请输入 '+input.min+' 至 '+input.max+' 之间的整数。')
      if (+input.value !== before[key]) patch[key] = +input.value
    }
    if (!Object.keys(patch).length) return
    await gateway.control(kind,before,patch)
    if (panel.isConnected) {
      close()
      notice(name+'参数已保存并回读。请再次打开面板启动。')
    }
  })
  const start = button(panel,'启动'+name,()=>{
    const confirm = sheet('control','确认启动'+name+'？','确认启动',()=>gateway.control(kind,before))
    if (confirm) append('p',name+' · '+before.targetTemperature+' °C · 最长 '+before.duration+' 秒'+(before.volume ? ' · '+before.volume+' mL' : '')+'。请确认出水口下的容器已就位。',confirm)
  },'emphasis')
  function refresh() {
    const dirty = Object.entries(fields).some(([key,input])=>+input.value !== before[key])
    save.disabled = !dirty
    start.disabled = dirty || gateway.info?.GHC !== false || !(before.targetTemperature > 0 && before.duration > 0)
    if (gateway.settings?.gatewayMode !== 'tracking') {
      save.disabled = start.disabled = true
      message.textContent = '请在设置 → 萃取与秤中选择跟踪模式。'
    } else if (dirty) message.textContent = '先保存参数，再单独启动。更改会同步到 Decaid。'
    else if (gateway.info?.GHC == null) message.textContent = '未读到机头状态，请重新连接。'
    else if (gateway.info.GHC) message.textContent = '请按机头的「'+name+'」键启动。'
    else if (start.disabled) message.textContent = '请先设置有效温度和时长。'
    else message.textContent = '当前流量 '+pretty(before.flow)+' mL/s · 启动前请核对参数。'
  }
  for (const input of Object.values(fields)) input.oninput = refresh
  refresh()
}

export function renderMachine(gateway,preferences,get,put) {
  const aux = operations[gateway.state]
  const process = get('#process')
  process.hidden = !aux
  if (aux) {
    const config = gateway.workflow?.[aux]
    const time = (performance.now() - gateway.since) / 1000
    const temperature = gateway.state === 'steam' ? gateway.snapshot?.steamTemperature : gateway.snapshot?.mixTemperature
    put(process.querySelector('h2'),titles[gateway.state]+' · '+(gateway.fresh ? one(temperature)+' °C' : '信号中断'))
    put(process.querySelector('strong'), gateway.fresh ? one(time)+' s' : '—')
    const left = config?.duration ? '预计剩余 '+one(Math.max(0,config.duration-time))+' s' : ''
    const goal = config?.volume ? ' · 目标 '+config.volume+' mL · 秤重 '+one(gateway.latestScale()?.weight)+' g' : ''
    put(process.querySelector('span'),gateway.fresh ? left+goal : '请在机身核对状态')
  }
  for (const node of get('#tools').children) {
    const kind = node.dataset.command
    const sleeping = kind === 'sleeping' && gateway.state === 'sleeping'
    if (kind === 'sleeping') put(node,sleeping ? '唤醒' : '休眠')
    node.disabled = gateway.busy || !gateway.fresh || !gateway.info || !(sleeping || gateway.idle) || (kind === 'tare' && !gateway.latestScale())
  }
  const scale = gateway.latestScale()
  const level = gateway.water?.currentLevel
  const full = preferences.fullLevel
  const water = !Number.isFinite(level) ? '—' : full ? Math.min(100,Math.round(level/full*100))+'%' : pretty(level)+' mm'
  const battery = scale?.battery == null ? '' : scale.battery + '%'
  const scaleLabel = scale ? (gateway.scaleName || '秤在线') : '秤离线'
  const tank = gateway.fresh && level <= gateway.water?.refillLevel ? '请加水 ' : '水位 '
  put(get('#waterLevel'), gateway.fresh ? tank + water : '等待连接')
  put(get('#scaleName'), gateway.fresh ? scaleLabel : '')
  put(get('#battery'), gateway.fresh ? battery : '')
}
