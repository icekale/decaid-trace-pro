import { test } from 'node:test'
import assert from 'node:assert/strict'
import { IDBFactory } from 'fake-indexeddb'
import { messageRequest, audioRequest } from '../src/assistant-api.js'
import { serviceStorage } from '../src/assistant-storage.js'

const openai={provider:'openai',protocol:'responses',model:'coffee'}
const relay={provider:'relay',protocol:'responses',model:'coffee',base:'https://relay.example/team/v1'}
const claude={provider:'claude',protocol:'messages',auth:'auto',version:'2023-06-01',model:'coffee'}
const sample='temporary-test-value'
const request=config=>messageRequest(config,'OK')

async function inspect(factory,kind,modify) {
  const db=await new Promise((resolve,reject)=>{
    const open=factory.open('trace-pro:assistant')
    open.onsuccess=()=>resolve(open.result)
    open.onerror=()=>reject(open.error)
  })
  try {
    return await new Promise((resolve,reject)=>{
      const transaction=db.transaction('services','readwrite')
      const store=transaction.objectStore('services')
      const read=store.get(kind)
      read.onsuccess=()=>{
        if (modify) store.put(modify(read.result),kind)
      }
      transaction.oncomplete=()=>resolve(read.result)
      transaction.onabort=()=>reject(transaction.error)
    })
  } finally { db.close() }
}

test('a reopened store decrypts only for the bound service and never returns key material with settings',async()=>{
  const factory=new IDBFactory()
  const store=serviceStorage('chat',factory)
  const saved=await store.save(relay,sample,0)
  const reopened=serviceStorage('chat',factory)
  assert.deepEqual(await reopened.load(),{config:relay,remembered:true,revision:saved.revision})
  const record=await inspect(factory,'chat')
  assert.equal(record.secret.key.extractable,false)
  assert.equal(record.secret.key.algorithm.name,'AES-GCM')
  assert.equal(record.secret.key.algorithm.length,256)
  assert.doesNotMatch(JSON.stringify(record),/temporary-test-value/)
  assert.ok(!Buffer.from(record.secret.ciphertext).includes(sample))
  const otherModel={...relay,model:'new'}
  assert.equal(await reopened.unlock(request(otherModel),saved.revision),sample)
  for (const config of [{...relay,base:'https://relay.example/v1'}, {...relay,protocol:'chat'},openai]) {
    await assert.rejects(reopened.unlock(request(config),saved.revision))
  }
  const updated=await reopened.save(otherModel,null,saved.revision)
  assert.equal(await reopened.unlock(request(otherModel),updated.revision),sample)
  await assert.rejects(reopened.save(openai,null,updated.revision))
  await assert.rejects(reopened.save(openai,'bad token',updated.revision))
  await inspect(factory,'chat',entry=>({...entry,config:openai}))
  await assert.rejects(reopened.unlock(request(openai),updated.revision))
})

test('provider, Claude auth, version and purpose are independent even on matching hosts',async()=>{
  const factory=new IDBFactory()
  const chat=serviceStorage('chat',factory)
  const audio=serviceStorage('audio',factory)
  const speech={...openai,protocol:'transcribe',model:'speech'}
  const clip=audioRequest(speech,new File(['sample'],'clip.wav',{type:'audio/wav'}))
  const saved=await chat.save(openai,sample,0)
  await assert.rejects(chat.unlock(request({...relay,base:'https://api.openai.com/v1'}),saved.revision))
  await assert.rejects(chat.unlock(clip,saved.revision))
  const voice=await audio.save(speech,'speech-only',0)
  const next=await chat.save(claude,'chat-only',saved.revision)
  for (const variant of [{...claude,auth:'key'},{...claude,version:'2026-10-21'}]) {
    await assert.rejects(chat.unlock(request(variant),next.revision))
  }
  assert.equal(await chat.unlock(request(claude),next.revision),'chat-only')
  assert.equal(await audio.unlock(clip,voice.revision),'speech-only')
})

test('replacing, forgetting and concurrent edits cannot revive or silently reuse a stale key',async()=>{
  const factory=new IDBFactory()
  const store=serviceStorage('chat',factory)
  const first=await store.save(openai,sample,0)
  const second=await store.save(openai,'replacement',first.revision)
  await assert.rejects(store.unlock(request(openai),first.revision))
  await assert.rejects(store.save(openai,'overwrite',first.revision))
  assert.equal(await store.unlock(request(openai),second.revision),'replacement')
  const cleared=await store.save(openai,'',second.revision)
  assert.equal(cleared.remembered,false)
  assert.equal((await inspect(factory,'chat')).secret,undefined)
  await assert.rejects(store.unlock(request(openai),second.revision))
  const writes=await Promise.allSettled([store.save(openai,'A',cleared.revision),store.save(relay,'B',cleared.revision)])
  assert.equal(writes.filter(result=>result.status==='fulfilled').length,1)
  const latest=await store.load()
  await inspect(factory,'chat',entry=>{
    new Uint8Array(entry.secret.ciphertext)[0]^=1
    return entry
  })
  await assert.rejects(store.unlock(request(latest.config),latest.revision))
  await store.save(latest.config,'',latest.revision)
  assert.equal((await store.load()).remembered,false)
})
