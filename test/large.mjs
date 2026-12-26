import {Store} from '../core/store.mjs'
import {Runner} from '../core/runner.mjs'
import {join} from 'node:path'
import {performance} from 'node:perf_hooks'
import {mkdtempSync,writeFileSync,statSync} from 'node:fs'
import {EventEmitter} from 'node:events'
import assert from 'node:assert/strict'
const data=mkdtempSync(join(process.env.WB_DEV_HOME,'长记录 '))
const store=new Store(data)
const host=Object.assign(new EventEmitter(),{ready:true,profiles:['dummy']})
const run=new Runner(store,host,{get:()=>({id:'dummy',label:'测试'})})
const output={records:24000,items:500}
const measure=(fn,times=12)=>{
 const samples=[]
 for(let i=0;i<times;i++){
  const start=performance.now()
  fn()
  samples.push(Number((performance.now()-start).toFixed(2)))
 }
 samples.sort((a,b)=>a-b)
 return {median:samples[Math.floor(times/2)],worst:samples.at(-1)}
}
try{
 const id=run.create({model:'dummy',confirmed:true,goal:'检查长期跟踪',rows:Array.from({length:output.items},(_,i)=>({title:'假设任务 '+(i+1),body:'编号'+i+'合成数据内容'.repeat(680),priority:i%3}))})
 const tid=id+'-1'
 const before=process.memoryUsage().rss
 store.tx(()=>{
  for(let i=0;i<output.records;i++)store.line(id,tid,'tool','第 '+i+' 条记录','合成材料用于长记录回归 '.repeat(44))
 })
 output.databaseMiB=Number((statSync(join(data,'tasks.sqlite')).size/1024/1024).toFixed(2))
 const history=store.history(id,tid)
 assert.equal(history.length,50)
 assert.equal(history.at(-1).label,'第 23999 条记录')
 const older=store.history(id,tid,history[0].seq)
 assert.equal(older.length,50)
 assert.equal(older.at(-1).seq,history[0].seq-1)
 output.recentMs=measure(()=>store.history(id,tid))
 output.olderMs=measure(()=>store.history(id,tid,older[0].seq))
 output.batchMs=measure(()=>store.detail(id))
 output.queueMs=measure(()=>store.readyQueue())
 output.shortListMs=measure(()=>store.list())
 output.statusMs=measure(()=>store.overview())
 output.progressMs=measure(()=>store.render(id,'progress'),4)
 output.summaryBytes=Buffer.byteLength(JSON.stringify(store.detail(id)))
 output.last50Bytes=Buffer.byteLength(JSON.stringify(history))
 output.rssDeltaMiB=Math.max(0,Math.round((process.memoryUsage().rss-before)/1048576))
 output.rssMiB=Math.round(process.memoryUsage().rss/1048576)
 output.usesIndex=store.q("EXPLAIN QUERY PLAN SELECT id,batch,priority FROM tasks INDEXED BY t_queue WHERE state='queued' ORDER BY priority DESC,enqueued,n").all().map(x=>x.detail)
 console.log(JSON.stringify(output))
 writeFileSync(join(data,'large.json'),JSON.stringify(output,null,2))
}finally{await run.stop();store.close()}
