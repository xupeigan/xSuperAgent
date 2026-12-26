import {Workspace} from '../core/server.mjs'
import {fixture,labModels} from './gateway.mjs'
import {pathToFileURL} from 'node:url'
import {mkdtempSync,existsSync,readdirSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import assert from 'node:assert/strict'
const lab=process.env.WB_DEV_HOME,data=mkdtempSync(join(lab,'网页联调 '))
const f=await fixture(async(b,keys)=>{
 const context=JSON.stringify(b.messages)
 if(context.includes('给出版本')&&!context.includes('第六版')&&keys.includes('need_user'))return {tool:'need_user',args:{question:'付款条款采用哪个版本？给出版本后可继续核对。'}}
 await new Promise(r=>setTimeout(r,100))
 return {text:'已对照第六版付款条款，检查日期有差异。'}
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
 const id=app.models.rows[0].id
 if(!app.host.ready)throw Error('Original host offline')
 const make=(title)=>app.runner.create({mode:'work',rows:[{title:'核对付款日期',body:'给出版本后比较付款条件。'},{title:'归纳术语',body:'发放日期称为付款日。'}],model:id,title,goal:'核对需求',confirmed:true})
 const one=make('采购合同 · 甲方'),two=make('采购合同 · 乙方')
 ctx=await chromium.launchPersistentContext(join(data,'web-profile'),{executablePath:join(process.env.ProgramFiles,'Google','Chrome','Application','chrome.exe'),headless:true,locale:'zh-CN',viewport:{width:510,height:860},serviceWorkers:'block',args:['--disable-background-networking','--no-first-run']})
 const allowed=()=>[new URL(app.panelUrl).origin,new URL(app.host.web||'http://127.0.0.1').origin]
 await ctx.route('**/*',r=>allowed().includes(new URL(r.request().url()).origin)?r.continue():r.abort())
 page=await ctx.newPage()
 page.on('pageerror',e=>{errors.push(e.message);console.log('page error',e.message)})
 page.on('console',m=>{if(m.type()==='error')console.log('console',m.text().slice(0,110))})
 page.setDefaultTimeout(26000)
 await page.goto(app.panelUrl)
 await wait('#goal');await screenshot('desk-home')
 await wait('[data-go="attention:issues"]')
 await page.waitForFunction(()=>document.querySelector('.desk-call')?.innerText.includes('2 项'))
 await click('attention:issues')
 await wait('.desk-entry')
 assert.equal(await page.locator('.desk-entry').count(),2)
 await screenshot('decisions')
 await page.locator('.desk-entry').first().click();await wait('#reply')
 await fill('reply','第六版')
 await click('replyNext')
 await page.waitForFunction(()=>document.querySelector('#reply')?.value==='')
 await wait('[data-go="replyNext"]')
 await fill('reply','第六版')
 await click('replyNext')
 await page.waitForFunction(()=>document.body.innerText.includes('当前没有待处理事项'))
 assert.equal(app.store.overview().attention,0)
 await click('home')
 await wait('#homeModel')
 await fill('goal','验证排队顺序。')
 const batch=app.runner.create({mode:'work',rows:Array.from({length:8},(_,i)=>({title:i%2?'核对合同':'支付问题',body:'给出版本后处理'})),model:id,title:'调整演练',goal:'检查合同',confirmed:true})
 await wait('[data-go="batch:'+batch+'"]')
 await click('batch:'+batch)
 await page.waitForFunction(()=>document.querySelectorAll('.pill.blocked').length===8)
 await fill('command','重试第 2 项，先做支付类')
 await click('command')
 await wait('#modalOK')
 await screenshot('compound')
 assert.equal(await page.locator('#modal .soft').count(),2)
 await page.locator('#modalOK').click()
 await page.waitForFunction(()=>document.querySelectorAll('#taskRows h3 .blue').length===4)
 assert.equal(app.store.task(batch+'-2').attempt,2)
 assert.ok(app.store.counts(one).done===2&&app.store.counts(two).done===2)
 assert.deepEqual(errors,[])
 console.log('PASS cross-batch desk, 2 human replies, next navigation and compound adjustment')
} catch(e){
 if(page){await screenshot('desk-error').catch(()=>{});console.log((await page.locator('body').innerText()).slice(-310))}
 throw e
}finally{if(ctx)await ctx.close();await app.close();f.stop()}
