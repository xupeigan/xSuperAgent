import assert from 'node:assert/strict'
import {mkdtempSync,writeFileSync,readFileSync,existsSync,mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {setTimeout as wait} from 'node:timers/promises'
import {fixture,labModels} from './gateway.mjs'
import {Harness} from '../core/dsh.mjs'
import {Store} from '../core/store.mjs'
import {Models} from '../core/models.mjs'
import {Runner,commandPreview} from '../core/runner.mjs'
import {userMessage} from '../core/lib.mjs'
const area=mkdtempSync(join(process.env.WB_DEV_HOME,'队列 连接 ')),data=join(area,'user'),root=join(area,'project')
mkdirSync(root)
writeFileSync(join(root,'sum.cjs'),'module.exports=(a,b)=>a-b\r\n')
writeFileSync(join(root,'add.test.cjs'),"require('node:assert').equal(require('./sum.cjs')(3,2),5)")
let release
const gate=new Promise(r=>release=r)
const snapshots=[],attempted=new Set()
const f=await fixture(async(b,keys,a)=>{
 const input=JSON.stringify(b.messages)
 const mark=input.match(/JOB_(\d+)/)?.[1]
 if(mark){
  if(['1','2'].includes(mark)&&!attempted.has(mark)){attempted.add(mark);await gate}
  if(mark==='4'&&!input.includes('已经补充'))return {tool:'need_user',args:{question:'请提供付款条款版本'}}
  if(mark==='5'){
   if(!input.includes('共 2 行'))return {tool:'work_read',args:{path:'sum.cjs'}}
   if(!input.includes('已修改并核对'))return {tool:'work_edit',args:{path:'sum.cjs',before:'a-b',after:'a+b'}}
   if(!input.includes('退出码'))return {tool:'work_test',args:{preset:'node'}}
  }
  if(mark!=='5')assert.ok(!keys.includes('work_edit'))
  return {text:'RESULT_'+mark+(input.includes('新范围')?' 新要求已执行':' 原要求')}
 }
 if(input.includes('plan-test'))return {text:JSON.stringify([{title:'核对甲',body:'先查日志'},{title:'汇总',body:'给出结论',after:[1]}])}
 return {text:'独立回复 '+b.model}
})
let runner
const s=new Store(data,(name,data)=>{if(name==='warning')snapshots.push(data)})
const log=(...a)=>s.log(...a)
const host=new Harness({data,probe:true,log,onTool:(i,id)=>runner.fromChat(i,id)})
const ms=new Models(data,log)
for(const p of labModels(f.url))ms.save(p)
const [m1,m2]=ms.rows
runner=new Runner(s,host,ms)
const until=async(test,info,ms=30000)=>{
 const end=Date.now()+ms
 while(!test()){if(Date.now()>end)throw Error(info+' '+JSON.stringify(s.list()));await wait(70)}
}
try{
 await ms.start();await host.start(ms.rows,ms.url,ms.key)
 const planned=await runner.engine.plan('plan-test',m1,new AbortController().signal)
 assert.deepEqual(planned[1].after,[1])
 const items=Array.from({length:24},(_,i)=>({title:'JOB_'+(i+1),body:'JOB_'+(i+1)}))
 await runner.fromChat({action:'preview',goal:'处理清单',lines:'测试'},'chat-a')
 const inbox=s.inbox()[0]
 const id=runner.create({rows:items,requestId:inbox.id,confirmed:true,mode:'work',model:m1.id,goal:'找证据',policy:{root,reads:['.'],write:true,writes:['sum.cjs'],writeFor:[5],tests:['node'],testFor:[5],trusted:true}})
 const task=n=>s.task(id+'-'+n)
 assert.equal(s.inbox().length,0)
 await until(()=>attempted.size===2,'gates')
 const foreground=await Promise.all([m1,m2,m1].map(m=>host.generate(m,{messages:[userMessage('foreground')]})))
 assert.equal(foreground.length,3)
 assert.equal(s.counts(id).running,2)
 runner.update(id,[1],'pause')
 runner.update(id,[2],'scope',{text:'新范围'})
 runner.update(id,[3],'priority')
 await until(()=>task(2).state==='done','modified')
 release()
 await wait(190)
 assert.equal(task(1).state,'paused')
 assert.match(task(2).summary,/新要求已执行/)
 runner.update(id,[1],'resume')
 await until(()=>task(4).state==='blocked','need_user')
 runner.update(id,[4],'reply',{text:'已经补充付款条款'})
 await until(()=>!runner.activeCount(),'settle')
 const details=s.detail(id)
 console.log(details.counts,details.items.filter(i=>i.state!=='done').map(i=>[i.n,i.note]))
 assert.equal(details.counts.done,24)
 for(const item of details.items)assert.match(item.summary,new RegExp('RESULT_'+item.n+' '))
 assert.equal(s.receipts(id+'-5').length,2)
 assert.match(readFileSync(join(root,'sum.cjs'),'utf8'),/a\+b/)
 assert.ok((await runner.fromChat({action:'progress'},'chat-a')).includes('已完成 24'))
 assert.ok(!(await runner.fromChat({action:'progress',batch:id},'chat-b')).includes('已完成 24'))
 assert.ok(readFileSync(s.flush(id),'utf8').includes('已完成 24'))
 assert.equal(commandPreview('暂停第3项',items.map((t,i)=>({...t,n:i+1}))).action,'pause')
 const debate=runner.create({mode:'discuss',confirmed:true,rows:[{title:'条款差异',body:'版本 A 和 B'}],model:m1.id,reviewer:m2.id,rounds:2,goal:'比较并复核'})
 await until(()=>!runner.activeCount(),'discussion')
 assert.equal(s.counts(debate).done,1)
 assert.equal(s.history(debate,debate+'-1').filter(r=>r.kind==='opinion').length,4)
 assert.ok(s.render(debate,'md').includes('讨论汇总'))
 assert.ok(!JSON.stringify(s.diagnostic()).includes('JOB_'))
 assert.ok(!snapshots.length)
 console.log('3 interactive calls during two pending tasks; 24 completed; isolated chat IDs, pause, reroute, decision, edit, real Node tests, multi-model debate, exports passed')
 const resumed=runner.create({mode:'demo'})
 await until(()=>s.counts(resumed).running===2,'demo')
 await runner.stop()
 assert.equal(s.counts(resumed).paused,6)
 s.set('restoreCheck',resumed)
}finally{
 release();await runner.stop();await host.stop();ms.stop();s.close();f.stop()
}
const db=new Store(data)
assert.equal(db.counts(db.get('restoreCheck')).paused,6)
db.close()
console.log('clean restart OK')
