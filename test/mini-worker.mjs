// No desktop or mic access. A mandatory target PID excludes all non-fixture windows.
import {MiniDriver} from '../adapters/miniskydive/driver.mjs'
import {sample,fixture,wait,sleep} from './mini-fixture.mjs'
import assert from 'node:assert/strict'
import {join} from 'node:path'
const f=await fixture()
const d=new MiniDriver({fixture:f.pid,voiceIdle:950})
const ask=(op,p)=>d.request(op,p)
const summary={changes:[],voice:[]}
async function run(){
 const a=await ask('hello')
 assert.equal(a.version,'0.2.1')
 const {digits,picture}=await ask('challenge')
 assert.match(digits,/^\d{5}$/);assert(picture.startsWith('data:image/jpeg;base64,'))
 const list=await ask('windows')
 assert.equal(list.length,1);assert.equal(list[0].app,'fixture.exe')
 const id=list[0].id
 const cap=async(region)=>ask('capture',{id,region})
 await assert.rejects(cap([22,34,23,55]),{code:'REGION'})
 await assert.rejects(ask('capture',{id:'0'}),{code:'SELECT'})
 await assert.rejects(ask('run',{token:'0',approval:'0'}),{code:'STALE'})
 const ctx=async(token,mode='assist')=>{
  const messages=await ask('context',{token,mode,system:'检查桌面操作',question:'在第三行输入测试通过'})
  assert.equal(messages[0].role,'system')
  assert.equal(JSON.stringify(messages).split('data:image').length,2)
  return messages
 }
 async function action(raw,mode,frame){
  const {token}=frame||await cap()
  await ctx(token,mode)
  return {...await ask('plan',{raw,token}),token}
 }
 const use=p=>ask('run',{approval:p.approval,token:p.token})
 const read=await action('click 500 220','read')
 assert.equal(read.action.kind,'answer');await assert.rejects(use(read),{code:'STALE'})
 for(const raw of ['type abc','click -1 900','click 500 800\nclick 90 600','click 501 569\ntype abc\nkey enter','open_url https://example.invalid','{"verb":"key","text":"enter"}','scroll 200 400 0 700','click 1001 500']){
  await assert.rejects(action(raw),{code:'ACTION'},raw)
 }
 const first=await action('click 501 400\ntype 测试通过')
 const next=await action('{"verb":"fill","x":501,"y":569,"text":"测试通过"}')
 await assert.rejects(use(first),{code:'STALE'})
 assert((await use(next)).confirmedText)
 await assert.rejects(use(next),{code:'STALE'})
 const img=await ask('after',{token:next.token})
 assert((await ctx(img.token)).length>=4)
 const complete=await ask('plan',{token:img.token,raw:'done 已完成'})
 assert.equal(complete.action.kind,'answer')
 await wait(()=>f.updates.includes('changed 3 测试通过'))
 assert(!f.updates.some(x=>x.startsWith('changed 2')))
 summary.changes=f.updates.filter(v=>v.startsWith('changed'))
 await assert.rejects(use(await action('click 501 569\ntype 二次写入')),{code:'NONEMPTY'})
 await assert.rejects(use(await action('click 501 740\ntype abc')),{code:'PROTECTED'})
 await assert.rejects(use(await action('click 501 905\ntype abc')),{code:'INPUT_UNSUPPORTED'})
 assert.equal((await use(await action('{"verb":"click","x":501,"y":398}'))).effect,'sent')
 await wait(()=>f.updates.includes('clicked 2'))
 await sleep(150)
 assert.equal((await use(await action('scroll 501 398 0 -120'))).effect,'sent')
 await wait(()=>f.updates.some(v=>v.startsWith('scrolled 2 -120')))
 const crop=await cap([250,150,900,550])
 assert.equal(crop.width,390);assert.equal(crop.height,160)
 const old=await action('click 501 390\ntype abc')
 await f.command('row')
 await assert.rejects(use(old),{code:'STALE'})
 await f.command('rename')
 await assert.rejects(cap(),{code:'WINDOW_CHANGED'})
 d.releaseVision()
 if(!process.env.WB_PCM){console.log('Voice test requires synthetic samples in WB_PCM.');return}
 const start=performance.now()
 await d.audio.request('warm')
 summary.warm=Math.round(performance.now()-start)
 for(const file of ['14.wav','05.wav','20.wav']){
  const r=await d.audio.request('sample',{data:sample(join(process.env.WB_PCM,file))})
  assert(r.text.length>2)
  if(file==='14.wav')assert.match(r.text,/第二行.*测试通过/)
  summary.voice.push(r)
 }
 await assert.rejects(d.audio.request('sample',{data:Buffer.alloc(36000).toString('base64')}),{code:'NO_SPEECH'})
 await wait(()=>!d.audio.child,2500)
 assert(!d.vision.child)
}
try{await run();console.log('PASS MiniSkydive worker',JSON.stringify(summary))}finally{d.stop();await f.quit()}
