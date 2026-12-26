import assert from 'node:assert/strict'
import {mkdtempSync,writeFileSync,readFileSync,mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {setTimeout as wait} from 'node:timers/promises'
import {EventEmitter} from 'node:events'
import {Store} from '../core/store.mjs'
import {Models} from '../core/models.mjs'
import {Runner,commandPreview} from '../core/runner.mjs'
import {validatePolicy,inspectSources} from '../core/tools.mjs'
import {hash,uuid} from '../core/lib.mjs'

const area=mkdtempSync(join(process.env.WB_DEV_HOME,'交付验收 ')),data=join(area,'用户'),root=join(area,'测试项目')
mkdirSync(root)
const store=new Store(data)
const host=Object.assign(new EventEmitter(),{ready:true})
const models=new Models(data)
const settings={endpoint:'http://127.0.0.1:49139/v1',label:'本地模型',model:'fixture',protocol:'openai'}
const model=models.save(settings)
host.profiles=[model]
const runner=new Runner(store,host,models)
const until=async(fn,why)=>{for(let i=0;i<350;i++){if(fn())return;await wait(40)}throw Error(why)}
let mode='plain',count=0
const text=t=>({message:{role:'assistant',content:[{type:'text',text:t}]}})
const tool=(name,args)=>({message:{role:'assistant',content:[{type:'tool-call',id:uuid(),name,arguments:JSON.stringify(args)}]}})
host.generate=async(m,{messages,tools})=>{
 count++
 if(mode==='read'&&messages.length===1)return tool('work_read',{path:'sum.cjs',start:1,lines:1})
 if(mode==='bad-plan')return text('[{"title":"第一步","after":[2]},{"title":"第二步"}]')
 if(mode==='need')return tool('need_user',{question:'需要提供版本号'})
 if(mode==='repeat')return tool('work_list',{})
 if(mode==='edit'){
  const s=JSON.stringify(messages)
  if(!s.includes('退出码'))return tool('work_test',{preset:'node'})
  if(!s.includes('共 1 行'))return tool('work_read',{path:'sum.cjs'})
  if(!s.includes('已修改并核对'))return tool('work_edit',{path:'sum.cjs',before:'a+b',after:'a-b'})
 }
 return text('我确认所有测试都成功了。')
}
const rows=['支付超时','登录错误','支付跳转失败','发票缺失','支付回调','撤回记录'].map((title,n)=>({title,body:'复现 '+title,ref:'B-'+(n+101)}))
const grant={root,reads:['.'],write:true,writes:['sum.cjs'],writeFor:'all',tests:['node'],testFor:'all',trusted:true,requireTests:true}
const run=(which,policy={},extra={})=>runner.create({rows:which,goal:'根据清单排查',model,mode:'work',confirmed:true,policy,...extra})
const done=async id=>until(()=>!store.byState('running').concat(store.byState('queued')).some(t=>t.batch===id),'not finished '+id)
const task=(id,n=1)=>store.task(id+'-'+n)
try{
 const once=uuid(),scope=run(rows,{}, {once})
 assert.equal(store.get('accepted:'+once),scope)
 assert.throws(()=>run(rows,{}, {once}))
 assert.equal(store.list().length,1)
 const phrase='暂停第 3 项，先做支付类',select=s=>commandPreview(s,store.items(scope))
 const preview=select(phrase)
 assert.deepEqual(preview.plan.map(x=>x.numbers),[[3],[1,5]])
 assert.deepEqual(preview.plan[1].skipped,[3])
 assert.deepEqual(select('第 1、3、5 项先暂停').numbers,[1,3,5])
 assert.deepEqual(select('优先 B-102').numbers,[2])
 assert.deepEqual(select('暂停 2 至 4 项').numbers,[2,3,4])
 assert.deepEqual(select('第2和第3项只给建议').numbers,[2,3])
 for(const bad of ['取消第 8 项','第3项不要暂停','暂停第1项，取消第1项','暂停全部，除了第4项','这批都别暂停','为什么不暂停第3项？','暂停第1项，暂时别管第2项','恢复第1项','取消','暂停第1项和第9项','暂停第1项，我先看看','暂停第 1-3-5 项'])assert.throws(()=>select(bad),undefined,bad)
 assert.throws(()=>runner.applyCommand(scope,phrase,preview.version,'not-pending'))
 assert.equal(task(scope,3).state,'queued')
 const update=runner.applyCommand(scope,phrase,preview.version)
 assert.equal(update.changed,3)
 assert.equal(task(scope,3).state,'paused')
 assert.equal(task(scope,1).priority,2)
 assert.equal(task(scope,5).priority,2)
 assert.throws(()=>runner.applyCommand(scope,phrase,preview.version))
 assert.throws(()=>models.save({...settings,id:model,endpoint:'http://127.0.0.1:2/v1'},store.modelInUse(model)),e=>e.code==='MODEL_CHANGED')
 await done(scope)
 assert.equal(store.overview().paused,1)
 console.log('compound commands, ambiguous, stale, rollback, immutable grant and idempotency OK')

 assert.throws(()=>validatePolicy({...grant,tests:[]},1,data))
 const noTests=run(rows.slice(0,1),{...grant,write:false})
 await done(noTests)
 assert.equal(task(noTests).state,'blocked',JSON.stringify(task(noTests)))
 assert.equal(task(noTests).lastError,'NO_TESTS')
 writeFileSync(join(root,'sum.cjs'),'module.exports=(a,b)=>a+b')
 writeFileSync(join(root,'sum.test.cjs'),"const assert=require('node:assert');assert.equal(require('./sum.cjs')(3,2),5)")
 const ok=run(rows.slice(0,3),{...grant,testFor:[1,2],write:false})
 await done(ok)
 assert.equal(store.counts(ok).done,3)
 assert.equal(task(ok,1).evidence,'tested');assert.equal(task(ok,2).evidence,'tested')
 assert.equal(store.receipts(ok+'-1').length,1);assert.equal(store.receipts(ok+'-2').length,1)
 assert.equal(store.receipts(ok+'-3').length,0);assert.equal(task(ok,3).evidence,'answer')
 mode='edit'
 const failure=run(rows.slice(0,1),grant)
 await done(failure)
 assert.equal(task(failure).lastError,'TEST_FAILED',JSON.stringify(task(failure)))
 assert.equal(task(failure).state,'failed')
 assert.equal(store.lastResult(task(failure)),'')
 assert.deepEqual(store.receipts(failure+'-1').reverse().map(x=>x.state),['ok','ok','failed'])
 assert.match(readFileSync(join(root,'sum.cjs'),'utf8'),/a-b/)
 console.log('real node --test: 0 tests blocked, same project serialized, authorized subset, pass then write then mandatory failure OK')
 mode='bad-plan'
 await assert.rejects(runner.engine.plan('拆分计划',models.get(model)),e=>e.code==='PLAN_FORMAT')
 mode='plain'
 const evidence={root,reads:['sum.cjs'],requireRead:true}
 const missing=run(rows.slice(0,1),evidence)
 await done(missing)
 assert.equal(task(missing).lastError,'NO_READ')
 mode='read'
 runner.update(missing,[1],'reply',{text:'请看 sum.cjs 的第一行代码'})
 await done(missing)
 const inspected=task(missing)
 assert.equal(inspected.state,'done');assert.equal(inspected.evidence,'read')
 assert.equal(inspected.sources[0].start,1)
 assert.equal((await inspectSources(store.batch(missing),inspected))[0].status,'same')
 assert.ok(store.render(missing).includes('sum.cjs　L1–1'))
 assert.ok(store.render(missing,'csv').includes('sum.cjs L1–1'))
 writeFileSync(join(root,'sum.cjs'),'module.exports=(a,b)=>a+b')
 assert.equal((await inspectSources(store.batch(missing),inspected))[0].status,'changed')
 runner.update(missing,[1],'grant',{confirmed:true,policy:{}})
 assert.equal(task(missing).state,'done')
 assert.equal(task(missing).summary,inspected.summary)
 assert.equal((await inspectSources(store.batch(missing),task(missing)))[0].status,'denied')
 console.log('PASS evidence gate, read range, version changes, narrowed follow-up and forward dependency rejection')
 mode='repeat';count=0
 const repeat=run(rows.slice(0,1),{root,reads:['.']})
 await done(repeat)
 assert.equal(task(repeat).lastError,'NO_PROGRESS')
 assert.equal(count,3)
 mode='need'
 const blocked=run(rows.slice(0,1))
 await done(blocked)
 assert.equal(store.overview().attention,4)
 assert.equal(store.attention().rows.length,4)
 assert.equal(store.attention('blocked').rows.length,3)
 assert.equal(store.attention('failed').rows[0].batch,failure)
 mode='plain';runner.update(blocked,[1],'reply',{text:'版本 2'})
 await done(blocked)
 assert.equal(task(blocked).state,'done')
 const receiptId=store.receipt(task(scope,3),'合成中断','FAKE')
 store.settle(receiptId,'unknown','响应未返回')
 store.set('crash-case',scope)
 console.log('decision inbox, stalled loop and reply OK')
}finally{await runner.stop();store.close()}
const re=new Store(data)
try{
 const t=re.task(re.get('crash-case')+'-3')
 assert.equal(t.state,'verify')
 assert.equal(re.attention().rows[0].id,t.id)
 assert.ok(!JSON.stringify(re.diagnostic()).includes('复现'))
 console.log('uncertain receipt while pausing survives restart, no automatic side effects OK')
}finally{re.close()}
