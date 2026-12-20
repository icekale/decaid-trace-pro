import { checkToken, serviceRequest } from './assistant-api.js'

function openDatabase(factory) {
  return new Promise((resolve,reject)=>{
    const open=factory.open('trace-pro:assistant',1)
    open.onupgradeneeded=()=>open.result.createObjectStore('services')
    open.onerror=()=>reject(open.error)
    open.onsuccess=()=>resolve(open.result)
  })
}

function binding(kind,request) {
  const {provider,protocol,url,auth,headers}=request
  return JSON.stringify([kind,provider,protocol,url,auth,headers['anthropic-version']])
}

function parameters(iv,destination) {
  return {name:'AES-GCM',iv,additionalData:new TextEncoder().encode(destination)}
}

async function encrypt(token,destination) {
  checkToken(token)
  const key=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt'])
  const iv=crypto.getRandomValues(new Uint8Array(12))
  const ciphertext=await crypto.subtle.encrypt(parameters(iv,destination),key,new TextEncoder().encode(token))
  return {key,iv,ciphertext}
}

function settings(record) {
  if (!record) return null
  return {config:record.config,revision:record.revision,remembered:!!record.secret}
}

export function serviceStorage(kind,factory) {
  async function transaction(update) {
    const db=await openDatabase(factory)
    try {
      return await new Promise((resolve,reject)=>{
        const tx=db.transaction('services',update?'readwrite':'readonly')
        const store=tx.objectStore('services')
        const read=store.get(kind)
        let record
        tx.oncomplete=()=>resolve(record)
        tx.onabort=()=>reject(tx.error)
        read.onsuccess=()=>{
          record=read.result
          if (!update) return
          try {
            record=update(record)
            store.put(record,kind)
          } catch (error) {
            tx.abort()
            reject(error)
          }
        }
      })
    } finally { db.close() }
  }

  async function save(config,token,revision) {
    const request=serviceRequest(config)
    if ((request.protocol==='transcribe')!==(kind==='audio')) throw Error('Wrong service')
    const destination=binding(kind,request)
    const secret=token && await encrypt(token,destination)
    const record=await transaction(previous=>{
      if ((previous?.revision ?? 0)!==revision) throw Error('Service changed')
      const next={config,revision:revision+1}
      if (token===null) {
        if (!previous?.secret || binding(kind,serviceRequest(previous.config))!==destination) throw Error('Service changed')
        next.secret=previous.secret
      } else if (secret) next.secret=secret
      return next
    })
    return settings(record)
  }

  async function unlock(request,revision) {
    const record=await transaction()
    const destination=binding(kind,request)
    if (!record?.secret || record.revision!==revision || binding(kind,serviceRequest(record.config))!==destination) throw Error('Service changed')
    const {key,iv,ciphertext}=record.secret
    const bytes=await crypto.subtle.decrypt(parameters(iv,destination),key,ciphertext)
    return new TextDecoder().decode(bytes)
  }

  return {load:async()=>settings(await transaction()),save,unlock}
}
