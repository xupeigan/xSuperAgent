import assert from 'node:assert/strict'
import {mkdtempSync} from 'node:fs'
import {join} from 'node:path'
import {createServer} from 'node:http'
import {listenLoopback} from '../core/loopback.mjs'
import {setTimeout as sleep} from 'node:timers/promises'
import {Workspace} from '../core/server.mjs'
import {Models} from '../core/models.mjs'
import {userMessage,bytes} from '../core/lib.mjs'
import {isQuota,inspectResponse} from '../core/quota.mjs'
import {fixture} from './gateway.mjs'
const evidence=[
 [429,{code:'insufficient_quota'}],[429,{type:'insufficient_quota'}],[402,{message:'Insufficient Balance'}],
 [429,{code:'1113',message:'账户已欠费'}],[400,{type:'invalid_request_error',message:'Your credit balance is too low to access the API'}],
 [429,{code:'credit_balance_exhausted'}],[200,{code:'insufficient_balance'}]
]
for(const [status,error] of evidence)assert.ok(isQuota(status,{error}))
for(const [status,error] of [[429,{message:'too many requests'}],[429,{code:1302}],[429,{type:'rate_limit_error'}],
 [429,{code:'1318',message:'可用余额不足'}],[429,{type:'insufficient_quota',code:'billing_hard_limit_reached'}],
 [429,{type:'permission_error',code:'1113'}],[429,{type:'insufficient_quota',code:'organization_spend_limit_exceeded'}],
 [402,{message:'Verify billing information'}],[403,{code:'access_denied',message:'余额不足'}],[401,{code:'insufficient_quota'}],
 [429,{code:'project_spend_limit_exceeded',type:'insufficient_quota'}],[503,{message:'余额不足'}]])assert.equal(isQuota(status,{error}),false)
