import {channel,verifyHistory} from './windowing.mjs'
import {Workspace} from '../core/server.mjs'
import {fixture,labModels} from './gateway.mjs'
import {pathToFileURL} from 'node:url'
import {readFileSync,writeFileSync,existsSync} from 'node:fs'
import {join,resolve,dirname} from 'node:path'
import assert from 'node:assert/strict'
const lab=resolve(process.env.WB_DEV_HOME),name=process.argv[2]
assert.match(name,/^大历史 [a-zA-Z0-9_-]{6}$/)
const data=resolve(lab,name)
assert.equal(dirname(data),lab)
const prior=JSON.parse(readFileSync(join(data,'performance.json'),'utf8'))
assert.equal(prior.case,name)
assert.equal(prior.background.done,24)
const app=new Workspace(data,{probe:true})
const f=await fixture(async()=>({text:'重启后追问已经返回。'}))
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_MJS))
let ctx,page
const out={case:name,n:prior.n,openMs:[]}
try{
 const old=app.models.rows[0]
 assert.equal(old.label,'内网 GLM');assert.equal(new URL(old.endpoint).hostname,'127.0.0.1')
 app.models.save({...old,endpoint:f.url})
 const t=Date.now
 const at=t()
 await app.start();out.hostMs=t()-at
 assert.ok(app.host.ready)
 ctx=await chromium.launchPersistentContext(join(data,process.argv.includes('--fresh-browser')?'chrome-next':'chrome'),{executablePath:join(process.env.ProgramFiles,'Google','Chrome','Application','chrome.exe'),headless:true,locale:'zh-CN',viewport:{width:1370,height:834},serviceWorkers:'block',args:['--disable-background-networking','--no-first-run']})
 const allowed=new Set([new URL(app.panelUrl).origin,new URL(app.host.web).origin])
 await ctx.route('**/*',r=>allowed.has(new URL(r.request().url()).origin)?r.continue():r.abort())
 page=await ctx.newPage();page.setDefaultTimeout(55000)
 if(out.n>=70)await channel(page)
 const start=t()
 await page.goto(app.host.web,{waitUntil:'domcontentloaded'})
 await page.waitForSelector('[contenteditable=true]:visible')
 const accept=page.getByRole('button',{name:'继续',exact:true}).last()
 if(await accept.isVisible())await accept.click()
 const openTitle=page.getByText('记录长会话',{exact:false}).first()
 await openTitle.waitFor({state:'visible'})
 out.waitForTitleMs=t()-start
 for(let i=0;i<3;i++){
  const prev=t()
  await openTitle.click()
  await page.getByText('回复标记-'+out.n+'-END',{exact:false}).last().waitFor({state:'visible'})
  out.openMs.push(t()-prev)
  if(i===2)break
  await page.getByText('新会话',{exact:true}).first().click()
  await page.waitForTimeout(550)
 }
 if(out.n>=70)out.windowing=await verifyHistory(page,out.n,'回复标记-1-END','回复标记-'+out.n+'-END')
 const inp=page.locator('[contenteditable=true]:visible').last()
 await inp.click();await page.keyboard.insertText('验证重启后的追问');await page.keyboard.press('Enter')
 await page.getByText('重启后追问已经返回。',{exact:false}).last().waitFor({state:'visible'})
 out.followup=true
 out.sessions=app.store.list().length
 assert.equal(app.store.list()[0].counts.done,24)
 console.log('PASS',JSON.stringify(out))
}catch(e){
 if(page){await page.screenshot({path:join(lab,'cold-issue.png')}).catch(()=>{});console.log((await page.locator('body').innerText()).slice(0,330))}
 throw e
}finally{
 if(ctx)await ctx.close()
 await app.close();f.stop()
 writeFileSync(join(data,'reopen-'+Date.now()+'.json'),JSON.stringify(out,null,2))
}
