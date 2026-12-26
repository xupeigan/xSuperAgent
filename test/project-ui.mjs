import {Harness} from '../core/dsh.mjs'
import {Models} from '../core/models.mjs'
import {fixture,labModels} from './gateway.mjs'
import {userMessage} from '../core/lib.mjs'
import {mkdtemp,mkdir,readFile,readdir} from 'node:fs/promises'
import {safeEnv} from '../core/lib.mjs'
import {zstdDecompressSync} from 'node:zlib'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const data=await mkdtemp(join(process.env.WB_DEV_HOME,'原生项目 '))

import {spawnSync} from 'node:child_process'
const workspace=join(data,'profile','Documents','deepseek-harness','default-workspace')
await mkdir(workspace,{recursive:true})
const git=args=>spawnSync('git.exe',args,{cwd:workspace,windowsHide:true,encoding:'utf-8',env:{...safeEnv(),USERPROFILE:data,HOME:data,GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'NUL',GIT_CEILING_DIRECTORIES:data.replaceAll('\\','/')}})
assert.ok(git(['rev-parse','--show-toplevel']).status!==0)
assert.equal(git(['init','--quiet','--template=','.']).status,0)
assert.equal(git(['rev-parse','--show-toplevel']).stdout.trim().toLowerCase(),workspace.replaceAll('\\','/').toLowerCase())
const target=join(workspace,'交付说明.txt')
const sample='本机模拟项目验证，仅供自动化回归。'
let responses=0,live=0,turns=0
const d=new Harness({data,probe:true,onTool:async()=>'done',log:()=>{}})
d.on('activity',n=>{live=n;if(n>0)turns++})
const f=await fixture((b,keys)=>{
 if(!keys.includes('super_agent'))return {text:'实验标题'}
 assert.ok(keys.includes('write'))
 responses++
 if(responses===1)return {tool:'write',args:{file_path:target,content:sample}}
 const r=String(b.messages.at(-1).content)
 if(r.startsWith('Error'))console.log('Tool returned',r.slice(0,180))
 else console.log('Original write receipt received')
 return {text:'ONE-LOCAL-FILE-DONE'}
})
const ms=new Models(data,()=>{})
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_MJS))
let ctx
try{
 for(const m of labModels(f.url))ms.save(m)
 await ms.start()
 const url=await d.start(ms.rows,ms.url,ms.key)
 ctx=await chromium.launchPersistentContext(join(data,'chrome'),{executablePath:join(process.env.ProgramFiles,'Google','Chrome','Application','chrome.exe'),headless:true,locale:'zh-CN',viewport:{width:1330,height:824},serviceWorkers:'block',args:['--disable-background-networking','--no-first-run']})
 await ctx.route('**/*',r=>new URL(r.request().url()).origin===new URL(url).origin?r.continue():r.abort())
 const page=await ctx.newPage()
 page.setDefaultTimeout(20000)
 await page.goto(url,{waitUntil:'domcontentloaded'})
 await page.waitForSelector('[contenteditable=true],textarea',{timeout:70000})
 await page.waitForTimeout(1300)
 for(const label of ['继续','我知道了','继续使用','知道了','开始使用','确认','确定','好的','关闭']){
  const b=page.getByRole('button',{name:label,exact:true}).last()
  if(await b.isVisible()){await b.click({timeout:1500}).catch(()=>{});break}
 }

 await page.keyboard.press('Escape')
 await page.waitForTimeout(270)
 const input=page.locator('[contenteditable=true]:visible,textarea:visible').last()
 await input.click()
 await page.keyboard.insertText('只在当前空白测试工作区中新建交付说明.txt，内容为已给定的本机测试文字。不作其他操作。')
 await page.keyboard.press('Enter')
 const until=Date.now()+35000
 while(Date.now()<until&&(!turns||live||responses<2))await page.waitForTimeout(100)
 const display=await page.locator('body').innerText()
 console.log('observed turns',turns,'active',live,'calls',responses,display.slice(-244).replaceAll(data,'LAB'))
 assert.equal(turns,1)
 assert.equal(live,0)
 assert.equal(responses,2)
 assert.equal((await readFile(target,'utf8')).trim(),sample)
 assert.match(display,/ONE-LOCAL-FILE-DONE/)
 const status=git(['-c','core.quotepath=false','status','--short','--untracked-files=all']).stdout.trim()
 assert.equal(status,'?? 交付说明.txt')
 assert.equal((await readdir(workspace)).length,2)
 const sessions=join(data,'harness','sessions')
 const records=(await readdir(sessions,{recursive:true})).filter(k=>k.endsWith('.jsonl.zstd'))
 assert.equal(records.length,1)
 const transcript=zstdDecompressSync(await readFile(join(sessions,records[0]))).toString()
 assert.ok(transcript.includes('workspace/changes'))
 console.log('PASS upstream workspace/changes, original chat tool wrote only one file inside the temporary Git project, project Git status confirms one untracked file')
}finally{if(ctx)await ctx.close();await d.stop();ms.stop();f.stop()}
