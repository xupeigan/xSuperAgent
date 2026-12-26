import {Workspace} from '../core/server.mjs'
import {fixture,labModels} from './gateway.mjs'
import {pathToFileURL} from 'node:url'
import {mkdtempSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {setTimeout as wait} from 'node:timers/promises'
import assert from 'node:assert/strict'
const lab=process.env.WB_DEV_HOME,data=mkdtempSync(join(lab,'大历史 '))
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_MJS))
const app=new Workspace(data,{probe:true})
const t=Date.now
const out={case:data.split(/[\\/]/).at(-1),n:Number(process.argv[2]||24)}
let ctx,seq=0,unlock,pending=0,front=0,locked=true
const gate=new Promise(r=>unlock=r)
const f=await fixture(async(b,keys)=>{
 const request=JSON.stringify(b.messages.filter(m=>m.role==='user'))
 if(request.includes('REHEARSAL')){
  if(locked){pending++;await gate}
  return {text:'后台处理完成，证据来自受控样本。'}
 }
 if(locked)front++
 if(request.includes('记录长会话')){
  const id=++seq,pad=Array.from({length:10},(_,k)=>'### 章节 '+k+'\n\n'+('这是内置测试材料，核对金额、时间、条款和变更回执，避免把猜测算作已验证。'.repeat(14))+'\n\n').join('')
  return {text:pad+'\n\n回复标记-'+id+'-END'}
 }
 return {text:'独立会话工作正常，已核对索引 '+(request.match(/独立样本对话 (\d+)/)?.[1]||0)+'。'}
})
const browser=join(process.env.ProgramFiles,'Google','Chrome','Application','chrome.exe')
const title='记录长会话'
const until=async(fn,why,seconds=50)=>{const start=t();while(t()-start<=seconds*1000){if(await fn())return;await wait(100)}throw Error(why)}
try{
 const id=app.models.save({...labModels(f.url)[0],context:320000,maxTokens:12288})
 let began=t()
 await app.start()
 out.hostMs=t()-began
 assert.ok(app.host.ready)
 ctx=await chromium.launchPersistentContext(join(data,'chrome'),{executablePath:browser,headless:true,locale:'zh-CN',viewport:{width:1370,height:830},serviceWorkers:'block',args:['--disable-background-networking','--no-first-run']})
 const allowed=new Set([new URL(app.panelUrl).origin,new URL(app.host.web).origin])
 await ctx.route('**/*',r=>allowed.has(new URL(r.request().url()).origin)?r.continue():r.abort())
 const ui=await ctx.newPage()
 ui.setDefaultTimeout(40000)
 let http=0,bytes=0,remote=0
 const started=new Map(),stats=[]
 ui.on('request',r=>{started.set(r,t());http++;if(!allowed.has(new URL(r.url()).origin))remote++})
 ui.on('requestfinished',async r=>{stats.push([t()-(started.get(r)||t()),r.resourceType()]);try{bytes+=(await r.sizes()).responseBodySize}catch{}})
 const faults=[]
 // Synthetic fixture only. Keep the slot diagnostic and turn number, never model content.
 ui.on('pageerror',e=>{
  const safe=e.name==='SlotAssemblyError'?e.message.replace(/https?:\S+/g,'[address]').slice(0,240):''
  faults.push({turn:seq,name:e.name,detail:safe})
  console.log('native error',JSON.stringify(faults.at(-1)))
 })
 out.uiErrors=faults
 began=t()
 await ui.goto(app.host.web,{waitUntil:'domcontentloaded',timeout:75000})
 await ui.waitForSelector('[contenteditable=true]:visible',{timeout:75000})
 const accept=ui.getByRole('button',{name:'继续',exact:true}).last()
 await accept.waitFor({state:'visible',timeout:3500}).catch(()=>{})
 if(await accept.isVisible())await accept.click()
 out.web={composerMs:t()-began,http,bytes,remote,largestMs:stats.sort((a,b)=>b[0]-a[0]).slice(0,7)}
 console.log('timing',JSON.stringify(out))
 const batch=app.runner.create({mode:'work',confirmed:true,model:id,goal:'示例材料',rows:Array.from({length:24},(_,i)=>({title:'委派 '+(i+1),body:'REHEARSAL '+i}))})
 await until(()=>pending>=2,'background did not start')
 const send=async text=>{
  const inp=ui.locator('[contenteditable=true]:visible').last()
  await inp.click();await ui.keyboard.insertText(text);await ui.keyboard.press('Enter')
 }
 const visible=async text=>ui.getByText(text,{exact:false}).last().waitFor({timeout:45000,state:'visible'})
 const startFresh=async()=>{
  const link=ui.getByText('新会话',{exact:true}).first()
  await link.click()
  await visible('探索未至之境');await ui.waitForTimeout(340)
 }
 const timings=[]
 for(let i=1;i<=3;i++){
  if(i>1)await startFresh()
  const start=t()
  await send('独立样本对话 '+i+'，核对索引')
  await visible('独立会话工作正常，已核对索引 '+i+'。')
  await until(()=>app.host.front===0,'foreground did not finish')
  timings.push(t()-start)
 }
 out.concurrency={pending,front,chatMs:timings}
 assert.equal(pending,2)
 assert.ok(front>=3)
 locked=false;unlock()
 console.log('foreground',JSON.stringify(out.concurrency))
 await startFresh()
 const samples=[]
 for(let n=1;n<=out.n;n++){
  const before=t()
  await send(title+' 第 '+n+' 次')
  await visible('回复标记-'+n+'-END')
  await until(()=>app.host.front===0,'history unfinished');await ui.waitForTimeout(170)
  samples.push(t()-before)
  if(n%15===0)console.log('turn',n,t()-before)
 }
 out.turns={n:seq,min:Math.min(...samples),max:Math.max(...samples),chars:await ui.locator('body').evaluate(e=>e.innerText.length)}
 await until(()=>app.store.counts(batch).done===24,'24 background')
 out.switch=[]
 const reopen=async()=>{
  const link=ui.locator('button').filter({hasText:title}).first()
  const target=await link.isVisible()?link:ui.getByText(title,{exact:false}).first()
  const start=t()
  await target.click({timeout:6000})
  await visible('回复标记-'+out.n+'-END')
  out.switch.push(t()-start)
 }
 await startFresh()
 await reopen()
 await startFresh()
 await reopen()
 const webStats=await ui.evaluate(()=>({heap:performance.memory?.usedJSHeapSize,dom:document.querySelectorAll('*').length}))
 out.native=webStats
 out.background=app.store.counts(batch)
 assert.equal(faults.length,0,'Uncaught errors in synthetic conversation')
 console.log('PASS',JSON.stringify(out))
} catch(e){
 out.error=e.message.slice(0,170)
 const page=ctx?.pages().at(-1)
 if(page){console.log((await page.locator('body').innerText()).slice(0,350));await page.screenshot({path:join(lab,'perf-issue.png')}).catch(()=>{})}
 throw e
}finally{
 locked=false;unlock()
 writeFileSync(join(data,'performance.json'),JSON.stringify(out,null,2))
 if(ctx)await ctx.close()
 await app.close();f.stop()
}
