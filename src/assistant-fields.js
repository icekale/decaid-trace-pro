import { t } from './i18n.js'
import { endpoint, providers, serviceRequest } from './assistant-api.js'

const protocols = {responses:'OpenAI Responses',chat:'Chat Completions',messages:'Claude Messages',transcribe:'Audio Transcriptions'}

export function serviceFields({append,button,field},container,kind) {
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
  const tokenRow=append('div','',form,'api-token')
  tokenRow.append(token.parentElement)
  const reveal=button(tokenRow,t('显示'),()=>{
    token.type=token.type==='password' ? 'text' : 'password'
    reveal.textContent=token.type==='password' ? t('显示') : t('隐藏')
  })
  function resetToken() {
    token.value=''
    token.type='password'
    reveal.textContent=t('显示')
    reveal.disabled=true
  }
  resetToken()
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
  function restore(config) {
    if (!Object.prototype.hasOwnProperty.call(providers,config.provider) || (config.protocol==='transcribe')!==audio) throw Error('Invalid service')
    serviceRequest(config)
    provider.value=config.provider
    configure()
    protocol.value=config.protocol
    if (config.provider==='relay') base.value=config.base
    if (config.provider==='claude' && ['key','bearer'].includes(config.auth)) auth.value=config.auth
    version.value=config.version==='2023-06-01'?config.version:'2026-10-21'
    model.value=config.model
  }
  function onChange(callback) {
    function change(event) {
      const input=event.target
      if (input===provider && event.type==='change') configure()
      const changed=[provider,base,protocol,version,auth].includes(input)
      if (changed || input===token && !token.value) resetToken()
      reveal.disabled=!token.value
      destination()
      callback(changed,input===token)
    }
    form.addEventListener('input',change)
    form.addEventListener('change',change)
  }
  configure()
  destination()
  return {form,controls,provider,protocol,token,model,reveal,resetToken,route,destination,restore,onChange}
}
