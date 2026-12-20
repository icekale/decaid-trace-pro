import { test } from 'node:test'
import assert from 'node:assert/strict'
import { audioRequest, endpoint, messageRequest, replyText, sendRequest } from '../src/assistant-api.js'
import { analyze } from '../src/analysis.js'
import { Demo } from '../src/demo.js'
import { brewFacts } from '../src/espresso.js'

const openai={provider:'openai',protocol:'responses',model:'openai-test'}
const deepseek={provider:'deepseek',protocol:'chat',model:'chat-test'}
const claude={provider:'claude',protocol:'messages',model:'messages-test'}
const relay={provider:'relay',protocol:'chat',base:'https://relay.example/org/v1/',model:'test'}

test('provider, protocol, version and exact destination stay paired',()=>{
  assert.equal(endpoint(openai),'https://api.openai.com/v1/responses')
  assert.equal(endpoint(deepseek),'https://api.deepseek.com/chat/completions')
  assert.equal(endpoint(claude),'https://api.anthropic.com/v1/messages')
  assert.equal(endpoint(relay),'https://relay.example/org/v1/chat/completions')
  assert.equal(endpoint({...relay,protocol:'messages'}),'https://relay.example/org/v1/messages')
  assert.throws(()=>endpoint({...deepseek,protocol:'responses'}))
  for (const base of ['http://example.com','https://a:b@example.com/v1','https://example.com/v1?secret','https://example.com/v1#bad','https://example.com/v1/messages','https://example.com/v1\\path']) {
    assert.throws(()=>endpoint({...relay,base}),base)
  }
  const chat=messageRequest(deepseek,'hello')
  assert.deepEqual(chat.body.messages.map(m=>m.role),['system','user'])
  const anthropic=messageRequest(claude,'hello')
  assert.ok(anthropic.body.system)
  assert.equal(anthropic.body.max_tokens,4096)
  assert.equal(messageRequest(claude,'OK',[],true).body.max_tokens,1024)
  assert.equal(messageRequest({...relay,protocol:'messages'},'OK',[],true).body.max_tokens,128)
  assert.equal(anthropic.body.messages.length,1)
  assert.ok(anthropic.headers['anthropic-version'])
  const test=messageRequest(openai,'OK',[],true)
  assert.equal(test.body.input,'OK')
  assert.equal(test.body.instructions,undefined)
  assert.equal(test.body.store,false)
})

test('Claude API keys use only the official key header and OAuth and relays keep bearer authentication',async t=>{
  const send=t.mock.method(globalThis,'fetch',async()=>Response.json({content:[{type:'text',text:'ok'}]}))
  for (const [route,token,key] of [
    [claude,'sk-ant-api03-test',true], [claude,'sk-ant-oat01-test',false],
    [{...claude,auth:'key'},'test-key',true], [{...claude,auth:'bearer'},'sk-ant-api03-test',false],
    [{...relay,protocol:'messages',auth:'key'},'sk-ant-api03-test',false]
  ]) {
    const request=messageRequest(route,'hello')
    await sendRequest(request,token,new AbortController())
    const headers=send.mock.calls.at(-1).arguments[1].headers
    assert.equal(headers['x-api-key'],key?token:undefined)
    assert.equal(headers.Authorization,key?undefined:'Bearer '+token)
    assert.ok(!JSON.stringify(request).includes(token))
  }
})

test('incomplete or refused answers are never shown as finished advice',()=>{
  for (const [protocol,data] of [
    ['messages',{stop_reason:'max_tokens',content:[{type:'text',text:'partial'}]}],
    ['messages',{stop_reason:'max_tokens',content:[]}],
    ['chat',{choices:[{finish_reason:'length',message:{content:'partial'}}]}],
    ['responses',{status:'incomplete',output:[]}]
  ]) assert.throws(()=>replyText(protocol,data),/回复不完整/)
  assert.throws(()=>replyText('messages',{stop_reason:'refusal'}),/拒绝/)
  assert.throws(()=>replyText('responses',{output:[{type:'message',role:'assistant',content:[{type:'refusal'}]}]}),/拒绝/)
  assert.throws(()=>endpoint({...relay,base:'https://relay.example/v1/chat/completions/extra'}))
  assert.throws(()=>endpoint({...relay,base:'https://relay.example/'+'a'.repeat(2048)}))
})

