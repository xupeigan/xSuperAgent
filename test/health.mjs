import {strict as assert} from 'node:assert'
import {join} from 'node:path'
import {mkdtempSync,readFileSync} from 'node:fs'
import {EventEmitter} from 'node:events'
import {setTimeout as wait} from 'node:timers/promises'
import {PressurePolicy} from '../core/health.mjs'
import {Workspace} from '../core/server.mjs'
import {Store} from '../core/store.mjs'
import {Runner} from '../core/runner.mjs'
const lab=mkdtempSync(join(process.env.WB_DEV_HOME,'资源记录 '))
let free=9000
const fake=new PressurePolicy(()=>[free,16384])
assert.equal(fake.sample(6,2,false).effective,6)
free=1660
assert.equal(fake.sample(6,0,false).effective,2)
assert.equal(fake.sample(6,1,false).effective,1)
free=900
assert.equal(fake.sample(6,0,false,100).effective,1)
free=6000
assert.equal(fake.sample(6,0,false,200).effective,1)
assert.equal(fake.sample(6,0,false,8300).effective,6)
assert.equal(fake.sample(6,0,true,8500).effective,1)
const data=join(lab,'test')
const app=new Workspace(data)
const diagnostic=()=>app.action({op:'diagnostic'})
const tick=()=>({processes:13,measured:13,complete:true,ws:702,commit:866,window:15,web:356,service:28,engine:300,other:3,total:16384,available:4010,secret:'CONFIDENTIAL-X',name:'C:\\Users\\synthetic\\project'})
try{
 const service=app.health
 const ago=Date.now()-130000
 const row=service.record(tick(),app.runner.capacity(),0)
 assert.ok(row.complete)
 service.add('memory',{...row,time:undefined},ago)
 app.nativeSample(JSON.stringify({...tick(),measured:12}))
 app.nativeSample('null')
 app.nativeSample(JSON.stringify({secret:'CONFIDENTIAL-X'}))
 app.nativeSample(JSON.stringify({...tick(),ws:-1}))
 const old=service.add('mark',{code:'SLOW'},ago)
 const mark=await app.action({op:'mark',code:'MODEL'})
 await assert.rejects(app.action({op:'mark',code:'CONFIDENTIAL-X'}))
 app.nativeSample(JSON.stringify(tick()))
 const diag=await diagnostic()
 assert.equal(diag.samples.length,4);assert.equal(diag.markers.length,2)
 assert.equal(diag.samples.filter(x=>!x.complete).length,1)
 assert.ok(!JSON.stringify(diag).includes('CONFIDENTIAL-X'))
 assert.ok(!JSON.stringify(diag).includes('project'))
 const {preview,...near}=await app.action({op:'diagnostic',mark:mark.time})
 assert.equal(near.markers.length,1)
 assert.equal(near.samples.length,3)
 assert.equal(near.clip.at,mark.time)
 assert.ok(!near.markers.some(x=>x.time===old.time))
 const prior=near.entries.length
 await app.action({op:'mark',code:'MEMORY'})
 const out=await app.action({op:'export',format:'diag',preview})
 assert.deepEqual(JSON.parse(readFileSync(out.file,'utf8')),near)
 await app.action({op:'monitor',enabled:false})
 app.nativeSample(JSON.stringify(tick()))
 app.log('chat_activity',{rss:5000,active:2});app.log('memory_parent',{rss:6000})
 const after=await diagnostic()
 assert.ok(after.entries.length>prior)
 assert.equal(after.samples.length,4)
 assert.ok(!after.entries.some(x=>x.rss===5000||x.rss===6000))
 app.store.tx(()=>{
  for(let i=0;i<1460;i++)service.add('memory',{...row,time:undefined},Date.now()+i)
  for(let i=0;i<75;i++)service.add('mark',{code:'SLOW'},Date.now()+i)
 })
 assert.equal(service.rows('memory').length,1440);assert.equal(service.rows('mark').length,64)
 await assert.rejects(app.action({op:'diagnostic',mark:mark.time}))
}finally{app.store.close()}
const reopened=new Workspace(data)
assert.equal(reopened.health.enabled,false)
reopened.store.close()

const store=new Store(join(lab,'work'))
const host=Object.assign(new EventEmitter(),{profiles:['local'],ready:true,front:8})
const r=new Runner(store,host,{get:id=>({id,label:'测试模型'})})
r.pressure=new PressurePolicy(()=>[free,16384])
const pending=new Map(),seen=[]
async function until(fn){for(let j=0;j<400;j++){if(fn())return;await wait(10)}throw Error('Timed out')}
r.engine.deliver=async({task,signal})=>{
 seen.push(task.n)
 await new Promise((resolve,reject)=>{
  pending.set(task.n,()=>{pending.delete(task.n);resolve()})
  signal.addEventListener('abort',()=>reject(Error('unexpected cancellation')),{once:true})
 })
 return '核对完成'
}
try{
 const batch=r.create({model:'local',confirmed:true,goal:'测试',rows:Array.from({length:5},(_,i)=>({title:'样本'+i,body:'合成记录'}))})
 await until(()=>pending.size===2)
 free=950;r.schedule();await wait(50);assert.equal(r.capacity().effective,1);assert.equal(r.active.size,2)
 pending.get(1)();await until(()=>r.active.size===1);await wait(150);assert.equal(seen.length,2)
 pending.get(2)();await until(()=>pending.has(3));assert.equal(r.active.size,1)
 free=5500;r.capacity();r.pressure.relaxAt=Date.now()-1;r.schedule()
 await until(()=>pending.has(4));assert.equal(r.active.size,2)
 pending.get(3)();pending.get(4)();await until(()=>pending.has(5));pending.get(5)()
 await until(()=>r.active.size===0)
 assert.equal(store.counts(batch).done,5);assert.equal(host.front,8)
 console.log('PASS thresholds, cool-off, no eviction of running work, sampled counters, reject extras, opt-out, retention, incident clips and immutable export')
}finally{await r.stop();store.close()}