const encoder=new TextEncoder()
const stream=(...parts)=>new Response(new ReadableStream({start(c){for(const s of parts)c.enqueue(encoder.encode(s));c.close()}}),{headers:{'content-type':'text/event-stream'}})
const fail='event: error\ndata: {"error":{"code":"insufficient_quota"}}\n\n'
const first='data: {"choices":[{"delta":{"role":"assistant"}}]}\n\n'
assert.ok((await inspectResponse(stream(': ping\n\n',fail.slice(0,11),fail.slice(11)))).quota)
const committed=await inspectResponse(stream(first,fail))
assert.equal(committed.quota,false)
assert.equal(await new Response(committed.body).text(),first+fail)
const lab=mkdtempSync(join(process.env.WB_DEV_HOME,'切换 ')),app=new Workspace(lab)
const primary=[],back=[],events=[]
const server=createServer(async(req,res)=>{
 const b=JSON.parse(await bytes(req)),q=JSON.stringify(b)
 primary.push({name:b.model,auth:req.headers.authorization||req.headers['x-api-key'],stamp:req.headers['x-wb-call']})
 if(q.includes('EARLY')){res.writeHead(200,{'content-type':'text/event-stream'});return res.end(fail)}
 if(q.includes('PARTIAL')){res.writeHead(200,{'content-type':'text/event-stream'});return res.end(first+fail)}
 if(q.includes('SLOW'))await sleep(300)
 res.writeHead(q.includes('DENY')?401:429,{'content-type':'application/json'})
 res.end(JSON.stringify({error:{code:q.includes('BUSY')?'rate_limit_exceeded':'insufficient_quota',message:'DO_NOT_LOG_DUMMY_REJECTION'}}))
})
await listenLoopback(server)
const good=await fixture((b,keys,anthropic,req)=>{
 back.push({name:b.model,auth:req.headers.authorization||req.headers['x-api-key'],stamp:req.headers['x-wb-call']})
 return {text:'备用确认 '+b.model}
})
const ms=app.models,url='http://127.0.0.1:'+server.address().port+'/v1'
function register(name,protocol,endpoint,context=65536){return ms.save({label:name,model:name,endpoint,protocol,context})}
const a=register('primary','openai',url),b=register('backup','openai',good.url),c=register('claude-primary','anthropic',url),d=register('claude-backup','anthropic',good.url),e=register('tiny','openai',good.url,8192),g=register('empty','openai',url)
const connect=(source,target)=>app.action({op:'routeModel',source,target,confirmed:true})
const call=(id,text,extra={})=>app.host.generate(ms.get(id),{messages:[userMessage(text)],system:'只回复合成测试',...extra})
const direct=async(id,tag)=>fetch(ms.url+'/'+id+'/v1/chat/completions',{method:'POST',headers:{authorization:'Bearer '+ms.key},body:JSON.stringify({messages:[{role:'user',content:tag}],stream:true})})
try{
 await assert.rejects(app.action({op:'routeModel',source:a,target:b}))
 for(const target of [a,e,'unknown'])await assert.rejects(connect(a,target))
 await connect(a,b);await connect(c,d)
 assert.equal(new Models(lab).get(a).fallback,b)
 assert.throws(()=>ms.remove(b))
 assert.throws(()=>ms.save({...ms.get(b),endpoint:url}))
 const observer=ms.routeEvent
 ms.routeEvent=(from,to,call)=>{observer(from,to,call);events.push([from.id,to?.id,!!call])}
 await app.start()
 for(const id of [a,b,c,d]){ms.get(id).sealed='fixture';ms.plain.set(id,'unit-'+id)}
 const answer=await call(a,'NORMAL')
 assert.equal(answer.actualModel,b)
 assert.match(answer.message.content[0].text,/备用确认 backup/)
 assert.equal(primary[0].auth,'Bearer unit-'+a);assert.equal(back[0].auth,'Bearer unit-'+b)
 assert.deepEqual(events[0],[a,b,true])
 await call(a,'AGAIN');assert.equal(primary.length,1)
 const anth=await call(c,'NORMAL')
 assert.equal(anth.actualModel,d)
 assert.equal(primary.at(-1).auth,'unit-'+c);assert.equal(back.at(-1).auth,'unit-'+d)
 assert.ok(back.every(x=>!x.stamp)&&primary.every(x=>!x.stamp))
 const count=back.length
 await assert.rejects(call(a,'PROBE',{probe:true}),e=>e.code==='MODEL_QUOTA')
 assert.equal(back.length,count)
 await connect(a,b)
 let bad=await direct(a,'BUSY');assert.equal(bad.status,429)
 bad=await direct(a,'DENY');assert.equal(bad.status,401)
 assert.equal(back.length,count)
 let partial=await direct(a,'PARTIAL')
 assert.equal(await partial.text(),first+fail);assert.equal(back.length,count)
 let early=await direct(a,'EARLY');assert.match(await early.text(),/备用确认/)
 assert.equal(back.length,count+1)
 await connect(a,b)
 const [left,right]=await Promise.allSettled([call(a,'BUSY'),call(a,'SLOW')])
 assert.equal(left.reason?.code,'MODEL_BUSY');assert.equal(right.value.actualModel,b)
 await connect(a,g);await connect(g,a)
 const bef=primary.length
 await assert.rejects(call(a,'BOTH_EMPTY'),e=>e.code==='MODEL_QUOTA')
 assert.equal(primary.length-bef,2)
 await connect(a,'')
 const before=back.length
 await assert.rejects(call(a,'NO_FALLBACK'),e=>e.code==='MODEL_QUOTA')
 assert.equal(back.length,before)
 await connect(a,b)
 const abort=new AbortController()
 const pending=call(a,'SLOW',{signal:abort.signal})
 await sleep(70);abort.abort()
 await assert.rejects(pending,e=>e.name==='AbortError')
 await sleep(450)
 assert.equal(back.length,before)
 const diag=JSON.stringify(app.store.diagnostic())
 assert.doesNotMatch(diag,/DO_NOT_LOG|unit-|127\.0\.0\.1|备用确认/)
 assert.ok(diag.includes('quota_switch'))
 console.log('PASS both protocols, front relay, first event, per-call attribution, no partial replay, ordinary rate limit, consent, cancellation, no credential reuse, one-hop cycle, no error text in diagnostics.')
}finally{await app.close();server.closeAllConnections();server.close();good.stop()}
