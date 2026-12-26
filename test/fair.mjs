import {Runner} from '../core/runner.mjs'
import {Store} from '../core/store.mjs'
import {EventEmitter} from 'node:events'
import assert from 'node:assert/strict'
import {mkdtempSync} from 'node:fs'
import {join} from 'node:path'
import {setTimeout as wait} from 'node:timers/promises'
const data=mkdtempSync(join(process.env.WB_DEV_HOME,'交错委派 '))
const db=new Store(data)
const host=Object.assign(new EventEmitter(),{ready:true,profiles:['local']})
const runner=new Runner(db,host,{get:id=>({id,label:'本机测试'})})
const start=[],waiting=new Map()
async function until(fn){for(let i=0;i<500;i++){if(fn())return;await wait(10)}throw Error('Timed out at '+JSON.stringify(start))}
runner.engine.deliver=async({task,batch,signal})=>{
 const key=batch.title+'-'+task.n
 start.push(key)
 assert.ok(!waiting.has(key))
 await new Promise((resolve,reject)=>{
  const onAbort=()=>{waiting.delete(key);reject(new DOMException('cancel','AbortError'))}
  waiting.set(key,()=>{waiting.delete(key);signal.removeEventListener('abort',onAbort);resolve()})
  signal.addEventListener('abort',onAbort,{once:true})
 })
 return '已核对'
}
const make=(title,count,extra=()=>({}))=>runner.create({confirmed:true,title,model:'local',goal:'逐项核对',rows:Array.from({length:count},(_,i)=>({title:title+(i+1),body:'材料',...extra(i+1)}))})
const release=async(name,num)=>{assert.ok(waiting.has(name));waiting.get(name)();await until(()=>start.length>=num)}
try{
 db.set('concurrency',2)
 const a=make('A',24,()=>({priority:2}))
 await until(()=>waiting.size===2)
 const b=make('B',1)
 runner.update(a,[19],'priority')
 assert.equal(start.length,2)
 await release('A-1',3)
 assert.equal(start[2],'B-1')
 await release('B-1',4)
 assert.equal(start[3],'A-19')
 assert.ok(waiting.has('A-2'))
 assert.equal(db.counts(b).done,1)
 assert.equal(db.counts(a).queued,21)
 console.log('Two slots, 24 high-priority entries plus one new ordinary task',start,'no interruption')
 runner.update(a,db.items(a).filter(x=>['queued','running'].includes(x.state)).map(x=>x.n),'pause')
 await until(()=>runner.active.size===0)
 db.set('concurrency',1)
 const c=make('C',5,n=>({priority:n===4?2:0}))
 await until(()=>waiting.size===1)
 const d=make('D',3,n=>({after:n===1?[]:[1],priority:n===2?2:0}))
 const e=make('E',2)
 const steps=start.length-1
 for(let i=0;i<9;i++)await release(start.at(-1),start.length+1)
 waiting.get(start.at(-1))()
 await until(()=>!runner.active.size)
 const order=start.slice(steps)
 console.log('One slot, three batches including a prerequisite',order)
 assert.deepEqual(order,['C-4','D-1','E-1','C-1','D-2','E-2','C-2','D-3','C-3','C-5'])
 for(const id of [c,d,e])assert.equal(db.counts(id).done,db.batch(id).total)
 assert.equal(db.counts(a).paused,23)
 console.log('PASS later batches run, only free slots, selected priority, prerequisites and paused items respected')
}finally{await runner.stop();db.close()}
