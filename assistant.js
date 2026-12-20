import { t } from './i18n.js'
import { audioRequest, endpoint, messageRequest, providers, sendRequest } from './assistant-api.js'

const serviceKey='trace-pro:chat-service'
const protocols = {responses:'OpenAI Responses',chat:'Chat Completions',messages:'Claude Messages',transcribe:'Audio Transcriptions'}

function serviceForm(ui,container,kind,transcription) {
  const {append,button,field}=ui
  const audio=kind==='audio'
  const form=append('div','',container,'api-config')
  const select=(label,choices)=>{
    const row=append('label','',form,'form-row')
    append('span',label,row)
    const control=append('select','',row,'entry')
    for (const [key,text] of Object.entries(choices)) append('option',text,control).value=key
    return control
  }
  const provider=select(t('服务'),{openai:'OpenAI',...(!audio && {deepseek:'DeepSeek',claude:'Claude'}),relay:t('自建中转')})
  const protocol=select(t('接口协议'),{})
  const version=select('anthropic-version',{'2026-10-21':'2026-10-21','2023-06-01':'2023-06-01'})
  const auth=!audio && select(t('认证方式'),{auto:t('自动识别'),key:'x-api-key',bearer:'Bearer'})
  const base=field(form,t('根地址'),'','url')
  base.placeholder='https://relay.example/v1'
  const model=field(form,t('模型'),'')
  const token=field(form,t('API 密钥或令牌'),'','password')
  token.autocomplete='one-time-code'
  for (const input of [model,base,token]) {
    input.spellcheck=false
    input.autocapitalize='off'
  }
  const controls={provider,protocol,version,base,model,token}
  if (auth) controls.auth=auth
  for (const [name,control] of Object.entries(controls)) control.dataset[kind]=name
  const url=append('small','',container,'api-destination')
  const route=()=>({provider:provider.value,protocol:protocol.value,version:version.value,base:base.value,model:model.value,
    ...(provider.value==='claude' && {auth:auth.value})})
  function configure() {
    const service=providers[provider.value]
    if (auth) auth.value='auto'
    base.value=''
    base.parentElement.hidden=provider.value!=='relay'
    model.value=audio && provider.value==='openai' ? 'gpt-transcribe' : service.model
    protocol.replaceChildren()
    for (const id of service.protocols) {
      if ((id==='transcribe')===audio) append('option',protocols[id],protocol).value=id
    }
    protocol.disabled=protocol.options.length===1
  }
  function destination() {
    if (auth) auth.parentElement.hidden=provider.value!=='claude'
    version.parentElement.hidden=protocol.value!=='messages'
    try { url.textContent=endpoint(route()) }
    catch (error) { url.textContent=error.message }
  }
  configure()
  if (!audio && !ui.gateway.demo) {
    let saved
    try { saved=JSON.parse(localStorage.getItem(serviceKey)) } catch {}
    if (saved && Object.prototype.hasOwnProperty.call(providers,saved.provider) && saved.protocol!=='transcribe') {
      try {
        messageRequest(saved,'',[],true)
        provider.value=saved.provider
        configure()
        protocol.value=saved.protocol
        if (saved.provider==='relay') base.value=saved.base
        if (saved.provider==='claude' && ['key','bearer'].includes(saved.auth)) auth.value=saved.auth
        version.value=saved.version==='2023-06-01'?saved.version:'2026-10-21'
        model.value=saved.model
      } catch {}
    }
  }
  destination()
  append('p',t('密钥或令牌仅在当前面板使用。测试、问答和转写可能计费。'),container)
  const actions=append('div','',container,'filters')
  const preview=append('pre','',container,'api-preview')
  const confirm=button(container,t('确认发送'),()=>send(pending),'emphasis')
  const cancel=button(container,t('取消'),()=>invalidate())
  const status=append('p','',container)
  status.setAttribute('role','status')
  const reply=append('p','',container,'api-reply')
  reply.setAttribute('aria-live','polite')
  const accept=audio && button(container,t('追加转写'),()=>transcription.append(reply.textContent))
  let pending,controller
  function invalidate() {
    controller?.abort()
    controller=null
    pending=null
    confirm.hidden=preview.hidden=cancel.hidden=true
    if (audio) accept.hidden=true
    preview.textContent=status.textContent=reply.textContent=''
    for (const node of actions.children) node.disabled=false
  }
  function change(event) {
    const input=event.target
    if (input===provider && event.type==='change') configure()
    if ([provider,base,protocol,version,auth].includes(input)) token.value=''
    destination()
    invalidate()
  }
  form.addEventListener('change',change)
  form.addEventListener('input',change)
  function prepare(build) {
    if (controller) return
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
    if (!request || controller || !container.isConnected || ui.gateway.canStop || document.hidden) return
    const original=transcription?.target.value
    const current=new AbortController()
    controller=current
    status.textContent=t('读取中…')
    reply.textContent=''
    for (const node of actions.children) node.disabled=true
    confirm.hidden=true
    cancel.hidden=false
    try {
      const result=await sendRequest(request,token.value.trim(),current)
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
      if ([401,403].includes(error.status)) token.value=''
      status.textContent=error.message
    } finally {
      if (current===controller) {
        controller=null
        pending=null
        cancel.hidden=preview.hidden=true
        preview.textContent=''
        for (const node of actions.children) node.disabled=false
      }
    }
  }
  function close() {
    invalidate()
    token.value=''
  }
  invalidate()
  button(actions,t('清除密钥或令牌'),close)
  if (!audio) button(actions,t('测试问答'),()=>{
    invalidate()
    try { send(messageRequest(route(),'Reply only OK.',[],true)) }
    catch (error) { status.textContent=error.message }
  })
  function save() {
    const config=route()
    invalidate()
    try { messageRequest(config,'',[],true) }
    catch (error) { status.textContent=error.message; return }
    try {
      localStorage.setItem(serviceKey,JSON.stringify(config))
      status.textContent=t('已保存到本机。')
    } catch { status.textContent=t('本机存储空间不足，标记未保存。') }
  }
  return {actions,prepare,invalidate,close,save}
}

export function configureService(ui,panel) {
  ui.append('h3',t('在线服务设置'),panel)
  const service=serviceForm(ui,panel,'chat')
  if (!ui.gateway.demo) ui.button(service.actions,t('保存参数'),service.save,'emphasis')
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
    const service=serviceForm(ui,panel,'audio',{target,append:appendTranscript})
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
    button(panel,t('转写录音'),()=>audio(clip,question))
    const clip=append('div','',panel)
    const scopeRow=append('label','',panel,'form-row')
    append('span',t('发送范围'),scopeRow)
    const scope=append('select','',scopeRow,'entry')
    scope.dataset.chat='scope'
    const service=serviceForm(ui,panel,'chat')
    function refresh(next) {
      service.invalidate()
      context=next
      local.textContent=next.answer
      scope.replaceChildren()
      append('option',t('只发问题'),scope).value='question'
      if (next.shots.length===2) append('option',t('两杯摘要'),scope).value='pair'
      if (next.shots.length===1) append('option',t('本杯摘要'),scope).value='single'
    }
    refresh(context)
    question.oninput=scope.onchange=service.invalidate
    button(service.actions,t('预览请求'),()=>service.prepare(route=>{
      if (!question.value.trim()) throw Error(t('请先输入问题。'))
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
