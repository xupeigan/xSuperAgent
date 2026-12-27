// Exercise the real floating client over its limited API, using only a synthetic window.
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {Workspace} from '../core/server.mjs'
import {MiniDriver} from '../adapters/miniskydive/driver.mjs'
import {DesktopHub} from '../core/desktop.mjs'
import {visionFixture} from './vision-fixture.mjs'
import {fixture,wait,sample,sleep} from './mini-fixture.mjs'
import {fixture as gateway,labModels} from './gateway.mjs'
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_MJS))
const f=await fixture(),vision=await visionFixture(),trace=[],err=[],allowed=[],driver=new MiniDriver({fixture:f.pid})
const speech=process.env.WB_PCM
driver.voice=async event=>{
 if(!speech)throw Error('No synthetic sample')
 return driver.utterance(event,sample(join(speech,'14.wav')))
}
const local=await gateway(async()=>({text:'测试答复'}))
let ctx,page,url,ready=false
const events=[],guides=[],drafts=[]
const post=data=>page.evaluate(data=>window.chrome.webview.dispatchEvent(new MessageEvent('message',{data})),data)
const app=new Workspace(f.dir,{probe:true,desktop:options=>new DesktopHub({...options,driver}),notify:p=>{
 if(p.event==='sky')url=p.url
 if(p.event==='desktop'){
  trace.push(p.stage)
  if(p.dock&&ready)post({op:'sync',rev:p.rev}).catch(()=>{})
 }
 if(p.event==='deskSpot')events.push(p)
}})
const stage=s=>page.waitForFunction(s=>document.querySelector('#sky').dataset.stage===s,s,{timeout:20000})
const label=async v=>page.getByRole('button',{name:v,exact:true}).click()
const input=async v=>{await page.fill('#ask',v);await page.press('#ask','Enter')}
async function snap(name){
 await sleep(130)
 assert(await page.evaluate(()=>['#sky','#bar','#card','#actions'].every(sel=>{
  const n=document.querySelector(sel);return !n.clientWidth||n.scrollWidth-n.clientWidth<=2
 })))
 await page.screenshot({path:join(f.dir,name+'.png'),clip:await page.locator('#sky').boundingBox()})
}
const choose=async()=>{
 await stage('pick')
 await page.locator('.list button').first().click()
 await stage('preview')
 await page.waitForFunction(()=>document.querySelector('.figure img')?.naturalWidth>0)
}
async function auth(path,k,cmd,rev=0){
 const r=await fetch(app.origin+path,{method:'POST',headers:{'content-type':'application/json','x-sky':k},body:JSON.stringify({cmd,rev,op:'boot'})})
 return [r.status,await r.json()]
}
console.log('Dock fixture',f.dir)
try{
 const [model]=vision.setup(app.models)
 for(const m of labModels(local.url))app.models.save(m)
 await app.start()
 await app.desktop.native('wake')
 assert(url)
 const key=new URL(url).hash.slice(1)
 assert.notEqual(app.key,key)
 assert.equal((await auth('/api',key,'state'))[0],403)
 assert.equal((await auth('/sky',key,'practice'))[0],403)
 const state=(await auth('/sky',key,'state'))[1].value
 assert(!state.progress&&!state.ledger&&!state.owner&&!state.data&&!state.models)
 assert(!JSON.stringify(state).includes(app.key))
 ctx=await chromium.launchPersistentContext(join(f.dir,'profile'),{headless:true,executablePath:join(process.env.ProgramFiles,'Google','Chrome','Application','chrome.exe'),locale:'zh-CN',viewport:{width:350,height:640},serviceWorkers:'block',args:['--disable-background-networking','--no-first-run']})
 await ctx.route('**/*',r=>new URL(r.request().url()).origin===app.origin?r.continue():r.abort())
 page=await ctx.newPage()
 page.setDefaultTimeout(5700)
 page.on('pageerror',e=>err.push(e.message))
 await page.exposeFunction('dockHost',async m=>{
  events.push(m)
  if(m.op==='ready'){
   ready=true
   await post({op:'options',speak:true,stop:true,space:700,external:false})
   await post({op:'sync',rev:app.desktop.rev})
  }
  if(m.op==='guide'){
   guides.push(m)
   await post({op:'guideResult',token:m.token,found:true,n:m.n,message:'已定位 #'+m.n,text:m.n?'#'+m.n+' 请核对证据。':''})
  }
  if(m.op==='draft'){
   drafts.push(m)
   await post({op:'draftResult',token:m.token,ok:true})
  }
  if(m.op==='close')await app.desktop.native('dismiss')
 })
 await page.addInitScript(()=>{
  window.chrome||={}
  window.chrome.webview=Object.assign(new EventTarget(),{postMessage:m=>window.dockHost(m)})
 })
 await page.goto(url)
 await stage('empty')
 assert.equal(await page.evaluate(()=>location.hash),'')
 assert(await page.locator('#card').isHidden())
 assert.equal(await page.locator('select,textarea,#deskGoal').count(),0)
 await snap('bar')
 await page.locator('#orb').click()
 await page.locator('#orb').press('ArrowLeft')
 const orb=await page.locator('#orb').boundingBox()
 await page.mouse.move(orb.x+16,orb.y+15);await page.mouse.down()
 await page.mouse.move(orb.x+90,orb.y+64,{steps:8});await page.mouse.up()
 await wait(()=>events.some(m=>m.op==='drag')&&events.some(m=>m.op==='place'&&m.key==='next')&&events.some(m=>m.op==='place'&&m.key==='ArrowLeft'))
 await page.setViewportSize({width:412,height:640})
 await input('子会话怎么展开？');await wait(()=>guides.some(m=>m.action==='expand'))
 await input('帮我找到第九项');await wait(()=>guides.some(m=>m.n===9))
 await input('改看第5项');await wait(()=>guides.some(m=>m.n===5))
 await page.getByText('已定位 #5',{exact:true}).waitFor()
 await snap('guide')
 await input('把证据要求带回草稿');await wait(()=>drafts.length===1)
 assert.match(drafts[0].text,/#5/)
 await stage('empty')
 assert.equal(vision.requests.length,0)
 await input('帮我指出第三行在哪里');await choose()
 assert.equal(vision.requests.length,0)
 await page.locator('#detail select').selectOption(model)
 await snap('grant-guide')
 vision.queue.push({output:JSON.stringify({x:501,y:569,text:'第三行在这里'})})
 await label('发图指示位置');await stage('done')
 await wait(()=>events.some(v=>v.event==='deskSpot'))
 assert(!f.updates.some(x=>x.startsWith('changed')))
 assert.equal(vision.requests.length,1)
 assert.equal(vision.requests[0].images,1)
 await label('带回草稿');await wait(()=>drafts.length===2)
 assert.equal(drafts[1].text,'第三行在这里')
 await stage('empty')
 await input('只解释所选页面，不要操作。');await choose()
 await page.locator('#detail select').selectOption(model)
 vision.queue.push({output:'只读说明',delay:900})
 await label('发图提问')
 await wait(()=>vision.requests.length===2)
 await page.locator('#stop').click();await stage('interrupted');await sleep(950)
 assert(!await page.locator('.figure img').count())
 assert(!app.desktop.live&&!app.desktop.frame)
 await input('在第三行输入测试通过');await choose()
 await label('定位第 3 行')
 await label('预览填写');await stage('approval')
 await snap('confirm')
 await page.fill('#ask','改成在第二行输入测试通过');await page.press('#ask','Enter')
 await choose()
 await label('定位第 2 行')
 await label('预览填写');await stage('approval')
 assert(!f.updates.some(x=>x.startsWith('changed')))
 await label('确认填写');await stage('after')
 assert.equal(f.updates.filter(x=>x.startsWith('changed')).join(','),'changed 2 测试通过')
 assert.equal(vision.requests.length,2)
 await page.locator('#stop').click();await stage('interrupted')
 await label('清空');await stage('empty')
 if(speech){
  await page.locator('#mic').click();await stage('pick')
  assert(trace.includes('listening')&&trace.includes('speech')&&trace.includes('decoding'))
  assert.match(app.desktop.s.goal,/第二行.*测试通过/)
  await page.keyboard.press('Escape');await stage('interrupted')
 }
 await page.locator('#close').click()
 await wait(()=>!app.desktop.dock)
 assert.equal((await auth('/sky',key,'state'))[0],403)
 await app.desktop.native('wake')
 assert.notEqual(new URL(url).hash.slice(1),key)
 assert.equal((await auth('/sky',key,'stop'))[0],403)
 assert.deepEqual(err,[])
 assert(!readFileSync(app.desktop.book.file,'utf8').includes('测试通过'))
 console.log('PASS limited floating client, gesture, local guide, correction, draft, two image grants, cancel, local fill and close',trace.length)
}catch(e){
 console.log('Last stage',trace.slice(-13),app.desktop.s.code,err)
 if(page){
  console.log((await page.innerText('body')).slice(0,500))
  await page.screenshot({path:join(f.dir,'problem.png')})
 }
 throw e
}finally{if(ctx)await ctx.close();await app.close();vision.stop();local.stop();await f.quit()}
