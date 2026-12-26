// The device runs independently of pack verification and ASR. Only the parent sees the short PCM buffer.
import {spawn} from 'node:child_process'
import {createInterface} from 'node:readline'
import {dirname} from 'node:path'
const fault=code=>Object.assign(Error(code),{code})
export function recordOnce(exe,env,event,signal,sample){
 const replay=typeof sample==='string'
 return new Promise((resolve,reject)=>{
  if(signal.aborted)return reject(fault('CANCELLED'))
  if(!exe)return reject(fault('MISSING'))
  const proc=spawn(exe,[replay?'--sample':'--one'],{windowsHide:true,stdio:['pipe','pipe','ignore'],shell:false,cwd:dirname(exe),env})
  const lines=createInterface({input:proc.stdout,crlfDelay:Infinity})
  let complete=false,opened=false,speaking=false
  const finish=(code,data)=>{
   if(complete)return
   complete=true;signal.removeEventListener('abort',cancel);clearTimeout(timeout)
   proc.stdin.end()
   if(proc.exitCode===null){
    const limit=setTimeout(()=>{if(proc.exitCode===null)try{proc.kill()}catch{}},350)
    limit.unref()
   }
   if(code)reject(fault(code));else resolve(data)
  }
  const cancel=()=>finish('CANCELLED')
  const timeout=setTimeout(()=>finish('MIC_DROPPED'),33000)
  signal.addEventListener('abort',cancel,{once:true})
  proc.once('error',()=>finish('MIC'))
  proc.once('close',()=>finish('MIC'))
  proc.stdin.on('error',()=>finish('MIC'));proc.stdout.on('error',()=>finish('MIC'))
  lines.on('error',()=>finish('MIC'))
  lines.on('line',line=>{
   if(complete)return
   if(line==='OPEN'&&!opened){opened=true;event('listening');return}
   if(line==='SPEECH'&&opened&&!speaking){speaking=true;event('speech');return}
   if(line==='EMPTY')return finish('NO_SPEECH')
   if(line==='DROPPED')return finish('MIC_DROPPED')
   if(speaking&&line.startsWith('PCM ')&&line.length<1100000&&/^[a-zA-Z0-9+/]+=*$/.test(line.slice(4))){
    event('decoding');finish('',line.slice(4));return
   }
   finish('MIC')
  })
  proc.stdin.write((replay?sample:'START_ONCE')+'\n')
 })
}
