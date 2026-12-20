import { language, setLanguage, t } from './i18n.js'
import { Gateway } from './gateway.js'
import { serviceFields } from './assistant-fields.js'
import { checkToken, serviceRequest } from './assistant-api.js'
import { localAddress, readPairing, sealPairing } from './assistant-pair.js'

function append(tag,text,parent,className='') {
  const node=parent.ownerDocument.createElement(tag)
  node.className=className
  node.textContent=text
  parent.append(node)
  return node
}

function button(parent,label,click) {
  const node=append('button',label,parent)
  node.type='button'
  node.onclick=click
  return node
}

function field(parent,label,value,type='text') {
  const row=append('label','',parent,'form-row')
  append('span',label,row)
  const node=append('input','',row,'entry')
  node.type=type
  node.value=value
  return node
}

export async function setupPhone(view) {
  const {document,location}=view
  const fragment=location.hash
  view.history.replaceState(null,'',location.pathname)
  const heading=document.querySelector('h1')
  const settings=document.querySelector('#settings')
  const notice=document.querySelector('#notice')
  const error=document.querySelector('#error')
  let target
  try { target=readPairing(fragment) } catch {}
  setLanguage(target?.locale,view.navigator.language)
  document.documentElement.lang=language
  heading.textContent=target?.kind==='audio'?t('转写录音'):t('在线服务设置')
  document.title=heading.textContent+' · Trace Pro'
  const closed=t('配对已结束，请重新扫码。')
  const failure=t('配对失败，请检查 Wi-Fi 后重新扫码。')
  if (!target || !localAddress(location.hostname) || location.protocol!=='http:') {
    notice.textContent=closed
    return
  }
  const gateway=new Gateway(location.origin,()=>{})
  gateway.online=true
  const controller=new AbortController()
  const request=(method,body)=>gateway.request(target.path,method,body,5000,controller.signal)
  let timeout,resetToken,expires,deadline
  function finish(message) {
    clearTimeout(timeout)
    controller.abort()
    resetToken?.()
    settings.replaceChildren()
    notice.textContent=message
    error.textContent=''
    view.removeEventListener('pagehide',leave)
  }
  const leave=()=>finish(closed)
  view.addEventListener('pagehide',leave)
  notice.textContent=t('读取中…')
  timeout=setTimeout(()=>finish(failure),5000)
  try {
    const [slot,clock]=await Promise.all([
      request('GET'),
      view.fetch(location.pathname,{method:'HEAD',cache:'no-store',credentials:'omit',redirect:'error',signal:controller.signal})
    ])
    if (controller.signal.aborted) return
    clearTimeout(timeout)
    const tabletTime=Date.parse(clock.headers.get('Date')) || Date.now()
    expires=slot?.expires
    if (!Number.isSafeInteger(expires) || expires<=tabletTime) return leave()
    const remaining=Math.min(180000,expires-tabletTime)
    deadline=Date.now()+remaining
    timeout=setTimeout(leave,remaining)
  } catch {
    if (!controller.signal.aborted) finish(failure)
    return
  }
  notice.textContent=t('请在可信 Wi-Fi 下填写，发送后在平板上确认。')
  const fields=serviceFields({append,button,field},settings,target.kind)
  resetToken=fields.resetToken
  fields.onChange(()=>{error.textContent=''})
  const send=button(settings,t('发送到平板'),submit)
  send.id='send'
  async function submit() {
    if (send.disabled || controller.signal.aborted) return
    const route=fields.route()
    const token=fields.token.value.trim()
    let service
    try {
      service=serviceRequest(route)
      checkToken(token)
    } catch (issue) {
      error.textContent=issue.message
      return
    }
    error.textContent=''
    send.disabled=true
    send.textContent=t('发送中…')
    for (const node of settings.querySelectorAll('input,select,button')) node.disabled=true
    try {
      const {packet,code}=sealPairing(target,route,token)
      resetToken()
      const slot=await request('GET')
      if (controller.signal.aborted) return
      if (slot?.expires!==expires || deadline<=Date.now()) return leave()
      await request('POST',packet)
      if (controller.signal.aborted) return
      finish(t('已发送，请在平板上核对并保存。'))
      append('strong',t('核对码 {code}',{code}),settings)
      append('div',service.url,settings,'api-destination')
      append('p',t('模型')+' · '+service.model,settings)
    } catch { if (!controller.signal.aborted) finish(failure) }
  }
}

if (typeof window!=='undefined') setupPhone(window)
