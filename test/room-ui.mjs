import {Workspace} from '../core/server.mjs'
import {fixture,labModels} from './gateway.mjs'
import {pathToFileURL} from 'node:url'
import {mkdtempSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import {setTimeout as wait} from 'node:timers/promises'
import assert from 'node:assert/strict'
const lab=mkdtempSync(join(process.env.WB_DEV_HOME,'讨论和诊断界面 ')),app=new Workspace(lab,{probe:true})
const errors=[],requests=[]
const f=await fixture(async(b,keys)=>{
 const p=JSON.stringify(b)
 requests.push({model:b.model,input:p,tools:keys})
 if(b.model==='glm-local')return {error:429,reason:{code:'insufficient_quota',message:'测试额度已用尽'}}
 if(p.includes('会议记录人'))return {text:'**建议复核订单号与提交时间。**\n\n目前证据不足以排除不同用户。'}
 if(p.includes('验证者'))return {text:'核对两个请求的业务号，并检查是否共用一次提交记录。'}
 return {text:'合成复核意见。请先核对订单号，保留有争议的证据。'}
})
let browser,page
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_MJS))
const snap=name=>page.screenshot({path:join(lab,name+'.png')})
const click=name=>page.locator('[data-go="'+name+'"]').first().click()
const ok=()=>page.locator('#modalOK').click()
const view=s=>page.waitForFunction(s=>UI.view===s,s)
const fit=async()=>{
 const overflow=await page.evaluate(()=>['#body','#bar','#foot','body'].flatMap(q=>{
  const n=document.querySelector(q)
  return n.scrollWidth>n.clientWidth+2?[[q,n.scrollWidth,n.clientWidth]]:[]
 }))
 assert.deepEqual(overflow,[])
}
console.log('Root',lab)
try{
 const [a,b]=labModels(f.url)
 const owner=app.models.save(a),peer=app.models.save(b),backup=app.models.save({...a,model:'glm-reserve',label:'内网备用'})
 app.models.link(owner,backup,true)
 await app.start()
 assert.ok(app.host.ready)
 browser=await chromium.launchPersistentContext(join(lab,'chrome'),{headless:true,executablePath:join(process.env.ProgramFiles,'Google','Chrome','Application','chrome.exe'),locale:'zh-CN',viewport:{width:460,height:870},serviceWorkers:'block',args:['--disable-background-networking','--no-first-run']})
 const allowed=[app.panelUrl,app.host.web].map(v=>new URL(v).origin)
 await browser.route('**/*',r=>allowed.includes(new URL(r.request().url()).origin)?r.continue():r.abort())
 page=await browser.newPage();page.setDefaultTimeout(12000)
 await page.addInitScript(()=>{Object.defineProperty(window.chrome,'webview',{value:{addEventListener(){},postMessage(){}}})})
 page.on('pageerror',e=>errors.push(e.message))
 await page.goto(app.panelUrl)
 await click('mode:discuss')
 await page.fill('#goal','重复提交出现两条订单，帮我讨论可能的原因和验证方法。')
 await click('prepare')
 await view('preview')
 assert.match(await page.innerText('#roomBudget'),/调用 3 次/)
 await click('roomMode:room')
 assert.match(await page.innerText('#routeNotice'),/内网 GLM → 内网备用/)
 assert.equal(await page.locator('.room-seat').count(),3)
 await click('roomAdd');await click('roomAdd');await click('roomAdd')
 assert.equal(await page.locator('.room-seat').count(),6)
 for(const i of [5,4,3])await click('roomRemove:'+i)
 await page.fill('#roomRole1','证据核查')
 await page.locator('.role-focus summary').nth(1).click()
 await page.fill('#roomFocus1','核对时间与业务编号，严格区分事实与猜测。')
 await page.selectOption('#roomModel2',owner)
 await page.selectOption('#rounds','2')
 assert.match(await page.innerText('#roomBudget'),/调用 7 次/)
 assert.match(await page.innerText('#reviewInfo'),/同一模型/)
 await page.locator('#autoBrief').check()
 assert.match(await page.innerText('#roomBudget'),/调用 8 次/)
 await page.locator('#autoBrief').uncheck()
 await click('savePlan');await ok()
 await page.waitForSelector('[data-go=draftList]')
 assert.equal(await page.inputValue('#goal'),'')
 await click('draftList');await ok()
 await view('preview')
 assert.equal(await page.inputValue('#roomFocus1'),'核对时间与业务编号，严格区分事实与猜测。')
 assert.equal(await page.inputValue('#owner'),owner)
 assert.equal(await page.inputValue('#reviewer'),peer)
 await page.locator('#discussion').evaluate(e=>e.scrollIntoView({block:'start'}))
 await fit();await snap('room')
 await page.setViewportSize({width:370,height:735});await fit()
 await page.setViewportSize({width:460,height:870})
 await click('submitBatch')
 await page.waitForFunction(()=>UI.current?.counts.done===1)
 const id=await page.evaluate(()=>UI.current.id)
 assert.equal(requests.length,8)
 assert.equal(requests.filter(r=>r.model==='glm-local').length,1)
 assert.ok(requests.every(r=>r.tools.length===0))
 assert.ok(requests[2].input.includes('合成复核意见'))
 await click('task:'+id+'-1');await view('task')
 const waitDone=rev=>page.waitForFunction(x=>UI.task.state==='done'&&UI.task.revision===x,rev)
 await waitDone(1);await fit()
 await page.selectOption('#roomTarget','1')
 await page.fill('#reply','请只看时间范围。')
 await click('reply');await waitDone(2)
 assert.equal(requests.length,9);assert.equal(requests.at(-1).model,'deepseek-local')
 assert.match(requests.at(-1).input,/请只看时间范围/)
 await page.selectOption('#roomTarget','all')
 await page.fill('#reply','补充核对业务号。')
 await click('reply');await waitDone(3)
 assert.equal(requests.length,13)
 const md=app.store.render(id,'md')
 for(const term of ['内网备用','同一模型','追问 · 证据核查','追问汇总','额度切换', '第 2 轮 · 证据核查'])assert.ok(md.includes(term),term)
 await page.locator('#body').evaluate(e=>e.scrollTop=e.scrollHeight)
 await fit();await page.waitForSelector('#toast',{state:'hidden',timeout:7000});await snap('discussion')
 await click('settings');await view('settings')
 for(const id of ['trimView','trimIdle','monitor']){
  await page.locator('#'+id).uncheck()
  await page.waitForFunction(id=>!document.getElementById(id).disabled&&!(id==='monitor'?UI.boot.monitor:UI.boot.historyPolicy[id==='trimView'?'windowed':'trim']),id)
  await page.locator('#'+id).check()
  await page.waitForFunction(id=>!document.getElementById(id).disabled&&(id==='monitor'?UI.boot.monitor:UI.boot.historyPolicy[id==='trimView'?'windowed':'trim']),id)
 }
 for(const width of [330,370,460,520,440,430]){
  app.nativeSample(JSON.stringify({total:16384,available:3500,processes:12,measured:12,complete:true,ws:width+390,web:width,engine:335,window:29,service:24,other:2,commit:width+620,secret:'KEEP_OUT'}))
  await wait(85)
 }
 await click('diagnosis');await view('diagnosis');await click('markNow')
 await page.selectOption('#choices','SLOW');await ok()
 await click('issueClip:0');await page.waitForFunction(()=>UI.diag?.clip)
 await fit();await page.waitForSelector('#toast',{state:'hidden',timeout:8500});await snap('diagnostics')
 await click('compareMemory');assert.match(await page.innerText('#compareResults'),/\+100 MiB/);await ok()
 await click('diagPreview')
 const preview=await page.inputValue('#diagView')
 assert.ok(!/KEEP_OUT|重复提交|业务号|内网备用|127\.0\.0\.1/.test(preview))
 assert.equal(JSON.parse(preview).markers[0].code,'SLOW')
 await ok()
 app.mark('CHAT')
 await click('diagExport')
 await page.waitForSelector('#modal .soft')
 const path=await page.locator('#modal .soft').first().innerText()
 assert.deepEqual(JSON.parse(readFileSync(path,'utf8')),JSON.parse(preview))
 assert.deepEqual(errors,[])
 console.log('PASS room preview and plan, 2 protocols and fallback, one and group follow-up, bound sample, diagnostics clip, byte-equivalent data, narrow layout')
}catch(e){
 if(page){console.log('page',errors,(await page.locator('body').innerText()).slice(-550));await snap('trouble')}
 console.log('model calls',requests.map(r=>r.model))
 throw e
}finally{await browser?.close();await app.close();f.stop()}