test('outbound evidence is an allowlist, never a copy of the saved record or arbitrary user metadata',()=>{
  const record=new Demo(()=>{}).shots[0]
  record.stopReason=record.workflow.profile.title=record.workflow.context.coffeeName='private-marker'
  record.annotations.espressoNotes=record.id=record.workflow.context.grinderSetting='private-marker'
  record.workflow.profile.steps[1].name=record.workflow.profile.steps[1].sensor='private-marker'
  const summary=brewFacts(analyze(record))
  const request=messageRequest(openai,'question',[summary])
  const data=JSON.stringify(request.body)
  assert.doesNotMatch(data,/private-marker|timestamp|measurements|espressoNotes|serialNumber|beanBatchId/)
  assert.match(data,/duration/)
  assert.doesNotMatch(JSON.stringify(messageRequest(relay,'question').body),/"duration"|measurements/)
  assert.equal(replyText('responses',{output:[{type:'message',role:'assistant',content:[{type:'output_text',text:'Yes'}]}]}),'Yes')
  assert.equal(replyText('messages',{content:[{type:'thinking',text:'private'},{type:'text',text:'OK'}]}),'OK')
  assert.equal(replyText('chat',{choices:[{message:{content:'done'}}]}),'done')
  for (const protocol of ['responses','messages','chat','transcribe']) assert.throws(()=>replyText(protocol,{error:'private-marker'}),e=>!e.message.includes('private-marker'))
})

test('only the history scope includes up to twelve summaries across all chat protocols',()=>{
  const history=Array.from({length:15},(_,i)=>({index:i+1,duration:25+i}))
  for (const route of [openai,deepseek,claude,relay]) {
    const input=(group,probe=false)=>{
      const {body}=messageRequest(route,'coffee',history,probe,group)
      return body.input || body.messages.at(-1).content
    }
    assert.deepEqual(JSON.parse(input(true)).history,history.slice(-12))
    assert.deepEqual(JSON.parse(input(false)).shots,history.slice(0,2))
    assert.equal(input(true,true),'coffee')
  }
})

test('speech uses a separate destination and temporary filename with model-specific parameters',()=>{
  const file=new File(['sample'],'private-marker.mp3',{type:'audio/mpeg'})
  const audio=audioRequest({...openai,protocol:'transcribe',model:'gpt-transcribe'},file)
  assert.equal(audio.url,'https://api.openai.com/v1/audio/transcriptions')
  assert.equal(audio.body.get('file').name,'clip.mp3')
  assert.equal(audio.body.get('languages[]'),'zh')
  assert.equal(audio.body.has('language'),false)
  assert.equal(audioRequest({...openai,protocol:'transcribe',model:'whisper-1'},file).body.get('language'),'zh')
  assert.deepEqual([...audioRequest({...relay,protocol:'transcribe'},file).body.keys()],['model','file'])
  assert.equal(replyText('transcribe',{text:'coffee'}),'coffee')
  assert.throws(()=>audioRequest({...relay,protocol:'transcribe'},new File(['bad'],'private.txt',{type:'text/plain'})))
})

test('send once without cookies, redirects, referrers or leaking provider error bodies',async t=>{
  const request=messageRequest(claude,'question')
  const controller=new AbortController()
  const send=t.mock.method(globalThis,'fetch',async(url,init)=>{
    assert.equal(url,request.url)
    assert.equal(init.headers.Authorization,'Bearer temporary')
    assert.equal(init.credentials,'omit')
    assert.equal(init.redirect,'error')
    assert.equal(init.referrerPolicy,'no-referrer')
    assert.equal(init.body,JSON.stringify(request.body))
    return Response.json({message:'private-marker'},{status:429})
  })
  await assert.rejects(sendRequest(request,'temporary',controller),err=>err.status===429&&!err.message.includes('private-marker'))
  assert.equal(send.mock.calls.length,1)
  assert.ok(!JSON.stringify(request).includes('temporary'))
  await assert.rejects(sendRequest(request,'bad\nheader',controller))
  assert.equal(send.mock.calls.length,1)
})

test('an access denial can be a provider browser restriction and never echoes the response body',async t=>{
  for (const status of [401,403]) {
    const send=t.mock.method(globalThis,'fetch',async()=>Response.json({message:'private-marker'},{status}))
    await assert.rejects(sendRequest(messageRequest(claude,'question'),'temporary',new AbortController()),error=>{
      assert.equal(error.status,status)
      assert.match(error.message,/密钥或令牌/)
      assert.match(error.message,/跨域权限/)
      assert.doesNotMatch(error.message,/private-marker/)
      return true
    })
    send.mock.restore()
  }
})

test('oversized responses and late data after a timeout do not reach the view',async t=>{
  const request=messageRequest(openai,'question')
  const large=Response.json({output:[{type:'message',role:'assistant',content:[{type:'output_text',text:'x'.repeat(600000)}]}]})
  const fetch=t.mock.method(globalThis,'fetch',async()=>large)
  await assert.rejects(sendRequest(request,'',new AbortController()))
  const interrupted=new AbortController()
  fetch.mock.mockImplementation(async()=>{
    interrupted.abort()
    return Response.json({output:[{type:'message',role:'assistant',content:[{type:'output_text',text:'late'}]}]})
  })
  await assert.rejects(sendRequest(request,'',interrupted))
})
