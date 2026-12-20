import { localizedError, t } from './i18n.js'
import { serviceRequest } from './assistant-api.js'
import { createPairing, localAddress } from './assistant-pair.js'
import { encodeQR } from './pair-libs.js'

function drawCode(canvas,url) {
  const grid=encodeQR(url,'raw',{border:4,ecc:'medium'})
  const size=6
  canvas.width=canvas.height=grid.length*size
  canvas.setAttribute('aria-label',t('手机扫码配置'))
  const context=canvas.getContext('2d')
  context.fillStyle='#fff'
  context.fillRect(0,0,canvas.width,canvas.height)
  context.fillStyle='#000'
  grid.forEach((row,y)=>row.forEach((dark,x)=>{
    if (dark) context.fillRect(x*size,y*size,size,size)
  }))
}

export async function scanService({append,button,gateway},view,kind,controller) {
  const {signal}=controller
  const details=append('div','',view)
  const status=append('p',t('读取中…'),view)
  status.setAttribute('role','status')
  const actions=append('div','',view,'filters')
  button(actions,t('取消配对'),()=>controller.abort())
  const info=await gateway.request('info','GET',undefined,5000,signal)
  if (signal.aborted) return
  const address=info?.localIp || location.hostname
  if (!localAddress(address)) throw localizedError('未获取到平板局域网地址，请连接 Wi-Fi 后重试。')
  const session=createPairing(kind,location.href,address)
  const expires=Date.now()+180000
  const request=()=>gateway.request(session.path,'GET',undefined,4000,signal)
  let removed=false
  function remove() {
    if (removed) return
    removed=true
    session.destroy()
    gateway.request(session.path,'DELETE').catch(()=>{})
  }
  try {
    await gateway.request(session.path,'POST',{expires},5000,signal)
    if (signal.aborted) return
    drawCode(append('canvas','',details),session.url)
    append('p',t('请连接同一可信 Wi-Fi，用手机相机扫码。'),details)
    view.scrollIntoView({block:'nearest'})
    return await new Promise((resolve,reject)=>{
      let pollTimer,remainingTimer
      const expired=()=>Date.now()>=expires
      const end=()=>reject(localizedError('配对已结束，请重新扫码。'))
      const timeout=setTimeout(end,Math.max(0,expires-Date.now()))
      const clean=()=>{
        clearTimeout(pollTimer)
        clearTimeout(timeout)
        clearTimeout(remainingTimer)
        remove()
        resolve()
      }
      signal.addEventListener('abort',clean,{once:true})
      function remaining() {
        const seconds=Math.max(0,Math.ceil((expires-Date.now())/1000))
        status.textContent=t('二维码剩余 {time}',{time:Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')})
        if (seconds) remainingTimer=setTimeout(remaining,1000)
      }
      function review({config,token,code}) {
        clearTimeout(remainingTimer)
        details.replaceChildren()
        const service=serviceRequest(config)
        append('strong',t('核对码 {code}',{code}),details)
        append('p',t('请核对手机上的数字、接口和模型。确认后将加密保存在平板上。'),details)
        append('span',service.url,details,'api-address')
        status.textContent=t('模型')+' · '+service.model
        const confirm=button(actions,t('确认并保存'),()=>{
          if (expired()) end()
          else resolve({config,token})
        },'emphasis')
        actions.prepend(confirm)
        view.scrollIntoView({block:'nearest'})
      }
      async function poll() {
        try {
          if (expired() || !view.isConnected || document.hidden || gateway.canStop) return end()
          const packet=await request()
          if (signal.aborted) return
          if (!packet || expired()) return end()
          if (packet.expires===expires) pollTimer=setTimeout(poll,1000)
          else {
            const received=session.open(packet)
            remove()
            review(received)
          }
        } catch (error) { reject(error) }
      }
      remaining()
      pollTimer=setTimeout(poll,1000)
    })
  } finally { remove() }
}
