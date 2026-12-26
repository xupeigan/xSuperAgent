// Reproduce a Windows ephemeral allocation that browsers cannot open, without
// changing any OS settings. No user data or external service is used.
import {EventEmitter} from 'node:events'
import {syncBuiltinESMExports} from 'node:module'
import {createServer} from 'node:http'
import child from 'node:child_process'
import {join} from 'node:path'
import {mkdtempSync} from 'node:fs'
import assert from 'node:assert/strict'
import {httpPort,listenLoopback} from '../core/loopback.mjs'
import {endpoint} from '../core/models.mjs'
import {Harness} from '../adapters/deepseek/host.mjs'

for(const n of [0,1,6000,6566,6665,6666,6667,6668,6669,6679,6697,10080,65536,NaN])assert.equal(httpPort(n),false)
for(const n of [80,443,5050,6600,6670,8080,49152,65535])assert.equal(httpPort(n),true)
assert.throws(()=>endpoint('http://127.0.0.1:6668','openai'),e=>e.code==='MODEL_PORT')
assert.equal(endpoint('https://example.test:9443','openai'),'https://example.test:9443/v1/chat/completions')
class Assign extends EventEmitter{
 constructor(seq){super();this.seq=seq;this.n=0;this.closed=0}
 listen(n,ip){assert.equal(n,0);assert.equal(ip,'127.0.0.1');this.port=this.seq[this.n++]??6668;queueMicrotask(()=>this.emit('listening'))}
 address(){return {port:this.port}}
 close(cb){this.closed++;queueMicrotask(cb)}
}
const sample=new Assign([6668,6669,45001]),logs=[]
assert.equal(await listenLoopback(sample,k=>logs.push(k)),45001)
assert.equal(sample.closed,2);assert.deepEqual(logs,['local_port_retry','local_port_retry'])
const exhausted=new Assign([])
await assert.rejects(listenLoopback(exhausted),e=>e.code==='LOCAL_PORT')
assert.equal(exhausted.n,16);assert.equal(exhausted.closed,16)
const actual=createServer((req,res)=>res.end('verified'))
try{
 const port=await listenLoopback(actual)
 assert.equal(await fetch('http://127.0.0.1:'+port).then(r=>r.text()),'verified')
}finally{actual.closeAllConnections();actual.close()}

// Emit a deterministic CLI boot trace only in this isolated test process.
const original=child.spawn
const data=mkdtempSync(join(process.env.WB_DEV_HOME,'窗口端口 '))
const cliPorts=[6668,45444,6668]
const host=new Harness({data,log:k=>logs.push(k)})
const events=[]
host.on('ready',url=>events.push(new URL(url).port))
try{
 child.spawn=()=>{
  const proc=new EventEmitter(),port=cliPorts.shift()
  assert.ok(port)
  proc.connected=true;proc.stdout=new EventEmitter();proc.stderr=new EventEmitter()
  proc.send=m=>{
   if(m.op==='halt'){
    proc.connected=false
    queueMicrotask(()=>proc.emit('close',0))
   }
  }
  queueMicrotask(()=>{
   proc.emit('message',{wb:1,op:'ready'})
   proc.stdout.emit('data',Buffer.from('http://127.0.0.1:'+port+'/test-profile-only\n'))
  })
  return proc
 }
 syncBuiltinESMExports()
 await host.start([],'http://127.0.0.1:40000')
 assert.deepEqual(events,['45444']);assert.equal(host.ready,true)
 assert.equal(logs.filter(k=>k==='local_port_retry').length,3)
 await host.stop()
 host.once('exit',()=>{void host.stop()})
 await assert.rejects(host.start([],'http://127.0.0.1:40000'),e=>e.code==='HOST_PORT')
 assert.equal(host.child,null);assert.deepEqual(events,['45444'])
 console.log('PASS rejected model port, bounded loopback reassignment, actual fetch, no unusable window, stop cancels restart')
}finally{child.spawn=original;syncBuiltinESMExports();await host.stop()}
