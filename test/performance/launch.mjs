import {pathToFileURL} from 'node:url'
import {join,resolve,basename,dirname} from 'node:path'
import {once} from 'node:events'
import {spawn} from 'node:child_process'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync,writeFileSync,mkdtempSync,readdirSync,existsSync}from 'node:fs'
import {setTimeout as delay}from 'node:timers/promises'
import assert from 'node:assert/strict'
const lab=process.env.MEM_LAB
const mod=id=>import(pathToFileURL(join(process.env.WB_SOURCE,id)).href)
const {Models}=await mod('core/models.mjs')
const {fixture,labModels}=await mod('test/gateway.mjs')
const scenario=process.argv[2],target=process.argv[3]||''
const official=scenario==='stock'
const history=scenario.startsWith('history')
const participants=official?3:8
const exe=target||readFileSync(join(lab,'mix-bench.txt'),'utf8').trim()
assert.equal(basename(exe),'Workspace.exe')
assert.ok(exe.startsWith(dirname(process.env.MEM_ORIGINAL)+'\\probe-'))
const q=mkdtempSync(join(lab,scenario+'-')),data=join(q,'PersonalHarness')
console.log('root',q)
const lines=Array.from({length:24},(_,i)=>'材料 WB-CARD-'+(i+1)+' 核对交付日期').join('\n')
const out={scenario,steps:[],background:0,foreground:0,auto:0,review:0,cancelled:0}
function log(event,n=0){
 const row={ms:Date.now(),event,n}
 out.steps.push(row)
 console.log(new Date().toISOString().slice(11,21),event,n)
 writeFileSync(join(q,'phase.ndjson'),JSON.stringify(row)+'\n',{flag:'a'})
}
let released=false,activate
const block=new Promise(r=>activate=r)
const fg=new Set()
let readyToReturn
const f=await fixture(async(b,keys,anthropic,req)=>{
 const input=JSON.stringify(b.messages)
 const system=JSON.stringify(b.system||b.messages[0])
 if(system.includes('总协调人')){out.auto++;log('summary');return {text:'所有 24 项已经核对，独立复核了 #5、#9。'}}
 if(system.includes('仅有阅读权限')){out.review++;return{text:JSON.stringify({decision:'accept',finding:'所附材料已核对。'})}}
 if(keys.includes('super_agent')&&input.includes('PACKED_ASSIGN')){
  if(!b.messages.some(m=>m.role==='tool')){log('preview');return{tool:'super_agent',args:{action:'preview',lines,goal:'逐项复核交付日是否明确，给出需要确认的问题。仅使用合成材料。'}}}
  return{text:'已生成委派预览，请在右边核对。'}
 }
 const chat=input.match(/PACKED_CHAT_(\d+)/)
 if(chat&&keys.includes('super_agent')){
  fg.add(Number(chat[1]));out.foreground=fg.size
  req.socket.on('close',()=>{if(!released)out.cancelled++})
  log('front',fg.size)
  if(fg.size===participants){
   assert.equal(out.background,2)
   const ms=official?17000:Number(process.env.MEM_HOLD_MS||27000)
   log('overlap',ms)
   readyToReturn=setTimeout(()=>{released=true;log('release');activate()},ms)
  }
  await block
  const story='对照合成记录检查提交边界、状态变化和后续需要复核的依据。'
  return{text:'第 '+chat[1]+' 份独立材料已收到'+(official?'':'\n\n'+story.repeat(85))}
 }
 if(input.includes('WB-CARD-')&&keys.includes('need_user')){
  out.background++
  if(out.background===2)log('background',2)
  if(out.background<=2)await block
  await delay(190)
  return{text:'已核对所附条目，示例未指定日期，需补充交付期。'+(official?'':'\n\n'+('合成材料用于检查并行工作与资源消耗。'.repeat(65)))}
 }
 return {text:'合成记录，已收到追问。'}
})
let child,tracker
try{
 writeFileSync(join(q,'test-scope.txt'),'Synthetic only')
 writeFileSync(join(q,'test-flow.txt'),'synthetic loopback only')
 writeFileSync(join(q,'scenario.txt'),scenario)
 if(scenario.includes('stockview')){
  const {Store}=await mod('core/store.mjs')
  const db=new Store(data)
  db.set('history-policy',{windowed:false,trim:false})
  db.close()
 }
 const ms=new Models(data)
 for(const m of labModels(f.url))ms.save({...m,timeout:Number(process.env.MEM_MODEL_TIMEOUT||180)})
 if(history||scenario.startsWith('mixed')){
  const {seed}=await import('./seed.mjs')
  await seed(data,q,scenario)
 }
 const env={...process.env,PH_VERIFY_ROOT:q}
 for(const k of Object.keys(env))if(k.startsWith('WB_')||k.startsWith('MEM_')||k==='DSH_PATH'||k==='PLAYWRIGHT_MJS')delete env[k]
 log('launch')
 child=spawn(exe,[],{cwd:dirname(exe),windowsHide:true,env,stdio:'ignore'})
 tracker=spawn(process.env.MEM_PY||'python.exe',['-B',join(lab,'watch.py'),String(child.pid),q],{cwd:lab,windowsHide:true,stdio:'inherit'})
 const traceEnd=once(tracker,'exit')
 const [code]=await once(child,'exit')
 const [tcode]=await traceEnd
 const trace=readFileSync(join(q,'verification.txt'),'utf8')
 console.log('exit',code,tcode,trace.split(/\r?\n/).slice(-9))
 assert.equal(code,0);assert.equal(tcode,0)
 assert.ok(trace.includes('QA_SUCCESS')&&trace.includes('Service exited True'))
 if(!history){
  assert.equal(out.foreground,participants)
  assert.equal(out.background,24)
  assert.equal(out.cancelled,0)
  assert.equal(out.auto,1);assert.equal(out.review,2)
  const db=new DatabaseSync(join(data,'tasks.sqlite'),{readOnly:true})
  const rows=db.prepare('SELECT state FROM tasks').all()
  assert.equal(rows.length,24);assert.ok(rows.every(x=>x.state==='done'))
  assert.equal(db.prepare('pragma integrity_check').get().integrity_check,'ok')
  db.close()
 }
 out.success=true
 console.log('PASS',scenario)
}finally{
 if(readyToReturn)clearTimeout(readyToReturn);activate();f.stop()
 writeFileSync(join(q,'stats.json'),JSON.stringify(out,null,2))
}
