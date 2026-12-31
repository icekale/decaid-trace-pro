import { detailsKey, memoryKey, storedMemory } from './dial-storage.js'
import { t } from './i18n.js'

const sharingKey='trace-pro:quality-lab:v1'
const path='store/trace-pro-quality-lab-v1/'

function state() {
  const value=window.localStorage.getItem(sharingKey)
  return /^-?[a-f0-9]{32}$/.test(value) ? value : ''
}

function names(values) {
  const labels=values.map(value=>value?.trim()).filter(name=>
    name && name.length<=120 && !/[\p{C}\p{Z}]/u.test(name.replaceAll(' ','')))
  return [...new Set(labels)].sort()
}

function snapshot() {
  const store=window.localStorage
  const memory=storedMemory(store.getItem(memoryKey),store.getItem(detailsKey))
  return {
    bags:names(memory?.people.map(person=>person.bag) || []),
    grinders:names(memory?.mills.map(mill=>mill.name) || [])
  }
}

export function shareDialNames(currentGateway) {
  let last=''
  let message=''
  let running=false
  let pending=false
  let retry

  function render() {
    const field=document.querySelector('[name=qualityLabSync]')
    if (!field) return
    const status=document.getElementById('qualityLabStatus')
    try { field.checked=state().length===32 } catch { field.checked=false }
    status.textContent=message
    status.hidden=!message
  }

  function toggle(enabled) {
    try {
      const id=state().replace(/^-/,'') || Array.from(window.crypto.getRandomValues(new Uint8Array(16)),
        byte=>byte.toString(16).padStart(2,'0')).join('')
      window.localStorage.setItem(sharingKey,enabled ? id : '-'+id)
    } catch {
      message=t('无法保存同步设置，请检查浏览器存储。')
      render()
      return
    }
    last=''
    render()
    sync()
  }

  function pause() {
    clearTimeout(retry)
    last=''
  }

  async function sync() {
    clearTimeout(retry)
    if (running) {
      pending=true
      return
    }
    const gateway=currentGateway()
    if (gateway.demo || document.hidden) return
    running=true
    try {
      const key=state()
      message=''
      if (!key) return
      const removing=key.startsWith('-')
      const id=removing ? key.slice(1) : key
      const data=removing ? undefined : snapshot()
      const signature=id+JSON.stringify(data)
      if (removing || signature!==last) {
        message=t('正在更新 Decaid 共享名单…')
        render()
        await gateway.request(path+id,removing ? 'DELETE' : 'POST',data)
        if (removing) {
          if (state()===key) window.localStorage.removeItem(sharingKey)
          last=''
        } else {
          last=signature
          const current=state()
          if (current!==key) {
            if (current!=='-'+id) await gateway.request(path+id,'DELETE')
            pending=true
          }
        }
      }
      message=removing ? '' : t('已共享到 Decaid，Quality Lab 将在下次同步时读取。')
    } catch (error) {
      last=''
      if (error.damaged!==undefined) message=error.message
      else {
        message=t('共享名单更新失败，稍后自动重试。')
        if (!document.hidden && gateway.online) retry=setTimeout(sync,30000)
      }
    } finally {
      running=false
      render()
      if (pending) {
        pending=false
        void sync()
      }
    }
  }

  window.addEventListener('trace-pro-dial-changed',sync)
  window.addEventListener('storage',event=>{
    if (event.key===sharingKey) last=''
    if ([sharingKey,memoryKey,detailsKey,null].includes(event.key)) sync()
  })
  return {toggle,sync,pause,render}
}
