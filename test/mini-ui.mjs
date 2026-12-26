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
const app=new Workspace(f.dir,{probe:true,notify:m=>{if(m.event==='desktop')trace.push(m.stage)},desktop:opts=>new DesktopHub({...opts,driver})})
let ctx,page,chat
console.log('Root',f.dir)
const click=name=>page.locator('[data-go="'+name+'"]').first().click()
const ok=()=>page.locator('#modalOK').click()
const stage=v=>page.waitForFunction(t=>UI.view==='desktop'&&desk.s?.stage===t&&document.querySelector('.d-page'),v)
const fit=async()=>{
 const gaps=await page.evaluate(()=>['#bar','#body','#foot','.d-page','.d-plate','#deskFrame','.d-foot'].map(sel=>[sel,document.querySelector(sel)]).filter(([,el])=>el&&el.scrollWidth>el.clientWidth+3).map(([sel,el])=>[sel,el.scrollWidth,el.clientWidth]))
 assert.deepEqual(gaps,[])
}
const snap=async name=>{await sleep(140);await fit();await page.screenshot({path:join(f.dir,name+'.png')})}
const fill=async(t)=>page.fill('#deskGoal',t)
const choose=async()=>{
 await click('deskWindows');await stage('pick');await snap('choose')
 await page.locator('.d-window').first().click()
 await stage('preview');await page.waitForFunction(()=>document.querySelector('#deskImage')?.naturalWidth>0)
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
 page=await ctx.newPage();page.setDefaultTimeout(16000)
 await page.addInitScript(()=>{
  const events=[]
  window.desktopEvents=events
  Object.defineProperty(window.chrome,'webview',{value:{addEventListener(){},postMessage(m){events.push(m)}}})
 })
 page.on('pageerror',e=>err.push(e.message))
 await page.goto(app.panelUrl);await page.waitForSelector('#goal')
 await page.fill('#goal','首页保留的草稿')
 await click('desktop');await stage('empty');await snap('desk')
 assert(!driver.vision.child&&!driver.audio.child)
 await page.check('#deskDock');await wait(()=>app.desktop.dock)
 if(speech){
  await click('deskVoice');await stage('draft')
  assert.match(await page.inputValue('#deskGoal'),/第二行/)
  await snap('spoken')
  await click('deskClear');await stage('empty')
 }
 await click('home');await page.waitForSelector('#goal')
 assert.equal(await page.inputValue('#goal'),'首页保留的草稿')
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
 await stage('draft')
 await wait(()=>app.desktop.s.owner)
 await page.bringToFront()
 assert(!driver.vision.child&&!driver.audio.child)
 await choose()
 await click('deskMode:assist')
 await page.selectOption('#deskModel',a)
 await snap('preview')
 vision.queue.push({output:'click 501 399\ntype 测试通过'})
 await click('deskSend');await page.waitForSelector('#modalOK')
 assert.equal(vision.requests.length,0);await snap('address')
 await ok();await stage('approval')
 await click('deskRevise');await stage('draft')
 await fill(instruction)
 assert(!f.updates.some(x=>x.startsWith('changed')))
 await choose()
 await click('deskMode:assist');await page.selectOption('#deskModel',a)
 vision.queue.push({output:'click 501 569\ntype 测试通过'})
 await click('deskSend');await ok();await stage('approval')
 assert.equal(await page.innerText('.d-fill'),'测试通过')
 assert.match(await page.innerText('.d-action'),/填写空白输入框/)
 await snap('approval')
 assert.equal(app.desktop.s.action.y,569)
 await page.setViewportSize({width:352,height:648});await snap('narrow')
 const area=await page.locator('.d-fill').boundingBox()
 assert(area&&area.y>35&&area.y+area.height<589)
 await page.setViewportSize({width:447,height:846})
 await click('deskConfirm');await stage('after');await snap('after')
 assert.equal(vision.requests.length,2)
 assert.equal(f.updates.filter(x=>x.startsWith('changed')).join(','),'changed 3 测试通过')
 vision.queue.push({output:'done 第三行已写入。'})
 await click('deskSend');await ok();await stage('done');await snap('done')
 await click('deskTo:chat');await ok()
 await page.waitForFunction(()=>window.desktopEvents.some(m=>m.op==='handoff'))
 const post=await page.evaluate(()=>window.desktopEvents.find(m=>m.op==='handoff'))
 assert.equal(post.text,'第三行已写入。')
 await click('deskTo:discuss');await ok();await page.waitForFunction(()=>document.querySelector('#modal')?.innerText.includes('替换首页草稿'))
 await click('dialogCancel')
 await click('home');await page.waitForSelector('#goal');assert.equal(await page.inputValue('#goal'),'首页保留的草稿')
 await click('desktop');await stage('done');await click('deskTo:discuss');await ok();await page.waitForFunction(()=>document.querySelector('#modal')?.innerText.includes('替换首页草稿'))
 await ok();await page.waitForSelector('#goal')
 assert.equal(await page.evaluate(()=>UI.draft.room?.seats?.length),3)
 assert.equal(await page.inputValue('#goal'),'第三行已写入。')
 await click('desktop');await stage('done')
 await click('deskClear');await stage('empty')
 await f.command('clear')
 await fill(instruction);await choose()
 const box=await page.locator('#deskImage').boundingBox()
 await page.mouse.move(box.x+box.width*.25,box.y+box.height*.25);await page.mouse.down()
 await page.mouse.move(box.x+box.width*.90,box.y+box.height*.75,{steps:8});await page.mouse.up()
 await click('deskCrop')
 await page.waitForFunction(()=>desk.s.stage==='preview'&&desk.s.dimensions[0]<410)
 await click('deskMode:manual')
 const at=await page.locator('#deskImage').boundingBox()
 await page.mouse.click(at.x+at.width*.44,at.y+at.height*.64)
 await page.fill('#deskFill','只在本机')
 await snap('manual')
 await click('deskPoint');await stage('approval')
 assert.equal(await page.innerText('.d-fill'),'只在本机')
 await page.uncheck('#deskAfter')
 await click('deskConfirm');await stage('done')
 assert(f.updates.includes('changed 3 只在本机'))
 assert.equal(vision.requests.length,3)
 await click('deskClear');await stage('empty')
 await fill('读出这里的文本');await choose()
 await click('deskMode:read')
 await page.selectOption('#deskModel',b)
 vision.queue.push({output:'只读说明',protocol:'anthropic',delay:720})
 await click('deskSend');await ok();await stage('asking')
 await app.desktop.native('stop')
 await stage('interrupted')
 await sleep(950)
 assert.equal(app.desktop.s.stage,'interrupted')
 assert(!app.desktop.frame)
 if(driver.canPractice){
  await click('deskClear');await stage('empty')
  await fill('在第二行输入测试通过')
  await wait(()=>app.desktop.s.goal==='在第二行输入测试通过')
  await click('deskPractice')
  await stage('preview')
  assert(await page.evaluate(()=>desk.s.practice&&desk.point?.y<600&&desk.point?.y>410))
  await click('deskRevise')
  await stage('draft')
  await fill('在第二行输入测试通过。\n补充或纠正　改到第三行。')
  await click('deskPractice');await stage('preview')
  assert(await page.evaluate(()=>desk.s.practice&&desk.point?.y>610))
  assert.equal(await page.inputValue('#deskFill'),'测试通过')
  await click('deskPoint');await stage('approval');await snap('lab-approval')
  await click('deskConfirm');await stage('after')
  await snap('lab-after')
  assert.equal(vision.requests.length,4)
  await click('deskFinish');await stage('done')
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
