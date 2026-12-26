import assert from 'node:assert/strict'
import {mkdtempSync,writeFileSync,mkdirSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import {setTimeout as wait} from 'node:timers/promises'
import {EventEmitter} from 'node:events'
import {Store} from '../core/store.mjs'
import {Models} from '../core/models.mjs'
import {Runner} from '../core/runner.mjs'
import {uuid,UserError} from '../core/lib.mjs'

const dir=mkdtempSync(join(process.env.WB_DEV_HOME,'接续测试 ')),data=join(dir,'用户'),project=join(dir,'项目')
mkdirSync(project)
const models=new Models(data)
const model=models.save({endpoint:'http://127.0.0.1:49139',label:'测试 A',model:'glm',protocol:'openai',context:65536})
const auditor=models.save({endpoint:'http://127.0.0.1:49140',label:'测试 B',model:'deepseek',protocol:'anthropic',context:65536})
const text=v=>({message:{role:'assistant',content:[{type:'text',text:v}]}})
const tool=(name,args)=>({message:{role:'assistant',content:[{type:'tool-call',id:uuid(),name,arguments:JSON.stringify(args)}]}})
const until=async(fn,why)=>{for(let i=0;i<500;i++){if(fn())return;await wait(20)}throw Error(why)}
let app,run
const calls=[]
let verdict='hold',brief='ok',debate='pass',planning='normal',revision=1
const lock=signal=>new Promise((resolve,reject)=>{if(signal.aborted)reject(signal.reason);else signal.addEventListener('abort',()=>reject(signal.reason),{once:true})})
const make=()=>{
 app=new Store(data)
 const host=Object.assign(new EventEmitter(),{ready:true,profiles:[model,auditor]})
 host.generate=async(m,{messages,tools,system,signal})=>{
  const source=JSON.stringify(messages)
  if(system.includes('仅有阅读权限')){
   assert.equal(m.id,auditor);assert.equal(tools,undefined)
   calls.push('audit')
   if(verdict==='hold')return lock(signal)
   return text(JSON.stringify({decision:verdict,finding:verdict==='accept'?'证据充分':'补付款版本'}))
  }
  if(system.includes('你是总协调人')){
   assert.equal(tools,undefined)
   calls.push('brief')
   if(brief==='hold')return lock(signal)
   if(brief==='subset'){assert.ok(!source.includes('不能转发材料'));return text('对照 #1 和 #2，需检查 #999。')}
   return text('结论见 #1 及 #2。')
  }
  if(system.includes('独立分析')){
   calls.push('A');return text('A 原始分析')
  }
  if(system.includes('负责独立复核')){
   calls.push('B')
   if(debate==='pause')return lock(signal)
   return text('B 复核')
  }
  if(system.includes('汇总两份意见')){calls.push('merge');return text('已综合')}
  if(source.includes('实际创建')&&!source.includes('已创建并核对')){
   calls.push('write')
   return tool('work_create',{path:'验收.txt',content:'唯一写入'})
  }
  if(planning==='fail')throw new UserError('模拟出错','MODEL_ERROR')
  calls.push('work')
  return text(source.includes('第二项资料')?'不能转发材料':'可追查结论 V'+revision)
 }
 run=new Runner(app,host,models)
}
const rows=[{title:'核对说明',body:'实际创建文本'},{title:'检查重复',body:'第二项资料'}]
const task=(b,n=1)=>app.task(b+'-'+n)
const create=opts=>run.create({rows,confirmed:true,goal:'逐项处理',mode:'work',model,...opts})
const policy={root:project,reads:['.'],write:true,writes:['验收.txt'],writeFor:[1]}
const finish=async()=>until(()=>run.activeCount()===0&&run.active.size===0,'not finished')
const reopen=async()=>{await run.stop();app.close();make()}
make()
try{
 const id=create({policy,auditFor:[1],auditor,autoBrief:true})
 await until(()=>calls.includes('audit')&&task(id,2).state==='done','no audit')
 assert.equal(task(id).state,'running')
 assert.equal(task(id).checkpoint.accepted,'已核对写入，未运行测试')
 await reopen()
 assert.equal(task(id).state,'paused')
 verdict='needs_input'
 run.update(id,[1],'resume')
 await finish()
 assert.equal(task(id).state,'blocked')
 assert.equal(task(id).lastError,'REVIEW')
 assert.equal(app.receipts(id+'-1').length,1)
 verdict='accept'
 run.update(id,[1],'reply',{text:'按付款条款第六版验收'})
 await finish()
 assert.equal(task(id).state,'done')
 assert.equal(task(id).checkpoint,null)
 assert.equal(calls.filter(x=>x==='write').length,1)
 assert.equal(calls.filter(x=>x==='audit').length,3)
 assert.equal(calls.filter(x=>x==='brief').length,1)
 assert.equal(app.receipts(id+'-1').length,1)
 assert.equal(readFileSync(join(project,'验收.txt'),'utf8'),'唯一写入')
 const info=run.reports.info(id)
 assert.equal(info.last.stale,false)
 assert.deepEqual(info.last.refs,[1,2])
 assert.ok(app.render(id,'md').includes('整批汇总'))
 assert.ok(app.render(id,'csv').includes('独立模型复核通过'))
 assert.ok(!JSON.stringify(app.detail(id)).includes('唯一写入'))
 console.log('restart mid audit: no extra write, blocked then evidence accepted, single automatic synthesis OK')
 brief='subset'
 run.reports.submit(id,{question:'仅此次材料',numbers:[1]})
 await finish()
 const subset=run.reports.info(id)
 assert.deepEqual(subset.last.refs,[1]);assert.deepEqual(subset.last.invalid,[999,2])
 assert.ok(!subset.last.stale)
 brief='hold'
 run.reports.submit(id,{question:'停止这次汇总'})
 run.reports.cancel(id);await finish()
 assert.match(run.reports.info(id).state.issue,/停止/)
 assert.equal(run.reports.info(id).past.length,2)
 revision=2
 run.update(id,[2],'scope',{text:'重新评估'})
 await finish()
 assert.ok(run.reports.info(id).last.stale)
 assert.throws(()=>run.reports.submit(id,{signature:info.signature}),e=>e.code==='STALE')
 assert.ok(app.render(id,'md').includes('任务进度已变化'))
 console.log('bounded report, wrong references, cancellation, stale results, selection isolation OK')
 const phases=[{title:'确定日期',body:'前置'},{title:'检查合同',body:'核对',after:[1]},{title:'汇总草案',body:'综合',after:[2]}]
 const dag=create({rows:phases})
 await finish();assert.equal(app.counts(dag).done,3)
 run.update(dag,[1],'reply',{text:'支付改为次月'})
 await finish()
 assert.equal(task(dag).state,'done')
 assert.equal(task(dag,2).state,'paused');assert.equal(task(dag,3).state,'paused')
 run.update(dag,[2,3],'resume')
 await finish();assert.equal(app.counts(dag).done,3)
 planning='fail'
 const fail=create({rows:phases})
 await until(()=>task(fail,1).state==='failed'&&task(fail,2).state==='blocked','upstream fail')
 planning='normal'
 run.update(fail,[1],'retry')
 await finish()
 assert.equal(app.counts(fail).done,3)
 console.log('3 stage dependencies: changed predecessor invalidates all derived results, recovered prerequisite unblocks queue OK')
 debate='pause'
 const discussion=create({rows:[{title:'采购条款',body:'核对'}],mode:'discuss',reviewer:auditor,rounds:2})
 await until(()=>calls.includes('B'),'no review')
 await reopen()
 assert.equal(task(discussion).state,'paused')
 debate='pass'
 run.update(discussion,[1],'resume')
 await finish()
 assert.equal(task(discussion).state,'done')
 assert.equal(calls.filter(x=>x==='A').length,2)
 assert.equal(calls.filter(x=>x==='B').length,3)
 assert.equal(app.history(discussion,discussion+'-1').filter(x=>x.kind==='opinion').length,4)
 assert.equal(calls.filter(x=>x==='merge').length,1)
 assert.ok(!JSON.stringify(app.diagnostic()).includes('付款'))
 console.log('restart mid discussion: 4 distinct opinions, only interrupted call retried, 1 synthesis, no private text in diagnostic OK')
}finally{await run.stop();app.close()}
