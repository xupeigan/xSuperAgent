import assert from 'node:assert/strict'
import {join,dirname,resolve,basename} from 'node:path'
import {mkdtempSync,readFileSync,writeFileSync,existsSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {EventEmitter} from 'node:events'
import {Store} from '../core/store.mjs'
import {Runner} from '../core/runner.mjs'
import {setTimeout as wait} from 'node:timers/promises'
const lab=resolve(process.env.WB_DEV_HOME)
const child=process.argv[2]==='synthetic-child'
const dir=child?resolve(process.argv[3]):mkdtempSync(join(lab,'崩溃恢复 '))
assert.equal(dirname(dir),lab)
assert.match(basename(dir),/^崩溃恢复 [a-zA-Z0-9_-]{6}$/)
const db=join(dir,'tasks.sqlite'),target=join(dir,'effect.txt')
const host=Object.assign(new EventEmitter(),{ready:true,profiles:['fixture']})
const models={get:()=>({id:'fixture',label:'合成核验'})}
if(child){
 assert.ok(!existsSync(db)&&!existsSync(target))
 const store=new Store(dir)
 const run=new Runner(store,host,models)
 const id=run.create({model:'fixture',goal:'中断核验',rows:[{title:'外部动作未确认'},{title:'等待模型响应'},{title:'尚在排队'}],confirmed:true,once:'synthetic-crash-only'})
 const first=store.task(id+'-1'),second=store.task(id+'-2')
 first.state=second.state='running'
 store.putTask(first);store.putTask(second)
 store.receipt(first,'合成动作','test-write-1')
 store.line(id,first.id,'note','最后一个完整事件','已经开始')
 writeFileSync(target,'executed once',{flag:'wx'})
 process.exit(23) // Intentionally skip all workspace cleanup, including the SQLite checkpoint.
}
const p=spawnSync(process.execPath,['--no-warnings=ExperimentalWarning',import.meta.filename,'synthetic-child',dir],{timeout:20000,windowsHide:true,encoding:'utf8'})
assert.equal(p.status,23,p.stderr?.slice(-470))
assert.ok(existsSync(db+'-wal'))
let store=new Store(dir),run=new Runner(store,host,models)
const id=store.get('accepted:synthetic-crash-only')
const status=()=>store.items(id).map(t=>t.state)
assert.equal(store.db.prepare('pragma integrity_check').get().integrity_check,'ok')
assert.deepEqual(status(),['verify','paused','paused'])
let called=0
host.generate=async()=>{called++;return {message:{role:'assistant',content:[{type:'text',text:'核对完成'}]}}}
run.schedule();await wait(250);assert.equal(called,0)
assert.throws(()=>run.update(id,[1],'retry'))
assert.throws(()=>run.update(id,[1],'resume'))
assert.throws(()=>run.update(id,[1],'cancel'))
assert.equal(store.history(id,id+'-1').filter(t=>t.label==='最后一个完整事件').length,1)
const file=store.flush(id)
assert.ok(readFileSync(file,'utf8').includes('待核实'))
run.update(id,[1],'ack')
assert.deepEqual(status(),['paused','paused','paused'])
assert.equal(store.receipts(id+'-1')[0].state,'user_checked')
run.update(id,[2,3],'resume')
for(let i=0;i<200&&store.counts(id).done!==2;i++)await wait(25)
assert.deepEqual(status(),['paused','done','done'])
await run.stop();store.close()
store=new Store(dir)
assert.equal(store.get('accepted:synthetic-crash-only'),id)
assert.deepEqual(status(),['paused','done','done'])
assert.equal(readFileSync(target,'utf8'),'executed once')
assert.equal(called,2)
store.close()
console.log('PASS abrupt child process exit without graceful close, WAL recovery, no automatic replay, explicit reconciliation, selective resume and second reopen')
