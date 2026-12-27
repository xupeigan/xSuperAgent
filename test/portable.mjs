import {fixture,labModels} from './gateway.mjs'
import {Models} from '../core/models.mjs'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync,writeFileSync,existsSync,mkdtempSync,mkdirSync,copyFileSync} from 'node:fs'
import {resolve,join,dirname,basename} from 'node:path'
import {spawn,execFile} from 'node:child_process'
import {once} from 'node:events'
import {promisify} from 'node:util'
import {setTimeout as delay} from 'node:timers/promises'
import assert from 'node:assert/strict'

const file=resolve(process.argv[2]),actual=basename(file)==='SuperAgent.exe'
assert.ok((actual||basename(file)==='Workspace.exe')&&existsSync(file))
const lab=process.env.WB_DEV_HOME,root=mkdtempSync(join(lab,'整体验收 ')),data=join(root,'PersonalHarness')
let release,child,measuring=false,background=0,aborted=0,review=0,auto=0
const held=new Promise(r=>release=r),foreground=new Set()
const out={mode:actual?'single exe':'development',profile:basename(root)}
console.log(root)
const seen=async label=>{
 const start=Date.now(),file=join(root,'verification.txt')
 while(Date.now()-start<56000){
  if(child?.exitCode!==null)return false
  if(existsSync(file)&&readFileSync(file,'utf8').includes(label))return true
  await delay(100)
 }
 return false
}
async function measure(){
 try{
  if(actual&&!await seen('NATIVE_MINI_ARMED'))throw Error('No concurrent practice')
  const file=join(import.meta.dirname,'process-memory.ps1')
  const r=await promisify(execFile)(process.env.WB_PWSH||'pwsh.exe',['-NoLogo','-NoProfile','-NonInteractive','-File',file,'-LaunchProcess',String(child.pid)],{windowsHide:true,timeout:34000})
  out.memory=JSON.parse(r.stdout.trim())
  console.log(out.memory.map(({total,measured,privateMiB,committedMiB})=>({total,measured,privateMiB,committedMiB})))
 }catch(e){out.measureError=e.code;console.log('Memory sample unavailable',e.message.slice(0,200))}
 finally{
  if(actual){
   writeFileSync(join(root,'measurement.complete'),'Measured synthetic requests')
   out.concurrentPractice=await seen('NATIVE_MINI_OK')
  }
  release()
 }
}
function checkAll(){
 if(!measuring&&background===2&&foreground.size===3){
  out.overlap={background,foreground:foreground.size};measuring=true;console.log('Held concurrently',out.overlap);void measure()
 }
}
const lines=Array.from({length:24},(_,i)=>'材料 WB-CARD-'+(i+1)+' 核对交付日期').join('\n')
const f=await fixture(async(b,keys,anthropic,req)=>{
 const input=JSON.stringify(b.messages)
 if(keys.includes('super_agent'))assert.ok(!keys.includes('cua_run_code'),'Desktop control should be off in a fresh profile')
 const system=JSON.stringify(b.system||b.messages[0])
 if(system.includes('总协调人')){auto++;return {text:'所有 24 项已经核对，独立复核了 #5、#9。'}}
 if(system.includes('仅有阅读权限')){
  assert.ok(anthropic&&keys.length===0);review++
  return {text:JSON.stringify({decision:'accept',finding:'所附材料已核对。'})}
 }
 if(keys.includes('super_agent')&&input.includes('PACKED_ASSIGN')){
  const steps=b.messages.filter(m=>m.role==='tool')
  assert.ok(['glob','grep','read','read_document'].every(k=>keys.includes(k)))
  assert.ok(['edit','write','apply_patch','pwsh','bash'].every(k=>!keys.includes(k)))
  if(!steps.length)return {tool:'read',args:{file_path:'交付说明.md'}}
  assert.match(input,/QA-DEADLINE-019/)
  if(steps.length===1)return {tool:'read_document',args:{file_path:'参考.xlsx',page:2,start:2,lines:1}}
  assert.match(input,/REQ-001/)
  assert.doesNotMatch(input,/REQ-002|BUG-001/)
  out.readEvidence=true
  if(steps.length===2)return {tool:'super_agent',args:{action:'preview',lines,goal:'逐项复核交付日是否明确，给出需要确认的问题。仅使用合成材料。'}}
  return {text:'已生成委派预览，请在主会话核对。'}
 }
 const chat=input.match(/PACKED_CHAT_(\d+)/)
 if(chat&&keys.includes('super_agent')){
  foreground.add(+chat[1]);console.log('front',chat[1])
  req.socket.on('close',()=>{if(!measuring)aborted++})
  checkAll();await held
  return {text:'第 '+chat[1]+' 份独立材料已收到'}
 }
 if(input.includes('WB-CARD-')&&keys.includes('need_user')){
  assert.equal(keys.length,1);background++
  if(background<=2){console.log('back',background);checkAll();await held}
  await delay(105)
  return {text:'已核对所附条目，示例未指定日期，需补充交付期。'}
 }
 return {text:'合成验收记录'}
})
try{
 writeFileSync(join(root,'test-scope.txt'),'Synthetic only')
 writeFileSync(join(root,'test-flow.txt'),'synthetic loopback only')
 if(actual)writeFileSync(join(root,'test-desktop.txt'),'isolated practice only')
 const models=new Models(data)
 const scope=join(data,'profile','Documents','deepseek-harness','default-workspace')
 mkdirSync(scope,{recursive:true})
 writeFileSync(join(scope,'交付说明.md'),'验收编号 QA-DEADLINE-019。对照第二张表第一项的付款约定。')
 copyFileSync(new URL('../examples/sample.xlsx',import.meta.url),join(scope,'参考.xlsx'))
 for(const m of labModels(f.url))models.save(m)
 const env={...process.env,PH_VERIFY_ROOT:root}
 if(actual)for(const k of Object.keys(env))if(k.startsWith('WB_')||k==='DSH_PATH'||k==='PLAYWRIGHT_MJS')delete env[k]
 const start=Date.now()
 child=spawn(file,[],{cwd:dirname(file),windowsHide:true,env,stdio:'ignore'})
 const [code]=await once(child,'exit')
 out.totalMs=Date.now()-start
 const state=join(root,'verification.txt')
 const trace=existsSync(state)?readFileSync(state,'utf8'):''
 console.log(code,trace.trim().split(/\r?\n/).slice(-13).join('\n'))
 assert.equal(code,0)
 assert.ok(trace.includes('NATIVE_HANDOFF_OK')&&trace.includes('NATIVE_FOREGROUND_3_BACKGROUND_24_OK')&&trace.includes('Service exited True'))
 assert.equal(out.readEvidence,true)
 assert.deepEqual(out.overlap,{background:2,foreground:3})
 assert.equal(aborted,0)
 assert.equal(review,2);assert.equal(background,24);assert.equal(auto,1)
 const db=new DatabaseSync(join(data,'tasks.sqlite'),{readOnly:true})
 assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok')
 const items=db.prepare('SELECT n,state,doc FROM tasks ORDER BY n').all()
 assert.ok(trace.includes('NATIVE_SUPERVISOR')&&trace.includes('NATIVE_COUNTERS_OK')&&trace.includes('NATIVE_SETTINGS_OK'))
 const records=db.prepare("SELECT kind,doc FROM health").all()
 assert.ok(records.some(x=>x.kind==='mark'&&JSON.parse(x.doc).code==='MANUAL'))
 const samples=records.filter(x=>x.kind==='memory').map(x=>JSON.parse(x.doc))
 assert.ok(samples.some(x=>x.complete&&x.ws>0&&x.web>0&&x.engine>0&&x.measured===x.processes))
 assert.ok(!db.prepare("SELECT 1 FROM diagnostics WHERE category IN ('adapter_limited','monitor_error')").get())
 assert.ok(db.prepare("SELECT 1 FROM diagnostics WHERE category='adapter_loaded'").get())
 if(actual){
  assert(out.concurrentPractice&&out.memory?.some(s=>s.details.some(m=>m.name.startsWith('python'))))
  assert(trace.includes('NATIVE_MINI_OK')&&trace.includes('DOCK_OPEN')&&trace.includes('DOCK_CLOSED'))
  const progress=readFileSync(join(data,'progress','desktop','进度.md'),'utf8')
  assert(progress.includes('读回一致')&&!progress.includes('测试通过'))
  const desk=samples.filter(s=>s.complete&&s.desktop>0)
  assert(desk.length>0)
  out.desktop={practice:true,workerMiB:Math.max(...desk.map(s=>s.desktop)),dock:true,stopped:true}
 }
 out.samples=samples.length;out.marked=true;out.extension=true
 assert.equal(items.length,24)
 assert.ok(items.every(t=>t.state==='done'))
 assert.deepEqual(items.filter(t=>JSON.parse(t.doc).audit).map(t=>t.n),[5,9])
 const id=JSON.parse(items[0].doc).batch
 assert.ok(existsSync(join(data,'progress',id,'进度.md')))
 out.logs=db.prepare("select category,fields from diagnostics where category in ('panel_ready','chat_ready','bootstrap_prepare','web_error','ui_failure','toolbar_ready')").all()
 assert.ok(!out.logs.some(x=>x.category.endsWith('_error')||x.category.endsWith('failure')))
 db.close()
 console.log('PASS 24 completed, 3 original DSH sessions pending, selected cross-model review, report, markdown, SQLite')
}finally{
 Object.assign(out,{background,foreground:foreground.size,review,auto,aborted})
 writeFileSync(join(root,'portable.json'),JSON.stringify(out,null,2))
 release();f.stop()
}
