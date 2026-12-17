import { countLabel, languageNames, t } from './i18n.js'
import { baseline, pretty, shortName, stageName, segments, fingerprint, control, units, copy, checkPlan } from './recipe.js'
import { profileUsage } from './analysis.js'
import { categoryIds, categoryLabels, uses } from './catalog.js'

function searchText(value) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').normalize('NFC').toLowerCase()
}

function preview(canvas, profile) {
  canvas.width = 220
  canvas.height = 90
  const stages = segments({profile})
  const peaks = { pressure:0, flow:0 }
  for (const stage of stages) peaks[stage.mode] = Math.max(peaks[stage.mode], stage.from, stage.to)
  const limits = []
  if (peaks.pressure) limits.push(pretty(peaks.pressure) + ' bar')
  if (peaks.flow) limits.push(pretty(peaks.flow) + ' mL/s')
  canvas.title = [t('按本条曲线峰值缩放'), ...limits].join(' · ')
  return {stages,peak:Math.max(peaks.pressure,peaks.flow,0),limits:limits.join(' · ')}
}

function paintPreview(canvas, {stages,peak}, colors) {
  const pen = canvas.getContext('2d')
  const duration = stages[stages.length - 1]?.finish || 1
  const y = value => 84 - 78 * value / (peak || 1)
  pen.lineWidth = 4
  pen.lineJoin = 'round'
  let prior
  for (const stage of stages) {
    if (stage.start) {
      pen.fillStyle = colors.line
      pen.fillRect(4+stage.start*210/duration,0,2,90)
    }
    pen.strokeStyle = stage.mode === 'flow' ? colors.inlet : colors.pressure
    const x = 4 + stage.start * 210 / duration
    pen.beginPath()
    if (!prior || prior.mode === stage.mode) {
      pen.moveTo(x, y(prior?.to ?? 0))
      pen.lineTo(x, y(stage.from))
    } else pen.moveTo(x, y(stage.from))
    pen.lineTo(4 + stage.finish * 210 / duration, y(stage.to))
    pen.stroke()
    prior = stage
  }
}

