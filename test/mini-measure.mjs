// Offline benchmark. A synthetic WAV folder and the separate test form are the only inputs.
import assert from 'node:assert/strict'
import {MiniDriver} from '../adapters/miniskydive/driver.mjs'
import {fixture,sample,sleep,wait} from './mini-fixture.mjs'
import {readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {execFileSync} from 'node:child_process'
import {version} from '../core/lib.mjs'
const pcm=process.env.WB_PCM
assert(pcm,'WB_PCM should point to the synthetic dev-tools/speech folder')
const corpus=JSON.parse(readFileSync(join(pcm,'cases.json'),'utf8'))
const form=await fixture(),dir=form.dir
console.log('Root',dir)
const opts={cache:join(dir,'cache'),fixture:form.pid}
const driver=new MiniDriver(opts)
const report={version,synthetic:true,api:false,microphone:false,voiceMs:[],renderMs:[],memory:[],audio:[]}
function pressure(at){
 const ids=[driver.audio.child?.pid,driver.vision.child?.pid].filter(n=>n>0)
 assert(ids.length)
 const script="$ErrorActionPreference='Stop';$r=@(Get-CimInstance Win32_PerfFormattedData_PerfProc_Process -Property IDProcess,WorkingSetPrivate,PrivateBytes|Where-Object {$_.IDProcess -in @("+ids.join(',')+")});[pscustomobject]@{processes=$r.Count;privateMiB=[math]::Round(($r |Measure-Object WorkingSetPrivate -Sum).Sum/1MB,1);committedMiB=[math]::Round(($r|Measure-Object PrivateBytes -Sum).Sum/1MB,1)}|ConvertTo-Json -Compress"
 const result=JSON.parse(execFileSync(process.env.WB_PWSH||'pwsh.exe',['-NoLogo','-NoProfile','-NonInteractive','-Command',script],{windowsHide:true,timeout:27000,encoding:'utf8'}))
 assert.equal(result.processes,ids.length)
 report.memory.push({at,...result})
 console.log(at,JSON.stringify(result))
}
function distance(a,b){
 let t=Array.from({length:b.length+1},(_,i)=>i)
 for(let i=1;i<=a.length;i++){
  const n=[i]
  for(let j=1;j<=b.length;j++)n.push(Math.min(t[j]+1,n[j-1]+1,t[j-1]+Number(a[i-1]!==b[j-1])))
  t=n
 }
 return t.at(-1)
}
const norm=s=>s.normalize('NFKC').toLowerCase().replace(/[\p{P}\s]/gu,'')
const round=n=>Math.round(n*10)/10
const since=at=>round(performance.now()-at)
function percentile(values,p){
 const sorted=[...values].sort((a,b)=>a-b)
 return round(sorted[Math.max(0,Math.ceil(p*sorted.length)-1)])
}
const score=vals=>({count:vals.length,p50:percentile(vals,.50),p95:percentile(vals,.95),max:Math.max(...vals)})
try{
 assert(!driver.audio.child&&!driver.vision.child)
 const cold=performance.now()
 const [target]=await driver.request('windows')
 report.coldWindowMs=since(cold)
 assert.equal(target.app,'fixture.exe')
 for(let i=0;i<25;i++){
  const at=performance.now()
  const frame=await driver.request('capture',{id:target.id})
  assert.equal(frame.width,600)
  report.renderMs.push(since(at))
 }
 pressure('window')
 driver.releaseVision()
 const start=performance.now()
 const turns=[]
 const heard=await driver.utterance(step=>turns.push({step,ms:since(start)}),sample(join(pcm,'14.wav')))
 assert.match(heard.text,/第二行/)
 report.firstSynthetic=turns
 report.coldVoiceMs=since(start)
 let errors=0,total=0,exact=0
 for(const item of corpus){
  const data=sample(join(pcm,item.file))
  const at=performance.now()
  const out=await driver.utterance(()=>{},data)
  const ms=since(at)
  const ref=norm(item.reference)
  const e=distance(ref,norm(out.text))
  errors+=e;total+=ref.length;if(e===0)exact++
  report.audio.push({file:item.file,decodeMs:out.ms,ms,edits:e})
  report.voiceMs.push(ms)
 }
 const last=performance.now()
 pressure('voice')
 await driver.request('windows')
 pressure('both')
 driver.releaseVision()
 report.text={exact,total,errors,cer:Math.round(errors*10000/total)/100}
 report.preview=score(report.renderMs);report.speech=score(report.voiceMs)
 console.log(JSON.stringify({coldVoice:report.coldVoiceMs,coldWindow:report.coldWindowMs,speech:report.speech,preview:report.preview,exact,cer:report.text.cer}))
 await wait(()=>!driver.audio.child,53000)
 report.releaseMs=since(last)
 assert(report.releaseMs>=44800&&report.releaseMs<52500)
 const second=performance.now()
 const events=[]
 await driver.utterance(step=>events.push({step,ms:since(second)}),sample(join(pcm,'14.wav')))
 report.restartSynthetic=events
 report.cachedVoiceMs=since(second)
 driver.releaseVoice()
 const ready=performance.now()
 await driver.request('windows')
 report.cachedWindowMs=since(ready)
 driver.stop()
 console.log('PASS auto-release, cached start',report.releaseMs,report.cachedVoiceMs,report.cachedWindowMs)
 writeFileSync(join(dir,'timings.json'),JSON.stringify(report,null,2),{flag:'wx'})
}finally{driver.stop();await form.quit()}
