// No engine imports here. The app owns model credentials and the user owns each grant.
import {spawn} from 'node:child_process'
import {recordOnce} from './capture.mjs'
import {Worker} from 'node:worker_threads'
import {fileURLToPath} from 'node:url'
import {existsSync} from 'node:fs'
import {join,resolve,dirname} from 'node:path'
import {createInterface} from 'node:readline'

const entry=fileURLToPath(new URL('./engine.py',import.meta.url))
const root=dirname(dirname(dirname(entry)))
const bundled=existsSync(join(root,'mini','mini-index.json'))||existsSync(join(root,'Workspace.exe'))
const error=code=>Object.assign(Error(code),{code})
const safeEnv=()=>{
 const env={OPENBLAS_NUM_THREADS:'1',MKL_NUM_THREADS:'1',OMP_NUM_THREADS:'1'}
 for(const k of ['SystemRoot','WINDIR','TEMP','TMP','ProgramFiles','LOCALAPPDATA','USERPROFILE','APPDATA','ProgramData','NUMBER_OF_PROCESSORS','SystemDrive','OS','PROCESSOR_ARCHITECTURE'])
  if(process.env[k])env[k]=process.env[k]
 env.Path=join(process.env.SystemRoot||'C:\\Windows','System32')
 return env
}
function prepare(config,group,signal){
 return new Promise((ok,fail)=>{
  if(signal.aborted)return fail(error('CANCELLED'))
  const w=new Worker(new URL('./unpack.mjs',import.meta.url),{workerData:{...config,group},execArgv:[],env:safeEnv()})
  let settled=false
  const finish=(issue,dir)=>{
   if(settled)return
   settled=true;clearTimeout(timer);signal.removeEventListener('abort',cancel)
   if(issue){w.terminate().catch(()=>{});fail(error(issue))}else ok(dir)
  }
  const cancel=()=>finish('CANCELLED')
  const timer=setTimeout(()=>finish('PACK_TIMEOUT'),120000)
  signal.addEventListener('abort',cancel,{once:true})
  w.once('message',m=>finish(m?.error||(!m?.folder?'PACK':null),m?.folder))
  w.once('error',()=>finish('PACK'))
  w.once('exit',()=>finish('PACK'))
 })
}
class Pipe{
 constructor(role,driver){
  this.role=role;this.driver=driver
  this.sequence=0;this.current=null;this.idle=null
 }
 async boot(signal){
  const {config,fixture}=this.driver
  const base=await prepare(config,'base',signal)
  const tail=this.role==='voice'?[await prepare(config,'voice',signal)]:fixture?[String(fixture)]:[]
  if(signal.aborted)throw error('CANCELLED')
  const proc=spawn(join(base,'python.exe'),['-I','-B','-S','-X','utf8',entry,this.role,...tail],{
   windowsHide:true,cwd:base,env:safeEnv(),stdio:['pipe','pipe','ignore'],shell:false
  })
  this.child=proc
  const lost=()=>{if(this.child===proc)this.stop('WORKER')}
  proc.on('error',lost);proc.once('exit',lost)
  proc.stdin.on('error',lost);proc.stdout.on('error',lost)
  const lines=createInterface({input:proc.stdout,crlfDelay:Infinity})
  lines.on('line',str=>{
   const req=this.current
   if(this.child!==proc||!req)return
   if(str.length>3400000){this.stop('LARGE');return}
   let msg
   try{msg=JSON.parse(str)}catch{return this.stop('WORKER')}
   if(msg?.seq!==req.seq)return this.stop('WORKER')
   if(msg.event){
    if(['listening','speech','decoding'].includes(msg.event))req.event(msg.event)
    return
   }
   if(msg.error)return req.end(error(/^[A-Z_]{2,32}$/.test(msg.error)?msg.error:'WORKER'))
   if(!Object.hasOwn(msg,'result'))return this.stop('WORKER')
   req.end(null,msg.result)
  })
  lines.on('error',lost)
 }
 async request(op,p={},event=()=>{}){
  if(this.current)throw error('BUSY')
  clearTimeout(this.idle)
  const seq=++this.sequence,ac=new AbortController()
  return new Promise((ok,fail)=>{
   const end=(e,r)=>{
    if(this.current!==req)return
    this.current=null;clearTimeout(req.timer)
    if(this.child){
     const ms=this.role==='voice'?this.driver.voiceIdle:this.driver.desktopIdle
     this.idle=setTimeout(()=>this.stop(),ms);this.idle.unref()
    }
    if(e)fail(e);else ok(r)
   }
   const req=this.current={end,event,seq,ac}
   const start=async()=>{
    if(!this.child)await this.boot(ac.signal)
    if(this.current!==req||ac.signal.aborted)return
    // A hung capture can be killed without blocking the Node event loop.
    req.timer=setTimeout(()=>{if(this.current===req)this.stop(op==='run'?'UNCERTAIN':'TIMEOUT')},this.role==='voice'?55000:op==='run'?8500:14000)
    const body=JSON.stringify({...p,seq,op})
    if(body.length>2450000)return end(error('LARGE'))
    this.child.stdin.write(body+'\n')
   }
   start().catch(e=>{if(this.current===req)this.stop(ac.signal.aborted?'CANCELLED':e?.code||'WORKER')})
  })
 }
 stop(code='CANCELLED'){
  const proc=this.child
  this.child=null
  clearTimeout(this.idle)
  this.current?.ac.abort()
  this.current?.end(error(code))
  if(proc){proc.stdin.destroy();proc.stdout.destroy();try{proc.kill()}catch{}}
 }
}
export class MiniDriver{
 constructor({where,cache,fixture=0,voiceIdle=45000,desktopIdle=155000}={}){
  this.config=bundled?{where:process.env.PH_MINI_HOME||join(root,'mini'),cache:join(dirname(dirname(root)),'mini-cache')}:
   {where:resolve(where||process.env.WB_MINI_HOME||join(root,'mini')),cache:resolve(cache||process.env.WB_MINI_CACHE||join(process.env.LOCALAPPDATA||root,'SuperAgentRuntime','mini-cache'))}
  if(fixture!==0&&!(Number.isSafeInteger(fixture)&&fixture>0))throw error('FIXTURE_ONLY')
  this.fixture=this.targetFixture=fixture
  this.micFile=bundled?join(root,'VoiceInput.exe'):process.env.WB_VOICE_INPUT||''
  this.practiceFile=bundled?join(root,'Practice.exe'):process.env.WB_PRACTICE||''
  this.canPractice=!!this.practiceFile&&existsSync(this.practiceFile)
  this.voiceIdle=voiceIdle;this.desktopIdle=desktopIdle
  this.vision=new Pipe('desktop',this);this.audio=new Pipe('voice',this)
 }
 request(op,p){return this.vision.request(op,p)}
 voice(event){
  if(this.targetFixture||process.env.PH_VERIFY_ROOT)throw error('FIXTURE_ONLY')
  return this.utterance(event)
 }
 async utterance(event,sample){
  if(this.recording)throw error('BUSY')
  const ac=this.recording=new AbortController()
  try{
   const [data]=await Promise.all([recordOnce(this.micFile,safeEnv(),event,ac.signal,sample),this.audio.request('warm')])
   if(this.recording!==ac||ac.signal.aborted)throw error('CANCELLED')
   return await this.audio.request('sample',{data})
  }finally{
   ac.abort()
   if(this.recording===ac)this.recording=null
  }
 }
 async openPractice(){
  if(!this.canPractice)throw error('MISSING')
  this.releaseVision()
  const proc=this.practice=spawn(this.practiceFile,[this.targetFixture||!bundled||process.env.PH_VERIFY_ROOT?'--isolated':'--practice'],{windowsHide:true,env:safeEnv(),cwd:dirname(this.practiceFile),stdio:['pipe','pipe','ignore']})
  proc.stdin.on('error',()=>{})
  return new Promise((resolve,reject)=>{
   let settled=false
   const finish=ok=>{
    if(settled)return
    settled=true;clearTimeout(timer)
    if(ok&&proc.pid>0&&this.practice===proc&&proc.exitCode===null){this.fixture=proc.pid;resolve()}
    else reject(error('PRACTICE'))
   }
   const timer=setTimeout(()=>finish(false),8500)
   proc.on('error',()=>finish(false))
   proc.once('exit',()=>finish(false))
   createInterface({input:proc.stdout}).once('line',line=>finish(line.trim()==='READY'))
  })
 }
 stop(){this.releaseVision();this.releaseVoice()}
 releaseVision(){
  this.vision.stop();this.fixture=this.targetFixture
  const p=this.practice;this.practice=null
  if(p){p.stdin.end();const timer=setTimeout(()=>{if(p.exitCode===null)try{p.kill()}catch{}},1200);timer.unref()}
 }
 releaseVoice(){this.recording?.abort();this.recording=null;this.audio.stop()}
}
