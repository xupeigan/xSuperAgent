import {Workspace} from '../core/server.mjs'
import {fixture,labModels} from './gateway.mjs'
import {pathToFileURL} from 'node:url'
import {mkdtempSync,existsSync,readdirSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import assert from 'node:assert/strict'
const lab=process.env.WB_DEV_HOME,data=mkdtempSync(join(lab,'委派计划 '))
const steps=[
 {title:'核对合同原文',body:'原合同的付款口径。',after:[]},
 {title:'核对附录',body:'最新附录的付款口径。',after:[]},
 {title:'比较付款条件',body:'核对首付款条款。',after:[1,2]},
 {title:'列出剩余疑问',body:'整理给采购部的问题。',after:[3]}
]
const f=await fixture(async b=>{
 if(JSON.stringify(b).includes('只负责规划'))return {text:JSON.stringify(steps)}
 return {text:'核对完毕，保留原文证据。'}
})
const models=labModels(f.url)
const logs=[]
const app=new Workspace(data,{probe:true,notify:p=>logs.push(p.event)})
let ctx,page
const screenshot=name=>page.screenshot({path:join(lab,'panel-'+name+'.png')})
const click=async id=>{await page.locator('[data-go="'+id+'"]').first().click()}
const fill=async(id,value)=>page.locator('#'+id).fill(value)
const wait=sel=>page.waitForSelector(sel)
const errors=[]
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_MJS))
try{
 for(const m of models)app.models.save(m)
 await app.start()
 ctx=await chromium.launchPersistentContext(join(data,'web-profile'),{executablePath:join(process.env.ProgramFiles,'Google','Chrome','Application','chrome.exe'),headless:true,locale:'zh-CN',viewport:{width:510,height:860},serviceWorkers:'block',args:['--disable-background-networking','--no-first-run']})
 const allowed=()=>[new URL(app.panelUrl).origin,new URL(app.host.web||'http://127.0.0.1').origin]
 await ctx.route('**/*',r=>allowed().includes(new URL(r.request().url()).origin)?r.continue():r.abort())
 page=await ctx.newPage()
 page.on('pageerror',e=>{errors.push(e.message);console.log('page error',e.message)})
 page.on('console',m=>{if(m.type()==='error')console.log('console',m.text().slice(0,110))})
 page.setDefaultTimeout(40000)
 await page.goto(app.panelUrl)
 await wait('#goal')
 const confirm=()=>page.locator('#modalOK').click()
 const titles=()=>page.locator('#previewList .rowbtn h3').allTextContents()
 await fill('goal','对照合同与附录，整理采购疑问。')
 await click('plan');await wait('#previewList');assert.equal(await page.locator('.rowCheck').count(),4)
 await fill('projectRoot',data);await page.locator('#canWrite').check();await fill('writeFor','1,3');await fill('writes','src')
 await click('editRow:0');await fill('position','4');await confirm()
 await wait('#modal-err:not([hidden])')
 assert.match(await page.locator('#modal-err').innerText(),/前置/)
 await fill('position','2');await confirm()
 await page.waitForFunction(()=>document.querySelector('#previewList h3')?.innerText==='核对附录')
 assert.equal(await page.locator('#writeFor').inputValue(),'')
 await click('editRow:1');await page.locator('#mergePrev').check()
 await screenshot('merge');await confirm()
 await page.waitForFunction(()=>document.querySelectorAll('.rowCheck').length===3)
 const afterMerge=await titles()
 assert.match(afterMerge[0],/附录.*合同/)
 await click('draftBack');await wait('#goal');await click('prepare');await wait('#previewList')
 assert.deepEqual(await titles(),afterMerge)
 await click('savePlan');await confirm()
 await wait('[data-go=draftList]')
 const s=app.store,card=s.drafts()[0],saved=s.openPlan(card.id)
 assert.equal(s.drafts().length,1);assert.equal(saved.policy,undefined)
 assert.deepEqual(saved.rows.map(x=>x.after),[[],[1],[2]])
 assert.match(saved.rows[0].body,/最新附录.*\n.*\n.*原合同/s)
 await page.reload();await wait('[data-go=draftList]');await click('draftList');await confirm()
 await wait('#previewList')
 assert.equal(await page.locator('#projectRoot').inputValue(),'')
 assert.deepEqual(await titles(),afterMerge)
 await click('submitBatch');await wait('#taskRows')
 await page.waitForFunction(()=>document.querySelectorAll('#taskRows .pill.done').length===3)
 assert.equal(s.drafts().length,0)
 console.log('PASS reorder, merge, guard, recover plan and run')
 await click('home');await wait('#goal')
 const items=Array.from({length:4000},(_,i)=>'ID'+String(i+1).padStart(4,'0')+' '+(i%5===0?'支付':'账单')+'校验 '+(i+1))
 await fill('goal','找出证据')
 await click('paste');await fill('pasted',items.join('\n'));await page.selectOption('#pasteMode','lines');await confirm();await wait('[data-go=removeFile]')
 const start=performance.now()
 await click('prepare');await wait('#previewList')
 const ms=performance.now()-start
 assert.equal(await page.locator('.rowCheck').count(),50)
 assert.ok(await page.locator('#sendBatch').isDisabled())
 await page.selectOption('#planPage','79')
 assert.ok((await titles()).at(-1).includes('4000'))
 await fill('rowSearch','ID01');await click('rowSelect:matches')
 assert.ok((await page.locator('#selectedRows').innerText()).includes('100 / 4000'))
 await page.setViewportSize({width:392,height:805})
 await screenshot('page-plan')
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>document.documentElement.offsetWidth),false)
 await click('home');await wait('#goal')
 const model=app.models.list()[0].id
 const b=app.runner.create({model,goal:'大批次选择测试',rows:items.slice(0,500).map(title=>({title})),confirmed:true})
 app.runner.update(b,Array.from({length:500},(_,i)=>i+1),'pause',{})
 await wait('[data-go="batch:'+b+'"]');await click('batch:'+b);await wait('#taskRows')
 assert.equal(await page.locator('#taskRows .cell').count(),50)
 await page.selectOption('#itemPage','9')
 await page.locator('#taskRows [data-n="500"]').check();await page.locator('#taskRows .rowbtn').last().click()
 await wait('[data-go=batchBack]');await click('batchBack');await wait('#taskRows')
 assert.ok(await page.locator('#taskRows [data-n="500"]').isChecked())
 await click('clearPick');await fill('taskSearch','支付');await page.locator('#selectTasks').check()
 assert.match(await page.locator('#picked').innerText(),/已选 100/)
 await screenshot('page-tasks')
 assert.ok(!errors.length)
 const incoming=s.incoming('original-native',{action:'preview',goal:'工作清单'})
 const one={goal:'有关联的计划',requestId:incoming,rows:[{title:'素材',body:'样例',use:true}]}
 const a=s.savePlan(one)
 assert.equal(s.inbox().length,0)
 s.tx(()=>s.retirePlan(a.id,a.stamp,true));assert.equal(s.inbox()[0].id,incoming)
 const a2=s.savePlan(one),a3=s.savePlan(s.openPlan(a2.id))
 assert.throws(()=>app.runner.create({...one,model,confirmed:true,planId:a2.id,planStamp:a2.stamp}))
 assert.equal(s.drafts().length,1)
 const created=app.runner.create({...one,model,confirmed:true,planId:a3.id,planStamp:a3.stamp})
 assert.equal(s.fromSession('original-native','').id,created)
 assert.equal(s.drafts().length,0)
 console.log('PASS 4000 rows in '+Math.round(ms)+' ms, 500 task pagination, 100/500 selection, linked draft rollback, stale draft protection')
} catch(e){
 if(page){await screenshot('plan-error').catch(()=>{});console.log((await page.locator('body').innerText()).slice(-440))}
 throw e
}finally{if(ctx)await ctx.close();await app.close();f.stop()}