export function library(ui) {
  const { gateway, append, button, sheet, slots, notice, selectProfile, close } = ui
  const key = 'trace-pro:library'
  let serial = 0
  const pins = Array(5).fill(null)
  const stars = new Set()
  let recent = []
  try {
    const data = gateway.demo ? null : JSON.parse(localStorage.getItem(key))
    if (Array.isArray(data?.pins)) data.pins.slice(0,5).forEach((item,i) => { if (item?.id && typeof item.title === 'string') pins[i] = item })
    if (Array.isArray(data?.stars)) data.stars.forEach(id => stars.add(id))
    if (Array.isArray(data?.recent)) recent = data.recent.slice(0,12)
  } catch {}

  const snapshot = () => ({pins:[...pins], stars:[...stars], recent:[...recent]})

  function restore(data) {
    pins.splice(0,5,...data.pins)
    stars.clear()
    for (const id of data.stars) stars.add(id)
    recent = data.recent.slice(0,12)
    renderSlots()
  }

  function save(updateSlots = true) {
    try { if (!gateway.demo) localStorage.setItem(key, JSON.stringify(snapshot())) }
    catch { notice(t('快捷栏仅在本次打开期间有效。')) }
    if (updateSlots) renderSlots()
  }

  function remember(id) {
    recent = [id, ...recent.filter(value => value !== id)].slice(0,12)
    save(false)
  }

  function renderSlots() {
    slots.replaceChildren()
    const unbound = !pins.some(Boolean)
    slots.parentElement.classList.toggle('unbound',unbound)
    pins.forEach((pin,index) => {
      const node = button(slots, '', () => {
        if (!held) pin ? quick(pin) : open(index)
        held = false
      })
      const label = pin ? shortName(pin.title) : t('＋ 常用 ') + (index + 1)
      append('span', label, node)
      if (unbound && index === 0) append('span','＋ '+t('绑定常用曲线'),node,'bind')
      node.dataset.slot = index
      if (!pin) node.className = 'empty'
      node.title = pin ? label + t(' · 长按管理') : t('绑定常用曲线')
      let timer, origin, held = false, moving = false
      node.onpointerdown = event => {
        if (event.button !== 0) return
        held = moving = false
        origin = event.clientX
        node.setPointerCapture(event.pointerId)
        timer = setTimeout(() => { held = true; manage(index) }, 550)
      }
      node.onpointermove = event => {
        if (!node.hasPointerCapture(event.pointerId) || held || !pin) return
        if (!moving && Math.abs(event.clientX - origin) < 8) return
        clearTimeout(timer)
        moving = true
        node.style.transform = 'translateX(' + (event.clientX - origin) + 'px)'
        node.style.zIndex = '2'
      }
      node.onpointerup = event => {
        clearTimeout(timer)
        if (!moving) return
        held = true
        node.style.pointerEvents = 'none'
        const target = document.elementFromPoint(event.clientX,event.clientY)?.closest('[data-slot]')
        if (target) move(index,Number(target.dataset.slot))
        else renderSlots()
      }
      node.onpointercancel = () => { clearTimeout(timer); renderSlots() }
      node.oncontextmenu = event => { event.preventDefault(); clearTimeout(timer); if (!held) manage(index); held = true }
    })
  }

  function move(index,to) {
    const [pin] = pins.splice(index,1)
    pins.splice(to,0,pin)
    save()
  }

  function manage(index) {
    if (!pins[index]) return open(index)
    const panel = sheet('manage',t('常用曲线 ') + (index + 1))
    if (!panel) return
    append('h3',shortName(pins[index].title),panel)
    for (const [label,to] of [[t('左移'),index-1],[t('右移'),index+1]]) {
      button(panel,label,()=>{
        move(index,to)
        manage(to)
      }).disabled = to < 0 || to >= pins.length
    }
    button(panel,t('更换曲线'),()=>open(index))
    button(panel,t('清空位置'),()=>{ pins[index] = null; save(); close() })
  }

  async function quick(pin) {
    const panel = sheet('quick',t('正在读取曲线…'))
    if (!panel) return
    try {
      const item = await gateway.request('profiles/'+encodeURIComponent(pin.id)).catch(err=>{
        if (err.status !== 404) throw err
        return null
      })
      if (!panel.isConnected) return
      if (item?.id === pin.id && (item.visibility ?? 'visible') === 'visible' && Array.isArray(item.profile?.steps)) choose(item)
      else {
        append('p',t('这条曲线已隐藏或移除。'),panel)
        button(panel,t('重新绑定'),()=>open(pins.indexOf(pin)))
      }
    } catch (error) { ui.error(panel,error) }
  }

  function choose(item) {
    const profile = item.profile
    if (!gateway.workflowReady) { close(); notice(() => t('请等待读取当前工作流。'),true); return }
    if (profile.beverage_type === 'espresso') return selectProfile(profile, null, () => remember(item.id), item.id)
    if (ui.changed()) {
      const message = sheet('draft',t('请先处理当前草稿'))
      if (message) append('p',t('请先应用或还原意式草稿，再切换专用方案。'),message)
      return
    }
    const key = fingerprint(gateway.workflow)
    const panel = sheet('special',t(uses[profile.beverage_type]) + ' · ' + shortName(profile.title),t('载入到 Decaid'),async()=>{
      await gateway.loadSpecial(profile,key)
      remember(item.id)
      notice(t('已切换专用方案。请按设备要求在 Decaid 或机头操作。'))
    })
    if (!panel) return
    append('p',t('将替换当前工作流方案。请先核对所需配件、用途和步骤。载入后由机头或对应专用工具执行。'),panel)
    append('p',profile.notes || profile.title,panel)
    for (const [i,step] of profile.steps.entries()) {
      const title = stageName(step,profile.beverage_type)
      const target = t(control[step.pump]) + ' ' + step[step.pump] + ' ' + units[step.pump]
      append('p', (i+1) + ' · ' + title + ' · ' + target + ' · ' + step.seconds + ' s',panel)
    }
  }

  function saveCustom() {
    const plan = ui.draftPlan()
    const issue = checkPlan(plan)
    if (issue) { notice(() => checkPlan(plan),true); close(); return }
    const panel = sheet('custom',t('保存自定义曲线'))
    if (!panel) return
    const name = ui.field(panel,t('曲线名称'),shortName(plan.profile.title) + t(' · 自定义'))
    const notes = ui.field(panel,t('方案说明'),plan.profile.notes,'textarea')
    append('p',t('保存当前分段到曲线库。粉量、整杯目标和豆子随工作流保存。相同分段将沿用已有曲线。'),panel)
    let restore = null
    ui.submit(panel,t('保存到曲线库'),async()=>{
      if (!name.value.trim()) throw Error(t('请填写曲线名称。'))
      const profile = {...copy(plan.profile),title:name.value.trim(),notes:notes.value}
      let parentId = ui.parentProfile()
      if (parentId) {
        try { await gateway.request('profiles/'+encodeURIComponent(parentId)) }
        catch (err) {
          if (err.status!==404) throw err
          parentId = null
        }
      }
      if (!panel.isConnected) return
      const result = await gateway.request('profiles','POST',parentId ? {profile,parentId} : {profile})
      if (!panel.isConnected) return
      if (!result?.profile) throw Error(t('保存结果未确认，请重新读取曲线库。'))
      if (result.visibility === 'hidden' || result.visibility === 'deleted') {
        ui.error(panel,Error(result.visibility === 'hidden' ? t('相同分段的曲线已归档，未加入曲线库。') : t('相同分段的曲线已删除，未加入曲线库。')))
        if (result.visibility === 'hidden' && !result.isDefault && !restore) restore = button(panel,t('查看归档曲线'),()=>versions(result))
        return
      }
      close()
      notice(t('已收录：')+shortName(result.profile.title))
    })
  }

  async function versions(item) {
    const {id,profile} = item
    const path = 'profiles/'+encodeURIComponent(id)
    const panel = sheet('versions',shortName(profile.title))
    if (!panel) return
    button(panel,t('返回曲线库'),()=>open())
    if (profile.beverage_type==='espresso') button(panel,t('复制到草稿'),()=>choose(item))
    if (!item.isDefault) {
      const name = ui.field(panel,t('曲线名称'),profile.title)
      ui.submit(panel,t('重命名'),async()=>{
        const title = name.value.trim()
        if (!title) throw Error(t('请填写曲线名称。'))
        const fresh = await gateway.request(path)
        if (fresh.profile.title!==profile.title) throw Error(t('记录已更新，请重新打开。'))
        const result = await gateway.request(path,'PUT',{profile:{...fresh.profile,title}})
        if (result?.profile?.title!==title) throw Error(t('保存结果未确认，请重新读取曲线库。'))
        for (const pin of pins) if (pin?.id===id) pin.title = title
        save()
        if (panel.isConnected) open()
      })
      const hidden = item.visibility==='hidden'
      const toggle = ui.submit(panel,hidden ? t('恢复到曲线库') : t('归档曲线'),async()=>{
        if (!hidden && !toggle.dataset.confirm) {
          toggle.dataset.confirm = 'true'
          toggle.textContent = t('确认归档')
          return
        }
        await gateway.request(path+'/visibility','PUT',{visibility:hidden?'visible':'hidden'})
        if (panel.isConnected) open()
      })
    }
    append('h3',t('曲线版本'),panel)
    try {
      const family = await gateway.request(path+'/lineage')
      if (!panel.isConnected) return
      for (const row of family) {
        const draft = row.profile
        if (!draft?.steps || row.visibility==='deleted') continue
        const title = (row.id===id ? t('当前 · ') : '')+shortName(draft.title)
        const entry = button(panel,title,()=>choose(row),'journal-row')
        append('small',countLabel(draft.steps.length,'段')+' · '+pretty(baseline({profile:draft}))+' °C · '+row.id.slice(0,8),entry)
        entry.disabled = draft.beverage_type!=='espresso'
      }
      append('small',t('选择版本载入草稿。调整分段后另存为新版本。'),panel)
    } catch (err) { ui.error(panel,err) }
  }

  async function open(slot = null, archived = false) {
    const pinning = Number.isInteger(slot)
    const panel = sheet('profiles', pinning ? t('绑定常用曲线 ') + (slot + 1) : t('曲线库'))
    if (!panel) return
    const toolbar = append('div','',panel,'library-toolbar')
    const search = append('input','',toolbar)
    search.id = 'search'
    search.type = 'search'
    search.placeholder = t('译名、原名或作者')
    search.setAttribute('aria-label',t('搜索曲线'))
    if (!pinning && !checkPlan(ui.draftPlan())) button(toolbar,t('另存当前曲线'),saveCustom)
    if (!pinning) button(toolbar,archived ? t('返回曲线库') : t('已归档'),()=>open(null,!archived))
    const tabs = append('div','',panel,'filters')
    const status = append('p',t('读取中…'),panel)
    const list = append('div','',panel,'profile-list')
    list.id = 'list'
    let filter = archived ? 'all' : 'espresso'
    let usage = null
    const token = ++serial
    let records
    try {
      const loaded = archived ? await gateway.request('profiles?visibility=hidden') : await gateway.profiles(true)
      if (!panel.isConnected || token !== serial) return
      records = loaded.filter(item=>Array.isArray(item.profile?.steps) && (!archived || !item.isDefault))
    } catch (error) {
      if (!panel.isConnected) return
      status.textContent = error.message
      button(panel,t('重新读取'),()=>open(slot,archived))
      return
    }
    const styles = getComputedStyle(list)
    const colors = {line:styles.getPropertyValue('--line'),inlet:styles.getPropertyValue('--inlet'),pressure:styles.getPropertyValue('--pressure')}
    const pending = new Map()
    function paint(canvas) {
      if (!pending.has(canvas) || !canvas.isConnected) return
      observer?.unobserve(canvas)
      paintPreview(canvas,pending.get(canvas),colors)
      pending.delete(canvas)
    }
    const observer = window.IntersectionObserver && new window.IntersectionObserver(entries=>{
      for (const entry of entries) if (entry.isIntersecting) paint(entry.target)
    },{root:panel.parentElement,rootMargin:'300px 0px'})
    const rows = new Map()
    let currentProfile = gateway.workflow?.profileHash
    const groups = new Map(records.map(item=>[item,categoryIds(item.profile)]))
    const queries = new Map()
    let searchTimer
    panel.dispose = ()=>{
      clearTimeout(searchTimer)
      observer?.disconnect()
    }
    function populate() {
      clearTimeout(searchTimer)
      if (!panel.isConnected || token !== serial) return
      const query = searchText(search.value.trim())
      if (currentProfile !== gateway.workflow?.profileHash) {
        currentProfile = gateway.workflow?.profileHash
        for (const [item,row] of rows) {
          const current = item.id === currentProfile
          row.firstElementChild.setAttribute('aria-current',current)
          row.querySelector('strong').textContent = (current ? t('当前 · ') : '')+shortName(item.profile.title)
        }
      }
      const results = records.filter(item => {
        const profile = item.profile
        if (query) {
          if (!queries.has(item)) {
            const names = Object.keys(languageNames).map(locale => shortName(profile.title,locale))
            queries.set(item,searchText([...new Set(names),profile.author].join(' ')))
          }
          if (!queries.get(item).includes(query)) return false
        }
        if (filter === 'all') return true
        if (filter === 'favorites') return stars.has(item.id)
        if (filter === 'recent') return recent.includes(item.id)
        if (filter === 'custom') return !item.isDefault
        return groups.get(item).includes(filter)
      })
      if (filter === 'recent') results.sort((a,b)=>recent.indexOf(a.id)-recent.indexOf(b.id))
      for (const tab of tabs.children) tab.setAttribute('aria-pressed',tab.dataset.category === filter)
      status.textContent = (gateway.demo ? t('离线示例') : 'Decaid') + ' · ' + results.length + ' / ' + countLabel(records.length,'条') + (results.length ? '' : t(' · 暂无匹配'))
      const fragment = document.createDocumentFragment()
      for (const item of results) {
        if (rows.has(item)) {
          fragment.append(rows.get(item))
          continue
        }
        const profile = item.profile
        const row = append('div','',fragment,'profile-row')
        rows.set(item,row)
        const entry = button(row,'',()=>{
          if (!pinning) return choose(item)
          const old = pins.findIndex(pin => pin?.id === item.id)
          if (old >= 0) pins[old] = pins[slot]
          pins[slot] = {id:item.id,title:profile.title}
          save()
          close()
        })
        if (archived) entry.onclick = ()=>versions(item)
        entry.setAttribute('aria-current',item.id === currentProfile)
        const canvas = append('canvas','',entry)
        const chart = preview(canvas,profile)
        pending.set(canvas,chart)
        observer?.observe(canvas)
        const label = append('div','',entry)
        const active = item.id === currentProfile ? t('当前 · ') : ''
        const title = shortName(profile.title)
        append('strong', active + title, label)
        const detail = [profile.title !== title ? profile.title : '', groups.get(item).map(id=>t(categoryLabels[id])).join(' / '), chart.limits]
        append('small', detail.filter(Boolean).join(' · '), label)
        const specs = append('span', '', entry, 'profile-specs')
        append('span', countLabel(profile.steps.length,'段') + ' · ' + pretty(baseline({profile})) + ' °C', specs)
        const used = append('small',profile.author || 'Decaid',specs)
        used.dataset.profileId = item.id
        used.dataset.profileTitle = profile.title
        if (usage) fillUsage(used)
        if (!pinning) {
          const more = button(row,'···',()=>versions(item),'profile-more')
          more.setAttribute('aria-label',t('曲线版本')+' · '+title)
        }
        const fav = button(row,'',()=>{
          if (stars.has(item.id)) stars.delete(item.id)
          else stars.add(item.id)
          save(false)
          showFavorite()
          if (filter==='favorites') populate()
        },'favorite')
        function showFavorite() {
          const active = stars.has(item.id)
          fav.textContent = active ? '★' : '☆'
          fav.setAttribute('aria-label',(active ? t('取消收藏 ') : t('收藏 ')) + title)
        }
        showFavorite()
      }
      list.replaceChildren(fragment)
      if (observer) {
        const firstScreen = Math.min(results.length,Math.ceil(window.innerHeight / 60))
        for (let i=0; i<firstScreen; i++) paint(list.children[i].querySelector('canvas'))
      } else {
        for (const canvas of pending.keys()) paint(canvas)
      }
    }
    for (const [key, label] of Object.entries(categoryLabels)) {
      if (key === 'other' && !records.some(item => groups.get(item).includes(key))) continue
      const tab = button(tabs,t(label),()=>{ filter = key; populate() })
      tab.dataset.category = key
    }
    search.oninput = () => {
      filter = 'all'
      tabs.scrollLeft = 0
      clearTimeout(searchTimer)
      searchTimer = setTimeout(populate,120)
    }
    populate()
    function fillUsage(node) {
      const stats = usage.get(node.dataset.profileId) || usage.get(node.dataset.profileTitle)
      node.textContent = countLabel(stats?.count || 0,'杯')+' · '+t('上次评分')+' '+pretty(stats?.rating)
    }
    if (!pinning) profileUsage(gateway,()=>panel.isConnected && token===serial).then(stats=>{
      if (!panel.isConnected || !stats) return
      usage = stats
      for (const row of rows.values()) fillUsage(row.querySelector('[data-profile-id]'))
    }).catch(()=>{})
  }
  renderSlots()
  return { open: () => open(), manage, renderSlots, snapshot, restore }
}
