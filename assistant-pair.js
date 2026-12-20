import { language } from './i18n.js'
import { checkToken, providers, serviceRequest } from './assistant-api.js'
import { nacl } from './pair-libs.js'

function encode(bytes) {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')
}

function decode(value,length) {
  if (typeof value!=='string' || value.length>32768 || !/^[\w-]+$/.test(value)) throw Error('Invalid packet')
  const bytes=Uint8Array.from(atob(value.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0))
  if (length && bytes.length!==length) throw Error('Invalid length')
  return bytes
}

export function localAddress(host) {
  if (typeof host!=='string') return false
  const parts=host.split('.')
  if (parts.length!==4 || !parts.every(n=>/^(0|[1-9]\d{0,2})$/.test(n) && +n<=255)) return false
  const [a,b]=parts.map(Number)
  return a===10 || a===192 && b===168 || a===172 && b>=16 && b<=31
}

function checkedConfig(kind,config,token) {
  const {provider,protocol,model,base,auth,version}=config
  if (typeof provider!=='string' || !Object.prototype.hasOwnProperty.call(providers,provider) ||
      (protocol==='transcribe')!==(kind==='audio') || typeof token!=='string' || token.length>8192 ||
      typeof model!=='string' || /[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(model)) throw Error('Invalid configuration')
  checkToken(token)
  const result={provider,protocol,model:model.trim(),base:provider==='relay'?base.trim():'',
    version:version==='2023-06-01'?version:'2026-10-21'}
  if (provider==='claude') result.auth=['key','bearer'].includes(auth)?auth:'auto'
  serviceRequest(result)
  return result
}

export function readPairing(fragment) {
  const parts=fragment.slice(1).split('.')
  const [kind,locale,id,proof]=parts
  if (parts.length!==4 || !['audio','chat'].includes(kind)) throw Error('Invalid session')
  decode(proof,16)
  return {kind,locale,proof,publicKey:decode(id,nacl.box.publicKeyLength),path:'store/trace-pro-pair/'+id}
}

export function createPairing(kind,origin,address) {
  const url=new URL('/phone.html',origin)
  if (!localAddress(address) || url.protocol!=='http:') throw Error('Invalid LAN address')
  url.hostname=address
  const keys=nacl.box.keyPair()
  const proof=encode(nacl.randomBytes(16))
  url.hash=[kind,language,encode(keys.publicKey),proof].join('.')
  const {path}=readPairing(url.hash)
  let active=true
  function destroy() {
    keys.secretKey.fill(0)
    active=false
  }
  function open(packet) {
    if (!active) throw Error('Closed session')
    const bytes=nacl.box.open(decode(packet.box),decode(packet.nonce,nacl.box.nonceLength),
      decode(packet.sender,nacl.box.publicKeyLength),keys.secretKey)
    if (!bytes) throw Error('Invalid packet')
    let data
    try { data=JSON.parse(new TextDecoder().decode(bytes)) }
    finally { bytes.fill(0) }
    if (data.proof!==proof || data.kind!==kind || typeof data.code!=='string' || !/^\d{6}$/.test(data.code)) throw Error('Wrong session')
    const config=checkedConfig(kind,data.config,data.token)
    destroy()
    return {config,token:data.token,code:data.code}
  }
  return {url:url.href,path,open,destroy}
}

export function sealPairing({kind,proof,publicKey},route,token) {
  const config=checkedConfig(kind,route,token)
  const code=String(new DataView(nacl.randomBytes(4).buffer).getUint32(0)%1000000).padStart(6,'0')
  const message=new TextEncoder().encode(JSON.stringify({kind,proof,config,token,code}))
  const keys=nacl.box.keyPair()
  const nonce=nacl.randomBytes(nacl.box.nonceLength)
  try {
    const box=nacl.box(message,nonce,publicKey,keys.secretKey)
    return {packet:{sender:encode(keys.publicKey),nonce:encode(nonce),box:encode(box)},code}
  } finally {
    keys.secretKey.fill(0)
    message.fill(0)
  }
}
