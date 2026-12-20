import { t } from './i18n.js'
import { audioRequest, checkToken, messageRequest, sendRequest, serviceRequest } from './assistant-api.js'
import { serviceStorage } from './assistant-storage.js'
import { serviceFields } from './assistant-fields.js'

function serviceForm(ui,panel,kind,{transcription,settings=false}={}) {
  const {append,button}=ui
  const audio=kind==='audio'
  const serviceKey='trace-pro:'+kind+'-service'
  const container=append('div','',panel,'api-editor')
  const scan=(settings || audio) && !ui.gateway.demo && button(container,t('手机扫码配置'),pair,'api-scan')
  if (scan) scan.hidden=true
  const summary=append('div','',container,'api-summary filters')
  const savedLabel=append('strong','',summary)
  const modify=button(summary,t('修改配置'),()=>{
    invalidate()
    display(false)
    provider.focus()
  })
  const forget=button(summary,t('清除已保存的密钥'),()=>save(true))
  summary.hidden=true
  const {form,controls,provider,protocol,token,model,reveal,resetToken,route,destination,restore,onChange}=serviceFields(ui,container,kind)
  const option=append('label','',container,'setting-row api-remember')
  const description=append('span','',option)
  const title=t('在此设备记住 API Key')
  append('strong',title,description)
  const hint=append('small','',description)
  const remember=append('input','',option)
  remember.type='checkbox'
  remember.setAttribute('role','switch')
  remember.setAttribute('aria-label',title)
  remember.dataset[kind]='remember'
  let storage,saved,busy=false,matching=false,loadFailed=false
  append('small',ui.gateway.demo ? t('密钥或令牌仅在当前面板使用。测试、问答和转写可能计费。') : t('测试、问答和转写可能计费。'),container,'api-fees')
  const actions=append('div','',container,'filters')
  const preview=append('pre','',container,'api-preview')
  const confirm=button(container,t('确认发送'),()=>send(pending),'emphasis')
  const cancel=button(container,t('取消'),()=>invalidate())
  const status=append('p','',container)
  status.setAttribute('role','status')
  const reply=append('p','',container,'api-reply')
  reply.setAttribute('aria-live','polite')
  const accept=audio && button(container,t('追加转写'),()=>transcription.append(reply.textContent))
  let pending,controller,pairing
  function updateActions() {
    if (scan) {
      scan.hidden=!storage || loadFailed
      scan.disabled=busy || !!controller
    }
    for (const node of actions.children) node.disabled=busy || !!controller || (node===saveButton && loadFailed)
  }
  function lock(value) {
    busy=value
    for (const control of Object.values(controls)) control.disabled=value
    protocol.disabled=value || protocol.options.length===1
    reveal.disabled=value || !token.value
    remember.disabled=value || !storage
    modify.disabled=forget.disabled=value
    updateActions()
  }
  function updateOption() {
    token.placeholder=matching && remember.checked ? t('已保存，留空沿用') : ''
    saveButton.hidden=!!ui.gateway.demo || form.hidden || !(settings || remember.checked || saved?.remembered)
    if (!storage) hint.textContent=t('此处无法加密保存，密钥仅在当前面板使用。')
    else if (saved?.remembered && !remember.checked) hint.textContent=t('保存参数后将清除之前的密钥。')
    else hint.textContent=t('加密保存在本机，仅用于此接口。')
  }
  function display(collapsed) {
    form.hidden=collapsed
    option.hidden=collapsed || !!ui.gateway.demo
    summary.hidden=!saved?.remembered
    savedLabel.hidden=!collapsed
    modify.hidden=!collapsed
    forget.hidden=collapsed && !settings
    clear.hidden=collapsed || !token.value
    updateOption()
  }
  function showSettings() {
    matching=remember.checked=!!saved?.remembered
    if (matching) {
      const name=provider.selectedOptions[0].textContent
      savedLabel.textContent=[t('已配置'),name,model.value].join(' · ')
    }
    display(matching)
    destination()
  }
  async function load() {
    if (!ui.gateway.demo) {
      try {
        const legacy=localStorage.getItem(serviceKey)
        if (legacy) restore(JSON.parse(legacy))
      } catch {}
      try {
        if (globalThis.crypto?.subtle && window.indexedDB) {
          storage=serviceStorage(kind,window.indexedDB)
          form.hidden=option.hidden=true
          status.textContent=t('读取中…')
          lock(true)
          saved=await storage.load()
          status.textContent=''
          if (saved) restore(saved.config)
        }
      } catch {
        loadFailed=true
        storage=saved=null
        status.textContent=t('无法读取已保存的密钥，请重新打开或输入密钥。')
      }
    }
    showSettings()
    lock(false)
  }
  function invalidate() {
    pairing?.abort()
    controller?.abort()
    controller=null
    pending=null
    confirm.hidden=preview.hidden=cancel.hidden=true
    if (audio) accept.hidden=true
    preview.textContent=status.textContent=reply.textContent=''
    updateActions()
  }
  onChange((changed,editingToken)=>{
    if (changed) {
      clear.hidden=true
      if (matching) remember.checked=false
      matching=false
      updateOption()
    }
    if (editingToken) clear.hidden=!token.value
    invalidate()
  })
  remember.onchange=()=>{
    invalidate()
    updateOption()
  }
  function prepare(build) {
    if (controller || busy) return
    invalidate()
    try {
      pending=build(route())
      const body=audio ? [...pending.body.entries()].map(([key,value])=>[key,key==='file'?value.name+' · '+value.size+' B':value]) : pending.body
      const lines=[pending.url]
      for (const [name,value] of Object.entries(pending.headers)) {
        if (name.startsWith('anthropic-')) lines.push(name+': '+value)
      }
      preview.textContent=[...lines,JSON.stringify(body,null,2)].join('\n')
      preview.hidden=confirm.hidden=cancel.hidden=false
      confirm.scrollIntoView({block:'nearest'})
    } catch (error) { status.textContent=error.message }
  }
  async function send(request) {
    if (!request || controller || busy || !container.isConnected || ui.gateway.canStop || document.hidden) return
    const original=transcription?.target.value
    const current=new AbortController()
    controller=current
    status.textContent=t('读取中…')
    reply.textContent=''
    updateActions()
    confirm.hidden=true
    cancel.hidden=false
    try {
      let credential=token.value.trim()
      if (!credential && matching && remember.checked) {
        try { credential=await storage.unlock(request,saved.revision) }
        catch {
          if (current===controller) {
            display(false)
            status.textContent=t('无法读取已保存的密钥，请重新打开或输入密钥。')
          }
          return
        }
        if (current!==controller || !container.isConnected || document.hidden || ui.gateway.canStop) return
      }
      const result=await sendRequest(request,credential,current)
      if (current!==controller || !container.isConnected || document.hidden || ui.gateway.canStop) return
      const usage=result.tokens==null ? '' : ' · '+result.tokens+' tokens'
      status.textContent=request.model+usage
      if (audio && original===transcription.target.value) transcription.append(result.text)
      else {
        reply.textContent=result.text
        if (audio) accept.hidden=false
      }
    } catch (error) {
      if (current!==controller) return
      if ([401,403].includes(error.status)) {
        resetToken()
        display(false)
      }
      status.textContent=error.message
    } finally {
      if (current===controller) {
        controller=null
        pending=null
        cancel.hidden=preview.hidden=true
        preview.textContent=''
        updateActions()
      }
    }
  }
  function close() {
    invalidate()
    resetToken()
    clear.hidden=true
  }
  const clear=button(actions,t('清空输入的密钥'),close)
  clear.hidden=true
  if (!audio) button(actions,t('测试问答'),()=>{
    invalidate()
    try { send(messageRequest(route(),'Reply only OK.',[],true)) }
    catch (error) { status.textContent=error.message }
  })
  const saveButton=button(actions,t('保存参数'),()=>save(false),settings?'emphasis':'')
  async function pair() {
    if (busy || controller || !storage || document.hidden || ui.gateway.canStop) return
    invalidate()
    const current=new AbortController()
    pairing=current
    lock(true)
    const view=append('section','',panel,'api-pair')
    container.hidden=true
    current.signal.addEventListener('abort',()=>{
      pairing=null
      view.remove()
      container.hidden=false
      lock(false)
    },{once:true})
    try {
      const {scanService}=await import('./assistant-scan.js')
      if (current.signal.aborted) return
      const result=await scanService(ui,view,kind,current)
      if (!result || current.signal.aborted || !view.isConnected || document.hidden || ui.gateway.canStop) return
      current.abort()
      await save(false,result)
    } catch (error) {
      if (!current.signal.aborted) status.textContent=error.localize?.() || t('配对失败，请检查 Wi-Fi 后重新扫码。')
    } finally { current.abort() }
  }
  async function save(remove,paired) {
    if (busy || loadFailed || ui.gateway.demo || !container.isConnected) return
    const config=paired?.config ?? (remove ? saved.config : route())
    invalidate()
    const keep=!!paired || !remove && remember.checked
    const value=paired?.token ?? (keep ? token.value.trim() : '')
    try {
      serviceRequest(config)
      if (keep && (value || !matching)) checkToken(value)
    }
    catch (error) { status.textContent=error.message; return }
    lock(true)
    try {
      if (storage) {
        saved=await storage.save(config,keep && !value ? null : value,saved?.revision ?? 0)
        try { localStorage.removeItem(serviceKey) } catch {}
      } else {
        localStorage.setItem(serviceKey,JSON.stringify(config))
      }
      if (keep || remove) resetToken()
      if (remove || paired) restore(config)
      showSettings()
      if (remove) status.textContent=t('已清除本机密钥。')
      else if (keep) status.textContent=t('密钥已加密保存在本机。')
      else status.textContent=t('仅保存了服务参数，密钥仅在当前面板使用。')
    } catch { status.textContent=t('无法保存更改，请重新打开并检查本机存储。') }
    finally { lock(false) }
  }
  invalidate()
  load()
  return {actions,prepare,invalidate,close}
}

