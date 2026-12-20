import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { JSDOM } from 'jsdom'
import { createPairing, readPairing, sealPairing } from '../src/assistant-pair.js'
import { setupPhone } from '../src/phone.js'

const origin='http://localhost:24817/index.html?app=tablet'
const ip='192.168.31.87'
const relay={provider:'relay',protocol:'chat',base:'https://relay.example/v1',model:'espresso',version:'2026-10-21'}
const token='secret-for-test'

test('pairing binds an encrypted submission to one QR, one purpose and a private LAN host',()=>{
  const session=createPairing('chat',origin,ip)
  const url=new URL(session.url)
  assert.equal(url.origin+url.pathname,'http://192.168.31.87:24817/phone.html')
  assert.equal(url.search,'')
  const target=readPairing(url.hash)
  assert.equal(target.path,session.path)
  assert.match(session.path,/^store\/trace-pro-pair\/[\w-]+$/)
  const {packet,code}=sealPairing(target,{...relay,unknown:'discard'},token)
  assert.match(code,/^\d{6}$/)
  assert.doesNotMatch(JSON.stringify(packet)+session.url,/secret-for-test|espresso|relay.example/)
  assert.ok(!JSON.stringify(packet).includes(target.proof))
  assert.throws(()=>createPairing('chat',origin,'example.com'))
  assert.throws(()=>createPairing('chat',origin,'192.168.1.1@other.site'))
  assert.throws(()=>createPairing('chat',origin,'127.0.0.1'))
  assert.throws(()=>createPairing('chat',origin,'8.8.8.8'))
  assert.throws(()=>readPairing('#invalid'))
  assert.throws(()=>sealPairing(target,relay,'bad key'))
  assert.throws(()=>sealPairing(target,{...relay,base:'http://example.org'},token))
  assert.throws(()=>sealPairing(target,{...relay,provider:['openai']},token))
  assert.throws(()=>sealPairing(target,{...relay,protocol:'transcribe'},token))
  assert.throws(()=>session.open({...packet,box:'invalid'}))
  const other=createPairing('chat',origin,ip)
  assert.notEqual(session.path,other.path)
  assert.throws(()=>other.open(packet))
  const wrongProof=readPairing(new URL(other.url).hash).proof
  assert.throws(()=>session.open(sealPairing({...target,proof:wrongProof},relay,token).packet))
  assert.deepEqual(session.open(packet),{config:relay,token,code})
  assert.throws(()=>session.open(packet))
})

async function phone(t,session,tabletTime=Date.now()) {
  const html=await readFile(new URL('../src/phone.html',import.meta.url),'utf8')
  const {window}=new JSDOM(html,{url:session.url})
  t.after(()=>window.close())
  const requests=[]
  const store={value:{expires:tabletTime+180000}}
  window.fetch=async(path,options)=>{
    assert.equal(path,'/phone.html')
    assert.equal(options.method,'HEAD')
    return new Response(null,{headers:{Date:new Date(tabletTime).toUTCString()}})
  }
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    assert.equal(url.href,'http://'+ip+':8080/api/v1/'+session.path)
    requests.push(options)
    if (options.method==='POST') store.value=JSON.parse(options.body)
    return Response.json(store.value)
  })
  await setupPhone(window)
  const get=selector=>window.document.querySelector(selector)
  return {window,store,get,requests}
}

test('phone checks the live slot, submits once, removes the fragment and clears its form',async t=>{
  const session=createPairing('chat',origin,ip)
  const {window,store,get,requests}=await phone(t,session)
  assert.equal(window.location.hash,'')
  assert.equal(window.crypto.subtle,undefined)
  const input=get('[data-chat=token]')
  assert.equal(input.type,'password')
  const provider=get('[data-chat=provider]')
  provider.value='relay'
  provider.dispatchEvent(new window.Event('change',{bubbles:true}))
  get('[data-chat=base]').value=relay.base
  get('[data-chat=model]').value=relay.model
  input.value='bad key'
  const send=get('#send')
  send.click()
  assert.equal(requests.length,1)
  input.value=token
  send.click()
  send.click()
  await new Promise(resolve=>setImmediate(resolve))
  assert.deepEqual(requests.map(row=>row.method),['GET','GET','POST'])
  const {code,...payload}=session.open(store.value)
  assert.deepEqual(payload,{config:relay,token})
  assert.ok(get('main').textContent.includes(code))
  assert.match(get('main').textContent,/https:\/\/relay.example\/v1\/chat\/completions/)
  assert.ok(get('main').textContent.includes(relay.model))
  assert.equal(input.value,'')
  assert.equal(get('[data-chat=token]'),null)
  assert.doesNotMatch(JSON.stringify(requests)+get('main').textContent,/secret-for-test/)
  assert.equal(window.localStorage.length+window.sessionStorage.length,0)
})

test('the tablet clock controls pairing even when the phone is several minutes ahead',async t=>{
  const session=createPairing('chat',origin,ip)
  const {get,store}=await phone(t,session,Date.now()-360000)
  get('[data-chat=token]').value=token
  get('#send').click()
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(session.open(store.value).token,token)
})

test('a second phone cannot overwrite a submission waiting for the tablet',async t=>{
  const session=createPairing('chat',origin,ip)
  const {get,requests,store}=await phone(t,session)
  const first=sealPairing(readPairing(new URL(session.url).hash),relay,token)
  store.value=first.packet
  get('[data-chat=token]').value='second-phone'
  get('#send').click()
  await new Promise(resolve=>setImmediate(resolve))
  assert.deepEqual(requests.map(row=>row.method),['GET','GET'])
  assert.equal(session.open(store.value).token,token)
  assert.match(get('main').textContent,/重新扫码/)
})

test('a phone that leaves the page clears the input and cannot send on return',async t=>{
  const session=createPairing('chat',origin,ip)
  const {get,window,requests}=await phone(t,session)
  const input=get('[data-chat=token]')
  const send=get('#send')
  input.value=token
  window.dispatchEvent(new window.Event('pagehide'))
  send.click()
  assert.equal(input.value,'')
  assert.equal(get('#send'),null)
  assert.deepEqual(requests.map(row=>row.method),['GET'])
})

test('an expired or closed pairing cannot be submitted from an already open phone page',async t=>{
  const session=createPairing('audio',origin,ip)
  const {store,get,requests}=await phone(t,session)
  assert.equal(get('[data-audio=protocol]').value,'transcribe')
  assert.equal(get('[data-audio=provider]').options.length,2)
  const input=get('[data-audio=token]')
  input.value=token
  store.value=null
  get('#send').click()
  await new Promise(resolve=>setImmediate(resolve))
  assert.deepEqual(requests.map(row=>row.method),['GET','GET'])
  assert.equal(input.value,'')
  assert.match(get('main').textContent,/重新扫码/)
})
