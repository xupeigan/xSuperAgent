import {Workspace} from '../core/server.mjs'
import {fixture,labModels} from './gateway.mjs'
import {mkdtempSync} from 'node:fs'
import {join} from 'node:path'
import {setTimeout as wait} from 'node:timers/promises'
import assert from 'node:assert/strict'

const data=mkdtempSync(join(process.env.WB_DEV_HOME,'服务重连 '))
const app=new Workspace(data)
let interrupts=0,answers=0,hold=true
const until=async(fn,what,seconds=20)=>{
 const t=Date.now()
 while(Date.now()-t<seconds*1000){if(fn())return;await wait(75)}
 throw Error('Timeout '+what)
}
const f=await fixture(async(b,k,a,req)=>{
 if(hold){
  interrupts++
  await new Promise(resolve=>req.socket.once('close',resolve))
  return {text:'已过期，不应提交到任务。'}
 }
 answers++;return {text:'恢复成功'}
})
try{
 const model=app.models.save(labModels(f.url)[0])
 await app.start()
 const id=app.runner.create({model,confirmed:true,goal:'核对材料',rows:Array.from({length:24},(_,n)=>({title:'核对 '+(n+1)}))})
 await until(()=>interrupts===2,'first two requests')
 await assert.rejects(app.restart())
 const worker=app.host.child
 assert.ok(worker?.pid&&worker.spawnfile===process.execPath)
 assert.ok(worker.spawnargs.includes('--profile')&&worker.spawnargs.some(s=>s.startsWith(data)))
 worker.kill() // Solely the child spawned for this isolated synthetic profile.
 await until(()=>!app.host.child&&!app.host.ready&&!app.models.active&&!app.runner.active.size,'child stopped')
 assert.equal(app.store.counts(id).paused,24)
 assert.equal(app.runner.activeCount(),0)
 assert.throws(()=>app.runner.update(id,[1],'resume'),e=>e.code==='HOST_LOADING')
 hold=false
 await app.restart()
 assert.ok(app.host.ready)
 await wait(440)
 assert.equal(answers,0)
 app.runner.update(id,[5,9],'resume')
 await until(()=>app.store.counts(id).done===2,'two selected tasks')
 assert.equal(answers,2);assert.equal(app.store.counts(id).paused,22)
 assert.equal(app.store.task(id+'-1').summary,'')
 assert.equal(app.store.task(id+'-5').summary,'恢复成功')
 assert.ok(app.store.diagnostic().entries.some(e=>e.event==='host_queue_paused'&&e.count===24))
 console.log('PASS real service exit during 2 active + 22 queued. All paused, engine restart, explicit #5 and #9 only.')
}finally{await app.close();f.stop()}
