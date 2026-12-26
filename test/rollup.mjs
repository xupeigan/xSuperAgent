import {Store} from '../core/store.mjs'
import {findHistory} from '../core/find.mjs'
import {Runner} from '../core/runner.mjs'
import {EventEmitter} from 'node:events'
import {join} from 'node:path'
import {mkdtempSync} from 'node:fs'
import assert from 'node:assert/strict'

const data=mkdtempSync(join(process.env.WB_DEV_HOME,'整批摘要 '))
const store=new Store(data)
const host=Object.assign(new EventEmitter(),{ready:true,profiles:['dummy']})
const model={id:'dummy',label:'本机样例',context:65536,maxTokens:4096}
const run=new Runner(store,host,{get:()=>model})
const inputs=[]
host.generate=async (m,request)=>{
 assert.ok(!request.tools?.length)
 inputs.push(request.messages[0].content[0].text)
 return {message:{role:'assistant',content:[{type:'text',text:'应核对 #1 #3 #495 #500'}]}}
}
try{
 for(let index=1;index<=2;index++){
  const requestId=store.incoming('seed',{action:'preview',goal:'核对材料 '+index})
  const rows=Array.from({length:500},(_,i)=>({ref:'T'+(i+1),title:'复查采购批次-'+(i+1),body:'仅在本地使用的材料'+i}))
  const id=run.create({model:'dummy',requestId,confirmed:true,goal:'检查验证 '+index,rows})
  store.tx(()=>{
   for(const t of store.items(id)){
    t.state='done';t.evidence='read';t.summary='已核对合成材料 '+t.n;t.proof='读取 1 个文件'
    store.putTask(t)
    store.line(id,t.id,'answer','答复','依据-'+t.n+' '+('无其他冲突，需要核准年限。'.repeat(36)))
   }
  })
  const list=await run.fromChat({action:'list'},'seed')
  assert.equal(list.split('\n').length,index)
  assert.ok(list.includes(id))
  const upper=await run.fromChat({action:'progress',batch:id,items:'#495, #500'},'seed')
  assert.ok(upper.includes('T495')&&upper.includes('T500')&&!upper.includes('T490'))
  await assert.rejects(run.fromChat({action:'progress',batch:id,items:'501'},'seed'))
  assert.ok(!(await run.fromChat({action:'progress',batch:id},'other')).includes(id))
  assert.ok(!(await run.fromChat({action:'list'},'other')).includes(id))
  run.reports.submit(id,{})
  await run.reports.jobs.get(id).promise
  const full=run.reports.info(id).last
  assert.equal(full.compact,true);assert.equal(full.shortened,500)
  const sent=inputs.at(-1).split('\n').filter(v=>v.startsWith('["#')).map(JSON.parse)
  assert.equal(sent.length,500)
  assert.deepEqual(sent.map(a=>a[0]),rows.map((_,i)=>'#'+(i+1)))
  assert.ok(sent.every((a,i)=>a.at(-1).startsWith('依据-'+(i+1)+' ')))
  assert.ok(!inputs.at(-1).includes('仅在本地使用的材料'))
  console.log('PASS exact coverage',sent.length,inputs.at(-1).length)
  run.reports.submit(id,{numbers:[495,500]});await run.reports.jobs.get(id).promise
  const sub=run.reports.info(id).last
  assert.equal(sub.shortened,0)
  assert.deepEqual(sub.refs,[495,500])
  assert.deepEqual(sub.invalid,[1,3])
  assert.ok(!inputs.at(-1).includes('依据-494'))
 }
 const old=store.list()[0]
 run.archive(old.id,true)
 const found=await findHistory(data,{text:'t495'})
 assert.equal(found.items.length,2);assert.ok(found.items.every(t=>t.ref==='T495'))
 assert.equal((await findHistory(data,{text:'T495',archived:false})).items.length,1)
 assert.equal((await findHistory(data,{text:'检查验证'})).batches.length,2)
 assert.equal((await findHistory(data,{text:'复查采购批次'})).items.length,40)
 assert.equal((await findHistory(data,{text:'复查采购批次',skip:960})).more,false)
 assert.equal((await findHistory(data,{refs:['T1','T5','t495','T500']})).length,4)
 assert.equal((await findHistory(data,{text:"%_' OR 1=1 --"})).items.length,0)
 run.archive(old.id,false)
 console.log('PASS keyword across archived tasks and batches, 1000 item paging, same-id history')
 model.context=6000
 assert.throws(()=>run.reports.submit(store.list()[0].id,{}),e=>e.code==='CONTEXT')
 console.log('PASS 2 linked batches in one session, ranges, 500/500 roundtrip, scope, context limits, zero cross-session visibility')
}finally{await run.stop();store.close()}
