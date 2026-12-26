import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads'
import {DatabaseSync} from 'node:sqlite'
import {join} from 'node:path'
import {oneLine,clamp,UserError,check} from './lib.mjs'

// Independent read connection so a large history scan never occupies the scheduler.
const columns=`t.card AS doc, json_extract(b.doc,'$.title') AS label,b.archived,b.updated AS stamp`
const table=`tasks AS t INDEXED BY t_cards JOIN batches b ON b.id=t.batch`
const key=`lower(json_extract(t.card,'$.ref'))`
const parse=row=>({...JSON.parse(row.doc),label:row.label,archived:!!row.archived,stamp:row.stamp})
function lookup(db,p){
 if(p.refs){
  const q=`SELECT ${columns} FROM ${table} WHERE ${key} IN (SELECT lower(value) FROM json_each(?)) ORDER BY b.updated DESC,t.n`
  const seen=new Map()
  for(const row of db.prepare(q).iterate(JSON.stringify(p.refs))){
   const item=parse(row),id=item.ref.toLowerCase()
   if(seen.has(id))continue
   seen.set(id,item)
   if(seen.size>=p.refs.length)break
  }
  return [...seen.values()]
 }
 const fields=['title','summary','source','note'].map(k=>`instr(lower(json_extract(t.card,'$.${k}')),lower(:keyword))`)
 const itemQuery=`SELECT ${columns} FROM ${table}
  WHERE (b.archived=0 OR :archive=1) AND (instr(${key},lower(:keyword)) OR ${fields.join(' OR ')})
  ORDER BY (${key}=lower(:keyword)) DESC,b.updated DESC,t.n LIMIT 41 OFFSET :offset`
 const batchQuery=`SELECT id,archived,updated AS stamp,json_extract(doc,'$.title') AS title FROM batches
  WHERE (archived=0 OR :archive=1) AND (instr(lower(json_extract(doc,'$.title')),lower(:keyword)) OR instr(lower(id),lower(:keyword)))
  ORDER BY updated DESC LIMIT 41 OFFSET :offset`
 const bindings={':keyword':p.text,':archive':+p.archived,':offset':p.skip}
 const items=db.prepare(itemQuery).all(bindings)
 const batches=db.prepare(batchQuery).all(bindings)
 return {items:items.slice(0,40).map(parse),batches:batches.slice(0,40),more:items.length>40||batches.length>40,skip:p.skip}
}
if(!isMainThread){
 const db=new DatabaseSync(workerData.db,{readOnly:true})
 try{
  db.exec('PRAGMA busy_timeout=2500; PRAGMA trusted_schema=OFF; PRAGMA query_only=ON;')
  parentPort.postMessage(lookup(db,workerData.request))
 }finally{db.close()}
}
export function findHistory(data,input,signal){
 const request={}
 if(input.refs){
  check(Array.isArray(input.refs)&&input.refs.length>0&&input.refs.length<=500,'一次最多比对 500 个编号。')
  request.refs=[...new Set(input.refs.map(v=>oneLine(v,90)).filter(Boolean))]
 }else{
  request.text=oneLine(input.text,120)
  check(request.text,'请输入编号或关键词。')
  request.archived=input.archived!==false;request.skip=clamp(input.skip,0,1000000,0)
 }
 signal?.throwIfAborted()
 return new Promise((resolve,reject)=>{
  const w=new Worker(new URL('./find.mjs',import.meta.url),{workerData:{db:join(data,'tasks.sqlite'),request},resourceLimits:{maxOldGenerationSizeMb:96}})
  const stop=()=>{w.terminate();reject(new UserError('查找已停止。请使用更具体的词。','LOOKUP_STOP'))}
  const timer=setTimeout(stop,18000)
  signal?.addEventListener('abort',stop,{once:true})
  w.once('message',resolve)
  w.once('error',()=>reject(new UserError('无法读取任务索引，请稍后重试。','LOOKUP_ERROR')))
  w.once('exit',code=>{
   clearTimeout(timer);signal?.removeEventListener('abort',stop)
   if(code)reject(new UserError('任务索引暂不可用。','LOOKUP_ERROR'))
  })
 })
}
