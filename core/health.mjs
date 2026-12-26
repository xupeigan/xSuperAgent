import {freemem,totalmem} from 'node:os'
import {check,now,parse} from './lib.mjs'
const MiB=1024*1024
export class PressurePolicy{
 constructor(read=()=>[freemem()/MiB,totalmem()/MiB]){
  this.read=read
  this.level='normal';this.relaxAt=0
 }
 sample(target,foreground,rateLimited,stamp=now()){
  const [available,total]=this.read()
  const tight=Math.max(950,Math.min(1600,total*.075))
  const watch=Math.max(1500,Math.min(3000,total*.14))
  const low=available<tight,moderate=available<watch
  const requested=low?'low':moderate?'watch':'normal'
  const severity={low:2,watch:1,normal:0}
  if(severity[requested]>=severity[this.level]){
   this.level=requested;this.relaxAt=0
  }else if(available<(this.level==='low'?tight:watch)+192)this.relaxAt=0
  else if(!this.relaxAt)this.relaxAt=stamp+8000
  else if(stamp>=this.relaxAt){this.level=requested;this.relaxAt=0}
  const memory=this.level==='low'?1:this.level==='watch'?(foreground>0?1:2):target
  const effective=rateLimited?1:Math.min(target,memory)
  return {limit:target,effective,pressure:this.level,rateLimited}
 }
}
const fields=['processes','measured','ws','commit','web','engine','service','window','other','available','total']
const markCodes=new Set(['MANUAL','SLOW','MODEL','MEMORY','CHAT','OTHER'])
const limits={memory:1440,mark:64}
function memoryFields(s){
 const row={}
 for(const name of fields){
  const v=s?.[name]
  if(!Number.isSafeInteger(v)||v<0||v>134217728)return null
  row[name]=v
 }
 if(!row.processes||row.measured>row.processes||row.processes>65535||!row.total||row.available>row.total)return null
 if(Number.isSafeInteger(s.desktop)&&s.desktop>=0&&s.desktop<=row.ws)row.desktop=s.desktop
 row.complete=row.measured===row.processes&&row.ws>0&&!!s.complete
 return row
}
// Independent bounded rings prevent chat/tool traffic from overwriting a user's incident marker.
export class Health{
 constructor(store){
  this.store=store
  this.enabled=store.get('memory-monitor',true)!==false
  store.db.exec('CREATE TABLE IF NOT EXISTS health(kind TEXT, slot INTEGER, stamp INTEGER, doc TEXT, PRIMARY KEY(kind,slot));CREATE INDEX IF NOT EXISTS health_time ON health(kind,stamp DESC);')
  this.head={}
  for(const kind of Object.keys(limits))this.head[kind]=store.q('SELECT slot FROM health WHERE kind=? ORDER BY stamp DESC LIMIT 1').get(kind)?.slot??-1
 }
 set(enabled){
  check(typeof enabled==='boolean','请选择是否启用内存记录。')
  this.store.set('memory-monitor',enabled)
  this.enabled=enabled
  this.store.log('monitor_setting',{n:enabled?1:0})
 }
 add(kind,doc,stamp){
  this.head[kind]=(this.head[kind]+1)%limits[kind]
  this.store.q('INSERT OR REPLACE INTO health VALUES(?,?,?,?)').run(kind,this.head[kind],stamp,JSON.stringify(doc))
  return {time:new Date(stamp).toISOString(),...doc}
 }
 record(data,capacity,front){
  if(!this.enabled)return
  const fields=memoryFields(data)
  if(!fields)return
  fields.foreground=Math.min(10000,Math.max(0,Math.trunc(Number(front)||0)))
  fields.background=capacity.active
  fields.effective=capacity.effective
  fields.pressure=capacity.pressure
  return this.add('memory',fields,now())
 }
 mark(code='MANUAL'){
  check(markCodes.has(code),'未知问题类型。')
  const stamp=now()
  this.store.log('issue_mark',{code})
  return this.add('mark',{code},stamp)
 }
 rows(kind,limit=limits[kind]){
  return this.store.q('SELECT stamp,doc FROM health WHERE kind=? ORDER BY stamp DESC,slot DESC LIMIT ?').all(kind,limit).map(x=>({time:new Date(x.stamp).toISOString(),...parse(x.doc)}))
 }
 snapshot(main,at){
  const markers=this.rows('mark'),samples=this.rows('memory')
  const result={...main,monitor:this.enabled,sampleUnit:'MiB',markers,samples}
  if(at){
   check(markers.some(m=>m.time===at),'这个标记已轮换，请刷新诊断。')
   const stamp=Date.parse(at)
   const near=v=>Math.abs(Date.parse(v.time)-stamp)<=120000
   result.entries=result.entries.filter(near)
   result.markers=markers.filter(near)
   result.samples=samples.filter(near)
   result.clip={at,secondsEachSide:120,exportedThrough:new Date(Math.min(now(),stamp+120000)).toISOString()}
  }
  return result
 }
}
