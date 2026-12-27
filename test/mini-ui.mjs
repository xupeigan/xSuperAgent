// Two actual web surfaces, unmodified pinned chat engine, synthetic model replies, isolated target.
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
const local=await gateway(async(b,keys)=>{
 if(keys.includes('super_agent')&&JSON.stringify(b).includes('DESK_DEMO')&&!b.messages.some(m=>m.role==='tool')){
  return {tool:'super_agent',args:{action:'desktop_preview',goal:'在第二行输入测试通过'}}
 }
 if(JSON.stringify(b).includes('BG_FIXTURE'))await sleep(370)
 return {text:'已收到桌面请求，原版对话继续工作。'}
})
let url,ctx,page,chat,panel,ready=false
const events=[]
const post=data=>page.evaluate(data=>window.chrome.webview.dispatchEvent(new MessageEvent('message',{data})),data)
const app=new Workspace(f.dir,{probe:true,notify:m=>{
 if(m.event==='desktop'){
  trace.push(m.stage)
  if(m.dock&&ready)post({op:'sync',rev:m.rev}).catch(()=>{})
 }
 if(m.event==='sky')url=m.url
},desktop:opts=>new DesktopHub({...opts,driver})})
console.log('Root',f.dir)
const stage=v=>page.waitForFunction(s=>document.querySelector('#sky').dataset.stage===s,v,{timeout:22000})
const button=name=>page.getByRole('button',{name,exact:true}).click()
const snap=async name=>{
 await sleep(120)
 assert(await page.evaluate(()=>['#sky','#bar','#detail','#actions'].every(k=>{
  const el=document.querySelector(k);return el.scrollWidth<=el.clientWidth+2
 })))
 await page.screenshot({path:join(f.dir,name+'.png'),clip:await page.locator('#sky').boundingBox()})
}
const type=async text=>{await page.fill('#ask',text);await page.press('#ask','Enter')}
const choose=async()=>{
 await stage('pick')
 await page.locator('.list button').first().click()
 await stage('preview')
 await page.waitForFunction(()=>document.querySelector('.figure img')?.naturalWidth>0)
}
const instruction='在第三行输入测试通过'
try{
 for(const m of labModels(local.url))app.models.save(m)
 const [a,b]=vision.setup(app.models)
 await app.start()
 assert(app.host.ready)
 ctx=await chromium.launchPersistentContext(join(f.dir,'profile'),{headless:true,executablePath:join(process.env.ProgramFiles,'Google','Chrome','Application','chrome.exe'),locale:'zh-CN',viewport:{width:447,height:846},serviceWorkers:'block',args:['--disable-background-networking','--no-first-run']})
 allowed.push(...[app.panelUrl,app.host.web].map(v=>new URL(v).origin))
 await ctx.route('**/*',r=>allowed.includes(new URL(r.request().url()).origin)?r.continue():r.abort())
 panel=await ctx.newPage()
 await panel.addInitScript(()=>{
  window.chrome.webview=Object.assign(new EventTarget(),{postMessage(){}})
 })
 await panel.goto(app.panelUrl)
 await panel.waitForSelector('#goal')
 await panel.evaluate(()=>window.chrome.webview.dispatchEvent(new MessageEvent('message',{data:{op:'syncIndex'}})))
 await panel.fill('#goal','首页保留的草稿')
 assert(!driver.vision.child&&!driver.audio.child)
 chat=await ctx.newPage()
 await chat.setViewportSize({width:1180,height:815})
 await chat.goto(app.host.web,{waitUntil:'domcontentloaded'})
 await chat.waitForSelector('[contenteditable=true],textarea',{timeout:60000})
 await sleep(1350)
 for(const label of ['继续','我知道了','继续使用','知道了','开始使用','确认','确定','好的','关闭']){
  const button=chat.getByRole('button',{name:label,exact:true}).last()
  if(await button.isVisible()){await button.click({timeout:1500}).catch(()=>{});break}
 }
 await sleep(600);await chat.keyboard.press('Escape')
 await chat.locator('[contenteditable=true]:visible,textarea:visible').last().click()
 await chat.keyboard.insertText('DESK_DEMO 请使用桌面助手填写第二行');await chat.keyboard.press('Enter')
 await wait(()=>url&&app.desktop.s.owner)
 assert(!driver.vision.child&&!driver.audio.child)
 assert.equal(await panel.inputValue('#goal'),'首页保留的草稿')
 assert.equal(await panel.locator('#deskGoal,.d-page').count(),0)
 page=await ctx.newPage();page.setDefaultTimeout(8000)
 await page.setViewportSize({width:412,height:675})
 await page.exposeFunction('dockHost',async m=>{
  events.push(m)
  if(m.op==='ready'){
   ready=true
   await post({op:'options',external:true,theme:'dark',space:675})
   await post({op:'sync',rev:app.desktop.rev})
  }
 })
 await page.addInitScript(()=>{
  window.chrome.webview=Object.assign(new EventTarget(),{postMessage:m=>window.dockHost(m)})
 })
 page.on('pageerror',e=>err.push(e.message))
 await page.goto(url)
 await stage('draft')
 assert.match(await page.inputValue('#ask'),/第二行/)
 await snap('chat-delegated')
 await button('继续');await choose()
 await button('询问模型')
 await page.selectOption('#detail select',a)
 await snap('preview')
 vision.queue.push({output:'click 501 399\ntype 测试通过'})
 assert.equal(vision.requests.length,0)
 await button('发图获取操作建议');await stage('approval')
 await type(instruction)
 assert(!f.updates.some(x=>x.startsWith('changed')))
 await choose()
 await button('询问模型');await page.selectOption('#detail select',a)
 vision.queue.push({output:'click 501 569\ntype 测试通过'})
 await button('发图获取操作建议');await stage('approval')
 assert.equal(await page.innerText('.field'),'测试通过')
 assert.equal(app.desktop.s.action.y,569)
 await snap('approval')
 await page.setViewportSize({width:352,height:648});await snap('narrow')
 const area=await page.locator('.field').boundingBox()
 assert(area&&area.y>35&&area.y+area.height<589)
 await page.setViewportSize({width:412,height:675})
 await button('确认填写');await stage('after');await snap('after')
 assert.equal(vision.requests.length,2)
 assert.equal(f.updates.filter(x=>x.startsWith('changed')).join(','),'changed 3 测试通过')
 vision.queue.push({output:'done 第三行已写入。'})
 await button('发图核对');await stage('done');await snap('done')
 await button('带回草稿');await wait(()=>events.some(m=>m.op==='draft'))
 assert.equal(events.find(m=>m.op==='draft').text,'第三行已写入。')
 await button('转交…');await button('多 AI 讨论')
 await wait(()=>events.some(m=>m.op==='fromDock'))
 const transfer=events.find(m=>m.op==='fromDock')
 assert.equal(transfer.text,'第三行已写入。');assert.equal(transfer.action,'discuss')
 await panel.evaluate(p=>window.chrome.webview.dispatchEvent(new MessageEvent('message',{data:{op:'surface',value:p}})),transfer)
 await panel.waitForFunction(()=>UI.draft?.mode==='discuss')
 assert.match(await panel.inputValue('#goal'),/第三行已写入。/)
 await panel.evaluate(()=>window.chrome.webview.dispatchEvent(new MessageEvent('message',{data:{op:'unseat'}})))
 assert.equal(await panel.inputValue('#goal'),'首页保留的草稿')
 await button('返回');await button('完成');await stage('empty')
 await f.command('clear')
 await type(instruction);await choose()
 const box=await page.locator('.figure img').boundingBox()
 await page.mouse.move(box.x+box.width*.25,box.y+box.height*.25);await page.mouse.down()
 await page.mouse.move(box.x+box.width*.90,box.y+box.height*.75,{steps:8});await page.mouse.up()
 await wait(()=>app.desktop.s.stage==='preview'&&app.desktop.s.dimensions?.[0]<410)
 await page.waitForFunction(()=>document.querySelector('.figure img').naturalWidth<410&&document.querySelector('.figure img').naturalWidth>0)
 const at=await page.locator('.figure img').boundingBox()
 await page.mouse.click(at.x+at.width*.44,at.y+at.height*.64)
 await page.fill('#value','只在本机');await snap('manual')
 await button('预览填写');await stage('approval')
 assert.equal(await page.innerText('.field'),'只在本机')
 await button('确认填写');await stage('after')
 assert(f.updates.includes('changed 3 只在本机'))
 assert.equal(vision.requests.length,3)
 await button('结束');await stage('done')
 await button('清空');await stage('empty')
 await type('读出这里的文本');await choose()
 await page.selectOption('#detail select',b)
 vision.queue.push({output:'只读说明',protocol:'anthropic',delay:750})
 await button('发图提问')
 await wait(()=>vision.requests.length===4)
 await app.desktop.native('stop')
 await stage('interrupted')
 await sleep(1050)
 assert.equal(app.desktop.s.stage,'interrupted')
 assert(!app.desktop.frame)
 if(driver.canPractice){
  await button('清空');await stage('empty')
  const practice=goal=>app.desktop.handle({cmd:'practice',rev:app.desktop.rev,goal})
  await practice('在第二行输入测试通过');await stage('preview')
  assert(app.desktop.s.practice&&app.desktop.s.point?.y<600&&app.desktop.s.point?.y>410)
  const goal='在第二行输入测试通过。\n补充或纠正　改到第三行。'
  await app.desktop.handle({cmd:'revise',goal,rev:app.desktop.rev})
  await practice(goal);await stage('preview')
  assert(app.desktop.s.point?.y>610)
  assert.equal(await page.inputValue('#value'),'测试通过')
  await button('预览填写');await stage('approval');await snap('lab-approval')
  await button('确认填写');await stage('after');await snap('lab-after')
  assert.equal(vision.requests.length,4)
  await button('结束');await stage('done')
 }
 assert.deepEqual(err,[])
 assert(!JSON.stringify(app.store.diagnostic()).includes('测试通过'))
 assert(!readFileSync(app.desktop.book.file,'utf8').includes('测试通过'))
 assert(await chat.getByText('原版对话继续工作',{exact:false}).last().isVisible())
 console.log('PASS dual-surface desktop',JSON.stringify({ui:trace.length,vision:vision.requests.length,chat:local.calls.length,windows:f.updates}))
}catch(e){
 console.log('stage',trace.slice(-12),app.desktop.s.code,err)
 if(page){console.log((await page.innerText('body')).slice(0,490));await page.screenshot({path:join(f.dir,'fail.png')})}
 throw e
}finally{if(ctx)await ctx.close();await app.close();vision.stop();local.stop();await f.quit()}
