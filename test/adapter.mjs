import {EventEmitter} from 'node:events'
import {mkdtempSync,existsSync} from 'node:fs'
import {join} from 'node:path'
import {setTimeout as wait} from 'node:timers/promises'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {checkEngine} from '../core/contract.mjs'
import {uuid,UserError} from '../core/lib.mjs'

// Fail the test even if a default host would only be imported as an unused dependency.
const guard=registerHooks({
 resolve(specifier,context,next){
  const block=s=>/@deepseek-ai[\\/]|[\\/]adapters[\\/]deepseek[\\/]|[\\/](?:runtime|bridge|server|dsh)\.mjs(?:$|[?#])/.test(s)
  if(block(specifier))throw Error('Engine dependency in workspace: '+specifier)
  const resolved=next(specifier,context)
  if(block(resolved.url))throw Error('Engine dependency in workspace: '+resolved.url)
  return resolved
 }
})
const {Workspace}=await import('../core/workspace.mjs')
await assert.rejects(import('../core/runtime.mjs'),/Engine dependency/)
const data=mkdtempSync(join(process.env.WB_DEV_HOME,'引擎替换与讨论 ')),calls=[]
assert.throws(()=>new Workspace(data),/引擎工厂/)
const safe=m=>{for(const k of ['endpoint','sealed','secret','fallback'])assert.ok(!Object.hasOwn(m,k),k)}
let pauseAt=2,backup='',failMerge=false,blocked=false,app
const ok=(answer,actualModel)=>({actualModel,message:{role:'assistant',content:[{type:'text',text:answer}]}})
class Independent extends EventEmitter{
 constructor(opts){super();this.onTool=opts.onTool;this.calls=new Map();this.front=0}
 async start(models,relay){
  assert.equal(new URL(relay).hostname,'127.0.0.1')
  models.forEach(safe)
  this.ready=true;this.profiles=models.map(m=>m.id);this.emit('ready',relay)
 }
 async stop(){this.ready=false}
 async generate(m,{system,messages,tools,signal}){
  safe(m)
  const data=messages[0].content[0].text
  const who=system.match(/讨论成员「(.+?)」/)?.[1]||
    (system.includes('会议记录人')?'汇总':system.includes('仅有阅读权限')?'复核':system.includes('负责独立复核')?'双复':system.includes('两份意见')?'双汇':system.includes('总协调人')?'总览':'分析')
  if(!['分析'].includes(who))assert.equal(tools,undefined)
  calls.push({who,data,model:m.id})
  if(calls.length===pauseAt){
   blocked=true
   return new Promise((res,rej)=>{if(signal.aborted)rej(signal.reason);else signal.addEventListener('abort',()=>rej(signal.reason),{once:true})})
  }
  if(who==='汇总'&&failMerge){failMerge=false;throw new UserError('模拟暂时失败','MODEL_ERROR')}
  if(who==='复核')return ok('{"decision":"accept","finding":"已经核对"}',m.id)
  return ok('模拟意见-'+who+'-'+calls.length+' #1',backup&&m.id!==backup?backup:m.id)
 }
}
const open=async()=>{
 app=new Workspace(data,{engine:opts=>new Independent(opts),engineLabel:'独立模拟引擎'})
 if(!app.models.rows.length)for(let i=0;i<6;i++)app.models.save({protocol:'openai',model:'local-'+i,label:'本地 '+i,endpoint:'http://127.0.0.1:49139/v1'})
 await app.start()
 assert.ok(app.host.ready)
 assert.equal((await app.action({op:'boot'})).engineName,'独立模拟引擎')
}
const until=async(fn,why)=>{for(let i=0;i<400;i++){if(fn())return;await wait(20)}throw Error(why+JSON.stringify(calls.map(c=>c.who)))}
const finish=async()=>until(()=>!app.runner.activeCount()&&!app.runner.active.size,'未停止 ')
assert.throws(()=>checkEngine({}),/缺少方法/)
await open()
try{
 const ids=app.models.rows.map(x=>x.id)
 const seats=ids.map((model,i)=>({role:'成员'+i,focus:'核查第 '+i+' 类证据',model,extra:'无效参数'}))
 const room={style:'blind',seats:seats.slice(0,3)}
 const fields={mode:'discuss',model:ids[0],reviewer:ids[1],room,goal:'对照两份材料',rounds:2,rows:[{title:'示例',body:'材料仅用于验证 #1',use:true}],confirmed:true}
 const create=overrides=>app.runner.create({...fields,...overrides,once:uuid()})
 const check=(phrase,overrides)=>assert.throws(()=>create(overrides),phrase)
 check(/成员配置/,{model:ids[1]})
 check(/2 到 6/,{room:{...room,seats:[...seats,seats[0]]}})
 check(/角色名称/,{room:{...room,seats:[seats[0],seats[0]]}})
 check(/已加载的模型/,{room:{...room,seats:[...room.seats,{role:'未知',model:'rogue'}]}})
 const card=app.store.savePlan(fields)
 assert.equal(app.store.openPlan(card.id).room.seats.length,3)
 const id=create({planId:card.id,planStamp:card.stamp,policy:{root:data,write:true}})
 const task=()=>app.store.task(id+'-1'),history=()=>app.store.history(id,id+'-1',0,100)
 await until(()=>blocked,'未进入第二席')
 assert.equal(history().filter(x=>x.kind==='opinion').length,1)
 assert.equal(app.store.batch(id).policy.root,'')
 assert.ok(!JSON.stringify(app.store.batch(id)).includes('无效参数'))
 assert.ok(app.store.modelInUse(ids[2]))
 await app.close();pauseAt=0;await open()
 assert.equal(task().state,'paused')
 await assert.rejects(app.action({op:'removeModel',id:ids[2],confirm:true}),/待接续/)
 assert.throws(()=>app.models.save({...app.models.get(ids[2]),model:'x'},app.store.modelInUse(ids[2])),/旧任务/)
 app.runner.update(id,[1],'resume');await finish()
 assert.equal(task().state,'done',task().note)
 assert.deepEqual(calls.map(c=>c.who),['成员0','成员1','成员1','成员2','成员0','成员1','成员2','汇总'])
 assert.equal(history().filter(x=>x.kind==='opinion').length,6)
 for(const call of calls.slice(0,4))assert.ok(!call.data.includes('模拟意见'))
 for(const call of calls.slice(4,7)){
  assert.ok(['成员0-1','成员1-3','成员2-4'].every(k=>call.data.includes('模拟意见-'+k)))
  assert.ok(!call.data.includes('模拟意见-成员0-5'))
 }
 assert.match(calls.at(-1).data,/模拟意见-成员2-7/)
 assert.equal(app.store.get('discussion:'+task().id,null),null)
 const ask=(seat,text,expected=task().revision)=>app.runner.update(id,[1],'reply',{seat,text,expected})
 assert.throws(()=>ask(-1,'无效对象'),/选择/)
 assert.throws(()=>ask(3,'无效对象'),/选择/)
 assert.throws(()=>ask(0,'过期操作',0),/变化/)
 ask(0,'请只说依据')
 await finish()
 assert.equal(calls.length,9);assert.equal(calls.at(-1).model,ids[0])
 assert.match(calls.at(-1).data,/模拟意见-成员2-7/);assert.match(calls.at(-1).data,/请只说依据/)
 assert.match(app.store.lastResult(task()),/模拟意见-成员0-9/)
 await app.close();await open()
 ask('all','全体讨论补充证据')
 await finish()
 assert.equal(calls.length,13);assert.match(calls.at(-1).data,/全体讨论补充证据/)
 assert.match(calls.at(-2).data,/请只说依据/)
 const markdown=app.store.render(id,'md')
 for(const key of ['讨论安排','追问 · 成员0','本地 2','全体追问','模拟意见-成员0-1','模拟意见-汇总-13'])assert.ok(markdown.includes(key),key)
 assert.ok(!markdown.includes('127.0.0.1'))
 assert.ok(!JSON.stringify(app.store.diagnostic()).includes('模拟意见'))
 const count=calls.length
 failMerge=true
 const alt=create({room:{style:'exchange',seats},rounds:1})
 await finish()
 assert.equal(app.store.task(alt+'-1').state,'failed')
 assert.equal(calls.length-count,7)
 assert.ok(calls[count+5].data.includes('模拟意见-成员0-'+(count+1)))
 app.runner.update(alt,[1],'retry')
 await finish()
 assert.equal(calls.length-count,8);assert.equal(app.store.task(alt+'-1').state,'done')
 assert.equal(app.store.history(alt,alt+'-1').filter(x=>x.kind==='opinion').length,6)
 backup=ids[1]
 const fb=create({rounds:1})
 const duo=create({room:null,rounds:1})
 const work=create({room:null,mode:'work',auditFor:'all',auditor:ids[1],autoBrief:true})
 await finish()
 assert.match(app.store.lastResult(app.store.task(fb+'-1')),/同一模型/)
 assert.match(app.store.lastResult(app.store.task(duo+'-1')),/同一模型/)
 assert.match(app.store.task(work+'-1').reviewNote,/同模型/)
 assert.equal(app.runner.reports.info(work).last.modelLabel,'本地 1')
 assert.equal(existsSync(join(data,'harness')),false)
 console.log('PASS with DeepSeek imports blocked, independent engine, restricted model descriptors, 3 and 6 seats, blind and live rounds, persisted restart, one-seat and open follow-ups, failed merge, real model identity, markdown and diagnostics')
}finally{await app.close();guard.deregister()}
