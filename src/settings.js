import { defaults } from './preferences.js'

const modes = { tracking: '跟踪', disabled: '关闭', full: '完整' }
const powerModes = { disabled: '保持现状', displayOff: '关闭秤屏幕', disconnect: '断开电子秤' }
const channels = { inlet: '进水流量', outlet: '杯中流速', temperature: '水温', weight: '液重' }

export function showSettings({ body, append, gateway, edition, preferences, update, reconnect, exit, info, library, edit, canEdit, demo, manage }) {
  const layout = append('div', '', body, 'settings-layout')
  const menu = append('nav', '', layout, 'settings-menu')
  menu.setAttribute('aria-label', '设置分类')
  const content = append('section', '', layout, 'settings-content')
  const pages = new Map([
    ['界面与读数', appearance], ['曲线显示', chart], ['萃取与秤', extraction], ['设备连接', devices], ['关于与帮助', about]
  ])
  let modified = false
  let saving = false
  let storageWarning
  let status
  for (const [title, render] of pages) {
    const button = append('button', title, menu)
    button.onclick = () => {
      if (saving) return
      if (modified) {
        status.textContent = '请先保存或放弃下面的更改。'
        status.scrollIntoView({ block: 'nearest' })
        return
      }
      for (const item of menu.children) item.setAttribute('aria-current', item === button)
      content.replaceChildren()
      content.scrollTop = 0
      render()
    }
  }
  menu.firstChild.click()

  function group(title) {
    append('h3', title, content)
    return append('div', '', content, 'settings-group')
  }

  function row(parent, title, note, tag = 'label') {
    const line = append(tag, '', parent, 'setting-row')
    const copy = append('span', '', line)
    append('strong', title, copy)
    if (note) append('small', note, copy)
    return line
  }

  function action(parent, title, callback, note) {
    const button = row(parent, title, note, 'button')
    append('i', 'chevron_right', button).setAttribute('aria-hidden', 'true')
    button.onclick = callback
    return button
  }

  function option(parent, key, title, value, choices, onChange, note) {
    const line = row(parent, title, note)
    const field = append(choices ? 'select' : 'input', '', line)
    field.name = key
    field.setAttribute('aria-label', title)
    if (choices) {
      for (const [id, text] of Object.entries(choices)) append('option', text, field).value = id
      field.value = value
    } else {
      field.type = 'checkbox'
      field.setAttribute('role', 'switch')
      field.checked = value
    }
    field.onchange = () => {
      const next = choices ? field.value : field.checked
      onChange(key, typeof value === 'number' ? Number(next) : next)
    }
    return line
  }

  function localOption(parent, key, title, choices, note) {
    return option(parent, key, title, preferences[key], choices, (name, value) => {
      if (!update({ [name]: value })) storageWarning.hidden = false
    }, note)
  }

  function localNotice() {
    append('p', '更改即时生效，保存在此设备的当前皮肤中。', content)
    storageWarning = append('p', '浏览器存储不可用，更改仅在本次打开期间有效。', content, 'warning')
    storageWarning.hidden = true
  }

  function appearance() {
    const display = group('显示偏好')
    localOption(display, 'theme', '外观', { auto: '跟随系统', day: '亮色', night: '暗色' })
    localOption(display, 'layout', '首页布局', {pro:'专业',classic:'经典',simple:'极简'})
    localOption(display, 'precision', '压力与流量精度', { 1: '一位小数', 2: '两位小数' })
    localOption(display, 'review', '萃取后自动回看', null, '关闭后直接显示下一杯，仍可点「上杯曲线」回看。')
    localNotice()
    const names = {pressure:'实测压力',goal:'目标',deviation:'偏差',inlet:'进水',outlet:'杯流',temperature:'水温'}
    const order = group('首页读数顺序')
    function arrange() {
      order.replaceChildren()
      preferences.order.forEach((key,index) => {
        option(order,key,'第 '+(index+1)+' 位',key,names,(_,chosen)=>{
          const next = [...preferences.order]
          next[next.indexOf(chosen)] = key
          next[index] = chosen
          update({order:next})
          arrange()
        })
      })
    }
    arrange()
    const reset = action(group('本机偏好'), '恢复皮肤默认设置', () => {
      reset.hidden = true
      const confirm = append('div', '', reset.parentElement, 'settings-actions')
      append('button', '取消', confirm).onclick = () => { reset.hidden = false; confirm.remove() }
      append('button', '确认恢复', confirm).onclick = () => {
        const saved = update(defaults(edition))
        menu.firstChild.click()
        storageWarning.hidden = saved
      }
    }, '恢复外观、读数、回看、曲线偏好和水位标定。')
  }

  function chart() {
    const curves = group('图表曲线')
    for (const [key, name] of Object.entries(channels)) {
      const line = localOption(curves, key, name)
      line.classList.add('channel-option')
      line.style.setProperty('--channel', 'var(--' + key + ')')
    }
    const lines = group('线条与颜色')
    localOption(lines,'stroke','线宽',{'0.75':'细线',1:'标准','1.5':'加粗',2:'粗线'})
    for (const [key,name] of Object.entries({pressure:'压力',target:'目标',...channels,draft:'草稿'})) {
      const picker = append('input','',row(lines,name))
      picker.type = 'color'
      picker.value = getComputedStyle(body).getPropertyValue('--'+key).trim()
      picker.onchange = () => update({colors:{...preferences.colors,[key]:picker.value}})
    }
    action(lines,'恢复主题配色',()=>{update({colors:{}});menu.children[1].click()})
    localOption(group('偏差标记'), 'threshold', '压力偏差阈值', { '0.5': '0.5 bar', 1: '1 bar', '1.5': '1.5 bar', 2: '2 bar' }, '控压时超过阈值的区间以橙色标出。')
    localNotice()
    const favorites = group('绑定与排序')
    for (let i=0;i<5;i++) action(favorites,'常用曲线 '+(i+1),()=>manage(i),'首页长按换绑，左右拖动排序。')
    action(content, '打开曲线库', library, '选择下一杯的意式萃取曲线。').disabled = !gateway.workflowReady
  }

  async function extraction() {
    const recipe = group('下一杯')
    const cup = action(recipe, '整杯参数', () => edit('brew'), '粉量、目标液重和水温')
    const steps = action(recipe, '分段调压', () => edit('target'), '压力、流量、时长和跳段条件')
    cup.disabled = steps.disabled = !canEdit
    const title = append('h3', 'Decaid 全局设置', content)
    const message = append('p', '正在读取…', content)
    const reload = () => {
      modified = false
      menu.querySelector('[aria-current=true]').click()
    }
    let before
    try {
      before = await gateway.request('settings')
    } catch (error) {
      if (!title.isConnected) return
      message.textContent = error.message
      action(content, '重新读取', reload)
      return
    }
    if (!title.isConnected) return
    if (!before || typeof before !== 'object') {
      message.textContent = '未读到 Decaid 设置。'
      action(content, '重新读取', reload)
      return
    }
    message.textContent = '保存后对所有皮肤生效。请在机器空闲时保存。'
    const form = append('fieldset', '', content, 'settings-group')
    let patch = {}
    const change = (key, value) => {
      if (before[key] === value) delete patch[key]
      else patch[key] = value
      modified = Object.keys(patch).length > 0
      cup.disabled = steps.disabled = modified || !canEdit
      save.disabled = !modified
      discard.disabled = !modified
      status.textContent = modified ? '更改待保存，关闭设置将放弃更改。' : ''
    }
    if (modes[before.gatewayMode]) {
      option(form, 'gatewayMode', '网关模式', before.gatewayMode, modes, change, 'Trace Pro 需「跟踪」才能应用配方和启动。完整模式由其他皮肤接管停机。')
    }
    if (powerModes[before.scalePowerMode]) {
      option(form, 'scalePowerMode', '机器休眠时', before.scalePowerMode, powerModes, change, '不支持关闭屏幕的秤可能会断开。')
    }
    const switches = [
      ['blockOnNoScale', '无秤时禁止启动', '按重停机始终需要电子秤。'],
      ['blockTareDuringShot', '萃取中禁止软件去皮', '跟踪模式下阻止外部程序发出去皮指令。'],
      ['stopHotWaterAtWeight', '热水按重停止', '有秤时以热水目标毫升数作为克数。'],
      ['keepAwake', '保持屏幕常亮'],
      ['lowBatteryBrightnessLimit', '低电量时限制亮度']
    ]
    for (const [key, label, note] of switches) {
      if (typeof before[key] === 'boolean') option(form, key, label, before[key], null, change, note)
    }
    if (!form.childElementCount) {
      message.textContent = '当前 Decaid 版本未提供这些设置。'
      return
    }
    const footer = append('div', '', content, 'settings-footer')
    status = append('p', '', footer)
    status.setAttribute('role', 'status')
    const buttons = append('div', '', footer, 'settings-actions')
    const discard = append('button', '放弃更改', buttons)
    discard.onclick = reload
    const save = append('button', '保存到 Decaid', buttons)
    discard.disabled = save.disabled = true
    save.onclick = async () => {
      if (saving || !modified) return
      if (!gateway.idle || gateway.busy) {
        status.textContent = '机器连接且空闲时才能保存。'
        return
      }
      saving = form.disabled = discard.disabled = save.disabled = true
      const navigation = menu.querySelectorAll('button')
      for (const button of navigation) button.disabled = true
      status.textContent = '正在保存并核对…'
      try {
        await gateway.saveSettings(before, patch)
        before = gateway.settings
        patch = {}
        status.textContent = '已保存到 Decaid。'
        form.disabled = false
      } catch (error) {
        status.textContent = error.message
        discard.textContent = '重新读取'
        discard.disabled = false
      } finally {
        for (const button of navigation) button.disabled = false
        cup.disabled = steps.disabled = !canEdit
        saving = modified = false
      }
    }
  }

  function devices() {
    const connections = group('实时连接')
    const machine = row(connections, '咖啡机', '', 'div')
    const scale = row(connections, '电子秤', '', 'div')
    const gatewayMode = row(connections, '网关模式', '', 'div')
    const machineState = append('span', '', machine)
    const scaleState = append('span', '', scale)
    const mode = append('span', '', gatewayMode)
    const refresh = () => {
      machineState.textContent = gateway.fresh ? (gateway.info?.model || '已连接') : '未连接'
      scaleState.textContent = gateway.latestScale() ? '已连接' : '未收到数据'
      mode.textContent = modes[gateway.settings?.gatewayMode] || '未读取'
    }
    refresh()
    const timer = setInterval(() => {
      if (!connections.isConnected || !connections.closest('[open]')) clearInterval(timer)
      else refresh()
    }, 800)
    const tank = group('水箱')
    const height = gateway.water?.currentLevel
    action(tank,'将当前水位标为满水位',()=>{update({fullLevel:height});menu.children[3].click()},'加满水后标定，按高度估算百分比。当前 '+(height ?? '—')+' mm').disabled = !(height>0)
    if (preferences.fullLevel) action(tank,'恢复毫米显示',()=>{update({fullLevel:0});menu.children[3].click()})
    action(group('连接管理'), '重新连接', reconnect, '重新读取设备状态和当前配方。').disabled = !gateway.available
    if (exit) action(content, '返回 Decaid 主界面', exit, '在「设备」中配对咖啡机和电子秤。')
    else append('p', '请在 Decaid 主界面的 Devices（设备）中配对咖啡机和电子秤。', content)
  }

  function about() {
    const help = group('Trace Pro · 全景调压 ' + document.querySelector('meta[name=version]').content)
    action(help, gateway.demo ? '退出离线演示' : '进入离线演示', demo, '独立的模拟数据，退出时清空。')
    action(help, '操作说明与字体许可', info)
    append('p', '点首页「曲线库」选曲线，核对分段后载入草稿。编辑完成后点「应用配方」并确认。', content)
    append('p', '在「萃取与秤」选择跟踪模式，或从 Decaid 主界面进入 Advanced（高级）→ Gateway Mode（网关模式）→ Tracking（跟踪）。', content)
  }
}
