import {Workspace} from '../core/server.mjs'
import {fixture,labModels} from './gateway.mjs'
import {mkdtempSync,writeFileSync,copyFileSync} from 'node:fs'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const lab=mkdtempSync(join(process.env.WB_DEV_HOME,'原版会话树 ')),app=new Workspace(lab,{probe:true})
const all=[],errors=[],readTurns=[]
let filePhase=false,previewOnly=false
const f=await fixture((b,t)=>{
 if(t.includes('super_agent'))all.push(JSON.stringify(b.messages))
 if(t.includes('super_agent')&&filePhase){
  readTurns.push({tools:t,content:String(b.messages.at(-1).content)})
  if(readTurns.length===1)return {tool:'glob',args:{pattern:'*.md'}}
  if(readTurns.length===2)return {tool:'read',args:{file_path:'release-notes.md'}}
  if(readTurns.length===3)return {tool:'read_document',args:{file_path:'工作资料.xlsx',page:2,start:2,lines:1}}
  if(readTurns.length===4)return {text:'基于证据完成比对。'}
  if(readTurns.length===5)return {tool:'super_agent',args:{action:'preview',goal:'独立复核付款期限条款，列出证据。'}}
  previewOnly=true
  return {text:'单项目标已准备。'}
 }
 return {text:'回复首行。\n\n应当先核对日期和金额。\n\n这是合成证据。'}
})
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_MJS))
let browser,chat,panel
console.log('lab',lab)
try{
 const sample=labModels(f.url)
 const a=app.models.save(sample[0]),b=app.models.save({...sample[0],model:'same-protocol',label:'备用 API'})
 app.models.save(sample[1])
 await app.start()
 browser=await chromium.launchPersistentContext(join(lab,'chrome'),{headless:true,executablePath:join(process.env.ProgramFiles,'Google','Chrome','Application','chrome.exe'),locale:'zh-CN',viewport:{width:1340,height:810},serviceWorkers:'block',args:['--disable-background-networking','--no-first-run']})
 const allowed=[app.panelUrl,app.host.web].map(v=>new URL(v).origin)
 await browser.route('**/*',r=>allowed.includes(new URL(r.request().url()).origin)?r.continue():r.abort())
 chat=await browser.newPage()
 chat.setDefaultTimeout(5500)
 chat.on('pageerror',e=>{console.log('UI ERROR',e.message.slice(0,250));errors.push(e.message)})
 chat.on('console',m=>{if(['error','warning'].includes(m.type()))console.log('console',m.text().slice(0,180))})
 // Test the public bridge with the same separation as the two native WebViews.
 panel=await browser.newPage()
 panel.setDefaultTimeout(5500)
 panel.on('pageerror',e=>{console.log('PANEL ERROR',e.message.slice(0,250));errors.push(e.message)})
 panel.on('console',m=>{if(m.type()==='error')console.log('PANEL',m.text().slice(0,180))})
 await panel.setViewportSize({width:692,height:730})
 let mounted='',deskToggles=0,seat,sequence=0
 const events=[]
 let loaded=false
 const post=(page,data)=>page.evaluate(data=>window.chrome?.webview?.dispatchEvent(new MessageEvent('message',{data})),data)
 const close=async()=>{
  mounted=''
  await post(panel,{op:'unseat'})
  await post(chat,{op:'overlay',open:false})
 }
 const surface=async value=>{
  await post(chat,{op:'overlay',open:true})
  await post(panel,{op:'surface',value})
 }
 for(const page of [chat,panel]){
  await page.exposeFunction('shellTest',async m=>{
   events.push(m?.op||m)
   if(page===chat){
    if(m===12387){loaded=true;await post(panel,{op:'syncIndex'})}
    if(m===12386)console.log('adapter error')
    if(m.op==='deskToggle')deskToggles++
    if(m.op==='sessionQuery')await post(panel,{op:'sessionQuery',value:m})
    if(m.op==='surface')await surface(m)
    if(m.op==='overlayClose')await close()
    if(m.op==='unseat'&&mounted===m.section)await close()
    if(m.op==='seat'){
     seat=m
     if(mounted!==m.section){
      mounted=m.section;sequence++
      await post(panel,{op:'surface',value:{action:'settings',section:m.section}})
     }
    }
   }else{
    if(m.op==='ready')await post(panel,{op:'syncIndex'})
    if(m.op==='collapse')await close()
    if(m.op==='integration'){
     if(m.value.error)console.log('bridge error',m.value.error)
     if(['accepted','reference'].includes(m.value.op))await close()
     if(loaded)await post(chat,m.value)
    }
   }
  })
  await page.addInitScript(()=>{
   window.chrome||={}
   window.chrome.webview=Object.assign(new EventTarget(),{postMessage:m=>window.shellTest(m)})
  })
 }
 await panel.goto(app.panelUrl)
 await panel.waitForFunction(()=>window.UI?.unified||typeof UI==='object'&&UI.unified)
 const snap=async (name,page=chat)=>page.screenshot({path:join(lab,name+'.png')})
 const hit=(key,page=chat)=>page.locator('[data-xsa="'+key+'"]:visible').first().click()
 const go=(key)=>panel.locator('[data-go="'+key+'"]:visible').first().click()
 await chat.goto(app.host.web,{waitUntil:'domcontentloaded'})
 const editor=chat.locator('[contenteditable=true][data-lexical-editor=true]:visible').last()
 await editor.waitFor({timeout:40000})
 await chat.waitForTimeout(450)
 const consent=chat.getByRole('button',{name:'继续',exact:true}).last()
 if(await consent.isVisible())await consent.click()
 await chat.waitForTimeout(450)
 console.log('extension loaded',await chat.evaluate(()=>document.documentElement.dataset.phChat))

 await snap('opening')
 await chat.locator('[data-xsa="create"]').waitFor()
 await hit('desk')
 await chat.waitForTimeout(150)
 assert.equal(deskToggles,1)
 assert.equal(await panel.locator('#deskGoal').count(),0)
 await hit('create')
 const strip=chat.locator('[data-xsa-strip]:visible').first()
 await strip.waitFor()
 const sid=await strip.getAttribute('data-xsa-strip')
 assert.equal(app.tree.index().rows[0].sid,sid)
 console.log('first parent',sid)
 await snap('parent')
 await editor.click();await chat.keyboard.insertText('我先讨论这批工作，不执行。');await chat.keyboard.press('Enter')
 const reply=chat.getByText('应当先核对日期和金额。',{exact:true}).first()
 await reply.waitFor({timeout:18000})
 await chat.waitForFunction(()=>!document.querySelector('[data-chat-running]'))
 assert.equal(all.length,1)
 await editor.click();await chat.keyboard.insertText('保留原草稿')
 await hit('intake')
 await panel.waitForFunction(()=>UI.surface==='intake'&&UI.view==='home')
 await panel.locator('#goal').fill('核对证据，仅分析。')
 await go('paste');await panel.locator('#pasted').fill(Array.from({length:24},(_,i)=>'缺陷 '+(i+1)+' 核对依据').join('\n'))
 await panel.locator('#pasteMode').selectOption('lines');await panel.locator('#modalOK').click()
 await panel.waitForFunction(()=>UI.draft.parsed?.rows?.length===24)
 await go('prepare')
 await panel.locator('#batchName').fill('缺陷批量排查')
 await snap('approve',panel)
 await go('savePlan');await panel.locator('#modalOK').click()
 await panel.waitForFunction(()=>UI.boot.drafts.length===1&&UI.view==='home')
 const plan=app.store.openPlan(app.store.drafts()[0].id)
 assert.equal(plan.parentSid,sid)
 await panel.locator('#goal').fill('第一份未提交要求')
 await go('collapse')
 await chat.locator('.xsa-layer').waitFor({state:'hidden'})
 await hit('create')
 await chat.waitForFunction(sid=>document.querySelector('[data-xsa-strip]')?.dataset.xsaStrip!==sid&&!!document.querySelector('[data-xsa-strip]'),sid)
 const sid2=await strip.getAttribute('data-xsa-strip')
 assert.notEqual(sid,sid2)
 await hit('intake')
 await panel.waitForFunction(sid=>UI.draft?.parentSid===sid&&UI.surface==='intake',sid2)
 assert.equal(await panel.locator('#goal').inputValue(),'')
 await go('draftList');await panel.locator('#modalOK').click()
 await panel.waitForFunction(()=>document.querySelector('#toast').textContent.includes('另一个主会话'))
 await panel.locator('#goal').fill('第二份未提交要求')
 await go('collapse');await chat.locator('.xsa-layer').waitFor({state:'hidden'})
 await hit('parent-'+sid)
 await chat.locator('[data-xsa-strip="'+sid+'"]').waitFor()
 assert.match(await editor.innerText(),/保留原草稿/)
 await hit('intake')
 await panel.waitForFunction(sid=>UI.draft.parentSid===sid,sid)
 assert.equal(await panel.locator('#goal').inputValue(),'第一份未提交要求')
 await panel.locator('#goal').fill('')
 await go('draftList');await panel.locator('#modalOK').click()
 await panel.locator('#sendBatch').waitFor()
 await go('submitBatch')
 await chat.locator('.xsa-layer').waitFor({state:'hidden'})
 const batch=app.tree.index().rows.find(r=>r.sid===sid).current
 assert(batch)
 assert.equal(app.store.cards(batch).length,24)
 assert.equal(app.tree.index().rows.find(r=>r.sid===sid2).current,'')
 await chat.locator('[data-xsa="expand-'+sid+'"]').waitFor()
 assert.equal(await chat.locator('.xsa-child').count(),0)
 await hit('parent-'+sid)
 assert.equal(await chat.locator('.xsa-child').count(),0)
 await hit('expand-'+sid)
 await chat.waitForFunction(()=>document.querySelectorAll('.xsa-child').length===24)
 await snap('expanded')
 await hit('parent-'+sid)
 assert.equal(await chat.locator('.xsa-child').count(),24)
 await hit('child-'+sid+'-9')
 await chat.locator('.xsa-log h2').waitFor()
 assert.equal(await chat.locator('[contenteditable=true][data-lexical-editor=true]:visible').count(),0)
 await snap('child')
 const logs=all.length
 await chat.getByRole('button',{name:'带 #9 回主会话'}).click()
 await chat.waitForFunction(()=>document.querySelector('[contenteditable=true][data-lexical-editor=true]')?.innerText.includes('#9'))
 assert.match(await editor.innerText(),/保留原草稿/)
 assert.equal(all.length,logs)
 await hit('expand-'+sid);await hit('parent-'+sid)
 await chat.waitForTimeout(380)
 assert.equal(await chat.locator('.xsa-child').count(),0)
 await snap('back')
 console.log('OK two parents, 24 items, folds, evidence and draft return')
 await hit('report');await panel.waitForFunction(()=>UI.view==='report')
 await go('collapse');await chat.locator('.xsa-layer').waitFor({state:'hidden'})
 await hit('control');await panel.waitForFunction(()=>UI.view==='batch'&&UI.current.total===24)
 await panel.locator('[data-go^="task:"]').first().click()
 await panel.locator('[data-go=returnParent]').waitFor()
 assert.equal(await panel.locator('#reply').count(),0)
 const chosen=await panel.evaluate(()=>UI.task.n)
 await go('returnParent');await chat.locator('.xsa-layer').waitFor({state:'hidden'})
 await chat.waitForFunction(n=>document.querySelector('[contenteditable=true][data-lexical-editor=true]')?.innerText.includes('#'+n),chosen)
 assert.match(await editor.innerText(),/保留原草稿[\s\S]*#9/)
 assert.equal(all.length,logs)
 const select=async()=>{
  const box=await reply.boundingBox()
  const p=await reply.evaluate(el=>{
   const r=document.createRange()
   r.selectNodeContents(el);const b=r.getBoundingClientRect()
   return [b.left+1,b.top+b.height/2,b.right-1]
  })
  await chat.mouse.move(p[0],p[1]);await chat.mouse.down();await chat.mouse.move(p[2],p[1],{steps:9});await chat.mouse.up()
  await chat.locator('[data-selection-action-bar]').waitFor({timeout:3500})
 }
 await select()
 await snap('selected')
 await chat.locator('[data-selection-action-bar] [aria-label="多 AI 讨论"]').click()
 await panel.waitForFunction(()=>UI.surface==='discuss'&&UI.draft.mode==='discuss')
 assert.match(await panel.locator('#goal').inputValue(),/日期和金额/)
 await go('prepare')
 await go('roomMode:room');await panel.waitForFunction(()=>UI.view==='preview'&&!!UI.draft.room)
 await snap('room',panel)
 await go('collapse');await chat.locator('.xsa-layer').waitFor({state:'hidden'})
 await post(chat,{op:'guide',action:'expand',token:62})
 await chat.locator('.xsa-guide').waitFor();await post(chat,{op:'cancelGuide'})
 await post(chat,{op:'guide',action:'task',n:5,token:63})
 await chat.locator('[data-xsa-log$="-5"] h2').waitFor()
 await post(chat,{op:'draft',n:5,text:'#5 补充证据',token:64})
 await chat.waitForFunction(()=>document.querySelector('[contenteditable=true][data-lexical-editor=true]')?.innerText.includes('#5 补充证据'))
 assert.match(await editor.innerText(),/保留原草稿[\s\S]*#9/)
 console.log('OK guide, switch, explicit draft, selection discussion, authorization')
 const more=chat.getByRole('button',{name:'更多',exact:true}).first()
 await more.click()
 await chat.locator('.xsa-extra [data-xsa="settings"]').waitFor()
 await snap('more')
 await hit('settings')
 const modal=chat.locator('[data-shortcut-modal=settings]')
 await modal.waitFor()
 await modal.getByText('模型',{exact:true}).first().click()
 await panel.waitForFunction(()=>UI.section==='models'&&UI.view==='settings'&&UI.mounted)
 assert(await panel.locator('[data-go=addModel]').isVisible())
 assert(!await panel.locator('#concurrency').isVisible())
 assert(seat?.width>300&&seat?.height>320)
 console.log('settings anchor',seat)
 await snap('models');await snap('models-surface',panel)
 for(const [tab,section,el]of [['会话与性能','performance','#concurrency'],['桌面助手','desktop','[data-go=desktop]'],['Super Agent','super','[data-go=newTemplate]'],['数据与诊断','diagnostics','#monitor']]){
  await modal.getByText(tab,{exact:true}).first().click()
  await panel.waitForFunction(section=>UI.section===section&&UI.view==='settings'&&UI.mounted,section)
  await panel.locator(el).waitFor()
 }
 await chat.keyboard.press('Escape')
 await modal.waitFor({state:'hidden'})
 await panel.waitForFunction(()=>!UI.mounted)
 await more.click();await hit('folder')
 await panel.waitForFunction(()=>UI.section==='data')
 await go('collapse')
 await chat.locator('.xsa-layer').waitFor({state:'hidden'})
 assert.match(await editor.innerText(),/保留原草稿/)
 const ordinary=chat.getByText('新会话',{exact:true}).first()
 await ordinary.click()
 await strip.waitFor({state:'hidden'})
 await editor.waitFor()
 assert(!await editor.innerText().then(s=>s.trim()))
 console.log('OK settings, native models, return to ordinary chat')
 // General task first. Reading a workbook never turns its rows into jobs.
 await hit('create')
 await strip.waitFor()
 const third=await strip.getAttribute('data-xsa-strip')
 assert(![sid,sid2].includes(third))
 assert.equal(await strip.locator('[data-xsa=intake]').innerText(),'委派工作')
 const scope=join(lab,'profile','Documents','deepseek-harness','default-workspace')
 writeFileSync(join(scope,'release-notes.md'),'核对交期 MARK-6789')
 copyFileSync(new URL('../examples/sample.xlsx',import.meta.url),join(scope,'工作资料.xlsx'))
 filePhase=true
 await editor.click()
 await chat.keyboard.insertText('找出工作区的发布说明，对照工作资料的第二张表，只回答，不建任务。')
 await chat.keyboard.press('Enter')
 await chat.getByText('基于证据完成比对。',{exact:true}).last().waitFor({timeout:22000})
 assert.equal(readTurns.length,4)
 for(const key of ['read','grep','glob','read_document','super_agent'])assert(readTurns[0].tools.includes(key),key)
 for(const key of ['edit','write','apply_patch','pwsh','bash','cua_run_code'])assert(!readTurns[0].tools.includes(key),key)
 assert.match(readTurns[1].content,/release-notes\.md/)
 assert.match(readTurns[2].content,/MARK-6789/)
 assert.match(readTurns[3].content,/REQ-001/)
 assert.doesNotMatch(readTurns[3].content,/REQ-002|BUG-001/)
 assert(!app.tree.index().rows.find(r=>r.sid===third).current)
 assert(!app.store.inbox().some(i=>i.goal.includes('独立复核付款期限')))
 await chat.waitForFunction(()=>!document.querySelector('[data-chat-running]'))
 await editor.click();await chat.keyboard.insertText('把核对到的付款期限单独委派复核。');await chat.keyboard.press('Enter')
 await chat.getByText('单项目标已准备。',{exact:true}).last().waitFor({timeout:18000})
 await hit('incoming')
 await panel.waitForFunction(()=>UI.view==='preview'&&UI.draft.rows.length===1)
 assert.match(await panel.evaluate(()=>UI.draft.goal),/独立复核付款期限/)
 assert.equal(await panel.locator('#projectRoot').inputValue(),'')
 assert(previewOnly&&!app.tree.index().rows.find(r=>r.sid===third).current)
 console.log('OK parent workspace reads and search, spreadsheet as evidence, single goal without import or execution')
 assert.equal(errors.length,0)
 console.log('PASS unified native chat, drafts, read-only delegation, actions and settings')
}catch(e){
 for(const [page,label]of [[chat,'chat'],[panel,'panel']]){
  if(!page)continue
  console.log('last',label,await page.evaluate(()=>document.body.innerText.slice(-430)).catch(()=>null))
  await page.screenshot({path:join(lab,'last-'+label+'.png')}).catch(()=>{})
 }
 console.log('tree',app.tree.index().rows.slice(0,2))
 throw e
}finally{await browser?.close();await app.close();f.stop()}
