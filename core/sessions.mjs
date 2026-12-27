// Persistent links from a native chat to zero or more authorized batches.
// Child rows are projections of the scheduler, never independent chat clients.
import {check,oneLine,cut,now,clamp} from './lib.mjs'
const owner=value=>{
 check(typeof value==='string'&&/^[a-zA-Z0-9._-]{4,160}$/.test(value)&&!value.startsWith('wb-'),'会话标识无效，请重新打开主会话。')
 return value
}
const fromRow=r=>({sid:r.sid,title:r.title,created:r.created,updated:r.updated})
const card=t=>({n:t.n,title:oneLine(t.title,110),ref:oneLine(t.ref,48),state:t.state,
 summary:oneLine(t.question||t.note||t.summary||t.step,156),revision:t.revision,updated:t.updated})
export class SessionTree{
 constructor(store){
  this.s=store
  store.db.exec(`
   CREATE TABLE IF NOT EXISTS super_sessions(sid TEXT PRIMARY KEY,title TEXT NOT NULL,created INTEGER,updated INTEGER);
   CREATE TABLE IF NOT EXISTS super_links(batch TEXT PRIMARY KEY REFERENCES batches(id),sid TEXT NOT NULL REFERENCES super_sessions(sid));
   CREATE INDEX IF NOT EXISTS sl_parent ON super_links(sid,batch);
  `)
  store.tree=this
 }
 parent(sid){
  const r=this.s.q('SELECT * FROM super_sessions WHERE sid=?').get(owner(sid))
  check(r,'请重新打开 Super Agent 主会话。')
  return fromRow(r)
 }
 attach(sid,b){
  // Caller already holds the Store creation transaction.
  const s=this.s,p=this.parent(sid)
  const prev=s.q('SELECT sid FROM super_links WHERE batch=?').get(b.id)
  check(!prev||prev.sid===sid,'这批任务已经关联其他主会话，请重新打开。')
  if(!prev)s.q('INSERT INTO super_links VALUES(?,?)').run(b.id,sid)
  s.set('link:'+sid,b.id);s.set('link:'+sid+':'+b.id,b.id)
  const name=p.title||oneLine(b.title,80)||'Super Agent'
  s.q('UPDATE super_sessions SET title=?,updated=? WHERE sid=?').run(name,now(),sid)
 }
 register(p){
  const sid=owner(p.sid),title=oneLine(p.title,80),stamp=now()
  const s=this.s
  return s.tx(()=>{
   const found=s.q('SELECT sid FROM super_sessions WHERE sid=?').get(sid)
   if(!found)s.q('INSERT INTO super_sessions VALUES(?,?,?,?)').run(sid,title,stamp,stamp)
   if(p.batch)this.attach(sid,s.batch(String(p.batch)))
   return this.parent(sid)
  })
 }
 index(p={}){
  const s=this.s
  // One aggregate per refresh. Never hydrate task bodies, outputs or chat histories here.
  const cap=clamp(p.limit,20,240,50)
  const raw=s.q(`SELECT p.sid,p.title,p.created,p.updated,b.id AS batch,b.updated AS batchUpdated,
   json_extract(b.doc,'$.title') AS batchTitle,json_extract(b.doc,'$.mode') AS mode,
   json_extract(b.doc,'$.total') AS total,json_extract(b.doc,'$.modelLabel') AS model
   FROM super_sessions p LEFT JOIN super_links l ON p.sid=l.sid LEFT JOIN batches b ON b.id=l.batch AND b.archived=0
   UNION ALL SELECT '',json_extract(b.doc,'$.title'),b.updated,b.updated,b.id,b.updated,
    json_extract(b.doc,'$.title'),json_extract(b.doc,'$.mode'),json_extract(b.doc,'$.total'),json_extract(b.doc,'$.modelLabel')
    FROM batches b LEFT JOIN super_links l ON l.batch=b.id WHERE l.batch IS NULL AND b.archived=0
   ORDER BY batchUpdated DESC,updated DESC`).all()
  const parents=new Map()
  for(const r of raw){
   const key=r.sid||r.batch
   let a=parents.get(key)
   if(!a){
    a={...fromRow(r),batches:[],current:r.sid?s.get('link:'+r.sid,''):r.batch}
    parents.set(key,a)
   }
   if(r.batch){
    a.updated=Math.max(a.updated,r.batchUpdated)
    a.batches.push({id:r.batch,title:r.batchTitle,total:r.total,mode:r.mode,model:r.model})
   }
  }
  const sorted=[...parents.values()].sort((a,b)=>b.updated-a.updated)
  const rows=sorted.slice(0,cap)
  const active=sorted.find(a=>p.sid&&a.sid===p.sid)
  if(active&&!rows.includes(active))rows.push(active)
  for(const a of rows){
   const b=a.batches.find(row=>row.id===a.current)||a.batches[0]
   a.current=b?.id||''
   if(b){
    a.counts=s.counts(b.id)
    a.attention=(a.counts.failed||0)+(a.counts.blocked||0)+(a.counts.verify||0)
    const attention=s.q(`SELECT card FROM tasks WHERE batch=? AND state IN ('verify','blocked','failed') ORDER BY CASE state WHEN 'verify' THEN 0 WHEN 'blocked' THEN 1 ELSE 2 END,n LIMIT 1`).get(b.id)
    if(attention)a.highlight=card(JSON.parse(attention.card))
   }
  }
  const incoming=s.q("SELECT source,id,stamp FROM inbox WHERE open=1 ORDER BY stamp DESC LIMIT 15").all()
  return {rows,more:sorted.length>cap,incoming}
 }
 read(p){
  const s=this.s,b=s.batch(String(p.batch)),sid=s.q('SELECT sid FROM super_links WHERE batch=?').get(b.id)?.sid||''
  check(sid===String(p.sid||'')&&!b.archived,'会话关联已改变，请重新打开。')
  if(p.kind==='switch'){
   this.parent(sid);s.set('link:'+sid,b.id)
   return true
  }
  if(p.kind==='children'){
   const skip=clamp(p.skip,0,50000,0),limit=clamp(p.limit,40,500,40)
   const rows=s.q(`SELECT card FROM tasks WHERE batch=? ORDER BY CASE state
    WHEN 'verify' THEN 0 WHEN 'blocked' THEN 1 WHEN 'failed' THEN 2 WHEN 'running' THEN 3
    WHEN 'queued' THEN 4 WHEN 'paused' THEN 5 WHEN 'done' THEN 6 ELSE 7 END,n
    LIMIT ? OFFSET ?`).all(b.id,limit+1,skip)
   return {rows:rows.slice(0,limit).map(r=>card(JSON.parse(r.card))),more:rows.length>limit}
  }
  check(p.kind==='child'&&Number.isInteger(p.n)&&p.n>0&&p.n<=b.total,'子会话编号无效。')
  const t=s.task(b.id+'-'+p.n)
  check(t.batch===b.id&&t.n===p.n,'请核对子会话编号。')
  const log=s.history(b.id,t.id,Number(p.before)||0,8)
  return {...card(t),goal:cut(t.goal||b.goal,10000),body:cut(t.body,16000),question:cut(t.question,4000),
   proof:oneLine(t.proof,800),review:oneLine(t.reviewNote,1600),
   sources:(t.sources||[]).slice(0,50).map(x=>({path:oneLine(x.path,300),location:oneLine(x.location,100),start:x.start,end:x.end})),
   messages:log.map(r=>({...r,body:cut(r.body,26000),truncated:r.body?.length>26000})),
   more:!!(log.length&&s.q('SELECT seq FROM timeline WHERE batch=? AND task=? AND seq<? LIMIT 1').get(b.id,t.id,log[0].seq)),
   receipts:s.receipts(t.id).slice(0,12).map(row=>({...row,description:oneLine(row.description,300),proof:oneLine(row.proof,400)}))}
 }
 query(p){
  if(p.kind==='index')return this.index(p)
  if(p.kind==='register')return this.register(p)
  if(p.kind==='owner'){
   const id=this.s.batch(String(p.batch)).id
   return this.s.q('SELECT sid FROM super_links WHERE batch=?').get(id)?.sid||''
  }
  if(p.kind==='name'){
   const {sid}=this.parent(p.sid),name=oneLine(p.title,80)
   check(name,'请提供主会话名称。')
   this.s.q('UPDATE super_sessions SET title=? WHERE sid=?').run(name,sid)
   return true
  }
  return this.read(p)
 }
}
