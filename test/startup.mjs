import {Harness} from '../core/dsh.mjs'
import {mkdtempSync,readdirSync,statSync,writeFileSync,existsSync} from 'node:fs'
import {join} from 'node:path'
import {fixture,labModels} from './gateway.mjs'
import {userMessage} from '../core/lib.mjs'
import assert from 'node:assert/strict'
const lab=mkdtempSync(join(process.env.WB_DEV_HOME,'启动成本 '))
const f=await fixture()
const results=[]
try{
 const model={...labModels(f.url)[0],context:65536,maxTokens:4096,id:'startup'}
 for(const compileCache of [false,true,true,false,false,true,true,false,false,true,true,false]){
  const data=join(lab,compileCache?'cached':'base')
  const h=new Harness({data,compileCache})
  const start=Date.now(),row={compileCache}
  try{
   await h.start([model],f.url.replace(/\/v1$/,''))
   row.ready=Date.now()-start
   const reply=await h.generate(model,{messages:[userMessage('一句话确认收到。')]})
   assert.ok(reply.message.content.length)
   row.answered=Date.now()-start
  }finally{await h.stop()}
  row.stopped=Date.now()-start;results.push(row);console.log(JSON.stringify(row))
 }
 for(const flag of [true,false]){
  const records=results.filter(r=>r.compileCache===flag).slice(1)
  const median=k=>records.map(r=>r[k]).sort((a,b)=>a-b)[Math.floor(records.length/2)]
  console.log(flag,median('ready'),median('answered'),median('stopped'))
 }
 const dir=join(lab,'cached','profile','Local','node-cache')
 const files=existsSync(dir)?readdirSync(dir,{recursive:true,withFileTypes:true}).filter(e=>e.isFile()):[]
 console.log('cache',files.length,files.reduce((sum,e)=>sum+statSync(join(e.parentPath,e.name)).size,0))
}finally{writeFileSync(join(lab,'results.json'),JSON.stringify(results));f.stop()}