export function configureService(ui,panel) {
  ui.append('h3',t('在线服务设置'),panel)
  const service=serviceForm(ui,panel,'chat',{settings:true})
  panel.dispose=panel.interrupt=service.close
}

export function assistant(ui) {
  const {append,button,field}=ui
  let talk,voice
  function audio(container,target) {
    if (voice?.target===target) {
      voice.close()
      return
    }
    voice?.close()
    const panel=append('section','',container,'brew-service')
    append('h3',t('转写录音'),panel)
    const source=field(panel,t('选择音频'),'','file')
    source.accept='audio/*'
    const service=serviceForm(ui,panel,'audio',{transcription:{target,append:appendTranscript}})
    source.onchange=service.invalidate
    function close() {
      service.close()
      source.value=''
      panel.remove()
      voice=null
    }
    function appendTranscript(text) {
      if (!text || !panel.isConnected || document.hidden || ui.gateway.canStop) return
      close()
      target.value=[target.value,text].filter(Boolean).join('\n')
      target.dispatchEvent(new window.Event('input',{bubbles:true}))
      target.focus()
      target.scrollIntoView({block:'nearest'})
    }
    button(service.actions,t('预览请求'),()=>service.prepare(route=>audioRequest(route,source.files?.[0])))
    button(service.actions,t('收起'),close)
    voice={target,close,interrupt:()=>{service.close();source.value=''}}
    source.scrollIntoView({block:'nearest'})
  }
  function chat(container,context) {
    if (talk) {
      talk.target.focus()
      talk.target.scrollIntoView({block:'nearest'})
      return
    }
    const panel=append('section','',container,'brew-service')
    const heading=append('div','',panel,'pair-key')
    append('h3',t('对话助手'),heading)
    button(heading,t('收起'),()=>{
      if (voice?.target===question) voice.close()
      talk.close()
    })
    button(panel,t('怎样读这杯？'),()=>{local.hidden=!local.hidden})
    const local=append('p','',panel,'local-answer')
    local.hidden=true
    const question=field(panel,t('用输入法麦克风听写或打字'),'','textarea')
    question.classList.add('chat-question')
    question.maxLength=2000
    if (context.goal) {
      const goal=t('口味目标')+' · '+context.goal
      const include=button(panel,t('把口味目标加入问题'),()=>{
        if (question.value.includes(goal)) return
        const next=[question.value,goal].filter(Boolean).join('\n')
        if (next.length<=question.maxLength) {
          question.value=next
          question.dispatchEvent(new window.Event('input',{bubbles:true}))
        }
        question.focus()
      })
      include.dataset.chat='goal'
    }
    button(panel,t('转写录音'),()=>audio(clip,question))
    const clip=append('div','',panel)
    const scopeRow=append('label','',panel,'form-row')
    append('span',t('发送范围'),scopeRow)
    const scope=append('select','',scopeRow,'entry')
    scope.dataset.chat='scope'
    const dates=append('small','',panel)
    const service=serviceForm(ui,panel,'chat')
    function refresh(next) {
      service.invalidate()
      context=next
      local.textContent=next.answer
      scope.replaceChildren()
      dates.textContent=''
      append('option',t('只发问题'),scope).value='question'
      if (next.shots.length===2) append('option',t('两杯摘要'),scope).value='pair'
      if (next.shots.length===1) append('option',t('本杯摘要'),scope).value='single'
      if (next.group?.length>1) append('option',t('同组最近 {n} 杯摘要',{n:next.group.length}),scope).value='group'
    }
    refresh(context)
    question.oninput=service.invalidate
    scope.onchange=()=>{
      service.invalidate()
      dates.textContent=scope.value==='group' ? context.dates.map((date,i)=>'#'+(i+1)+' '+date).join(' · ') : ''
    }
    button(service.actions,t('预览请求'),()=>service.prepare(route=>{
      if (!question.value.trim()) throw Error(t('请先输入问题。'))
      if (scope.value==='group') return messageRequest(route,question.value.trim(),context.group,false,true)
      return messageRequest(route,question.value.trim(),scope.value==='question'?[]:context.shots)
    }),'emphasis')
    talk={target:question,refresh,interrupt:service.close,close:()=>{
      service.close()
      panel.remove()
      talk=null
    }}
    question.focus()
    heading.scrollIntoView({block:'start'})
  }
  function close() {
    voice?.close()
    talk?.close()
  }
  function interrupt() {
    voice?.interrupt()
    talk?.interrupt()
  }
  return {chat,audio,close,interrupt,refresh:context=>talk?.refresh(context)}
}
