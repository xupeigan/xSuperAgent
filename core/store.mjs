import {DatabaseSync} from 'node:sqlite'
import {join} from 'node:path'
import {existsSync,copyFileSync} from 'node:fs'
import {ensure,uuid,version,check,clamp,parse,now,oneLine,cut,jsonFile,hash} from './lib.mjs'
import {roomSpec} from './discussion.mjs'
import {ledger} from './reports.mjs'
import {csvCell} from './imports.mjs'
export const states={queued:'排队中',running:'执行中',paused:'已暂停',blocked:'待决定',verify:'待核实',done:'已完成',failed:'失败',cancelled:'已取消'}
const doc=row=>row?JSON.parse(row.doc):null
const esc=v=>String(v??'').replaceAll('\\','\\\\').replaceAll('|','\\|').replace(/[\r\n]/g,' ').replaceAll('<','&lt;').replaceAll('![','!\\[')
const lineTime=t=>new Date(t).toLocaleString('zh-CN',{hour12:false})
function card(t){
 const {body,goal,trace,policy,question,checkpoint,sources,...view}=t
 if(view.reviewNote)view.reviewNote=oneLine(view.reviewNote,80)
 return JSON.stringify(view)
}
export class Store{
 constructor(data,emit=()=>{},engineName='local'){
  this.engineName=engineName
  this.data=ensure(data);this.progress=ensure(join(data,'progress'));this.exports=ensure(join(data,'exports'))
  this.monitor=true;this.emit=emit;this.pending=new Map();this.stmts=new Map()
  const dbfile=join(data,'tasks.sqlite')
  this.db=new DatabaseSync(dbfile)
  this.db.exec('PRAGMA busy_timeout=2500; PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA trusted_schema=OFF;')
  const schema=this.db.prepare('PRAGMA user_version').get().user_version
  check(schema<=2,'数据来自更高版本，请使用新版打开。','NEWER_SCHEMA')
  this.db.exec(`
   CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY,doc TEXT NOT NULL);
   CREATE TABLE IF NOT EXISTS batches(id TEXT PRIMARY KEY,updated INTEGER,archived INTEGER,doc TEXT NOT NULL);
   CREATE INDEX IF NOT EXISTS b_updated ON batches(archived,updated DESC);
   CREATE TABLE IF NOT EXISTS tasks(id TEXT PRIMARY KEY,batch TEXT NOT NULL REFERENCES batches(id),n INTEGER,state TEXT NOT NULL,doc TEXT NOT NULL,UNIQUE(batch,n));
   CREATE INDEX IF NOT EXISTS t_state ON tasks(state,batch,n);
   CREATE TABLE IF NOT EXISTS timeline(seq INTEGER PRIMARY KEY AUTOINCREMENT,batch TEXT,task TEXT,stamp INTEGER,kind TEXT,label TEXT,body TEXT);
   CREATE INDEX IF NOT EXISTS t_list ON timeline(batch,task,seq DESC);
   CREATE INDEX IF NOT EXISTS t_batch ON timeline(batch,seq DESC);
   CREATE TABLE IF NOT EXISTS receipts(id TEXT PRIMARY KEY,batch TEXT,task TEXT,stamp INTEGER,state TEXT,description TEXT,proof TEXT);
   CREATE INDEX IF NOT EXISTS r_task ON receipts(task,stamp);
   CREATE TABLE IF NOT EXISTS diagnostics(slot INTEGER PRIMARY KEY,stamp INTEGER,category TEXT,fields TEXT);
   CREATE TABLE IF NOT EXISTS inbox(id TEXT PRIMARY KEY,source TEXT,stamp INTEGER,open INTEGER,doc TEXT);

  `)
  this.counter=this.q('SELECT slot FROM diagnostics ORDER BY stamp DESC LIMIT 1').get()?.slot??0
  const last=this.get('release','')
  if(schema===1||last&&last!==version){
   const folder=ensure(join(data,'backups',String(now())))
   const result=this.db.prepare('PRAGMA wal_checkpoint(TRUNCATE)').get()
   check(!result.busy,'任务库正被其他进程使用，暂时未升级。','BACKUP_BUSY')
   copyFileSync(dbfile,join(folder,'tasks.sqlite'))
   const file=join(data,'settings','models.json')
   if(existsSync(file))copyFileSync(file,join(folder,'models.json'))
   jsonFile(join(folder,'version.json'),{version:last,schema,time:now()})
   this.log('version_backup')
  }
  this.tx(()=>{
   if(schema<2){
    this.db.exec(`ALTER TABLE tasks ADD COLUMN card TEXT NOT NULL DEFAULT '{}';
     ALTER TABLE tasks ADD COLUMN priority INTEGER NOT NULL DEFAULT 0;
     ALTER TABLE tasks ADD COLUMN enqueued INTEGER NOT NULL DEFAULT 0;`)
    const update=this.q('UPDATE tasks SET card=?,priority=?,enqueued=? WHERE id=?')
    let after=0
    for(;;){
     const part=this.q('SELECT rowid AS rn,doc FROM tasks WHERE rowid>? ORDER BY rowid LIMIT 100').all(after)
     if(!part.length)break
     for(const row of part){
      const t=doc(row)
      update.run(card(t),t.expedited?3:t.priority||0,t.enqueued||0,t.id);after=row.rn
     }
    }
    this.db.exec(`CREATE INDEX t_cards ON tasks(batch,n,card);
     CREATE INDEX t_queue ON tasks(priority DESC,enqueued,n,id) WHERE state='queued';
     PRAGMA user_version=2;`)
   }
   this.set('release',version)
  })
  this.recover()
  this.log('app_start')
 }
 q(sql){let stmt=this.stmts.get(sql);if(!stmt){stmt=this.db.prepare(sql);this.stmts.set(sql,stmt)}return stmt}
 tx(fn){this.db.exec('BEGIN IMMEDIATE');try{const v=fn();this.db.exec('COMMIT');return v}catch(e){this.db.exec('ROLLBACK');throw e}}
 get(k,def){return doc(this.q('SELECT doc FROM settings WHERE key=?').get(k))??def}
 set(k,v){this.q('INSERT OR REPLACE INTO settings VALUES (?,?)').run(k,JSON.stringify(v))}
 log(category,fields={}){
  if(this.closed||!this.monitor&&['memory_engine','memory_parent'].includes(category))return
  const info={}
  for(const key of ['ms','status','bytes','n','active','count','steps','rss','queueMs','attempt','tokens']){
   if((key!=='rss'||this.monitor)&&Number.isFinite(fields[key]))info[key]=Math.round(fields[key])
  }
  if(/^[A-Z_0-9]{1,45}$/.test(fields.code||''))info.code=fields.code
  if(fields.task)info.ref=hash(String(fields.task)).slice(0,9)
  this.counter=(this.counter+1)%2400
  try{this.q('INSERT OR REPLACE INTO diagnostics VALUES(?,?,?,?)').run(this.counter,now(),/^[a-z][a-z_]{1,44}$/.test(category)?category:'other',JSON.stringify(info))}catch{}
 }
 diagnostic(limit=2400){
  const entries=this.q('SELECT stamp,category,fields FROM diagnostics ORDER BY stamp DESC,slot DESC LIMIT ?').all(clamp(limit,1,2400)).map(r=>({time:new Date(r.stamp).toISOString(),event:r.category,...parse(r.fields)}))
  return {version,platform:process.platform,arch:process.arch,node:process.versions.node,engine:this.engineName,entries}
 }
 inbox(){return this.q('SELECT doc FROM inbox WHERE open=1 ORDER BY stamp DESC LIMIT 15').all().map(doc)}
 incoming(source,input){
  const v={...input,id:uuid(),stamp:now()}
  this.q('INSERT INTO inbox VALUES(?,?,?,1,?)').run(v.id,source,v.stamp,JSON.stringify(v));this.emit('inbox',{id:v.id});return v.id
 }
 read(id){return this.q('UPDATE inbox SET open=0 WHERE id=?').run(id).changes}
 linked(source){
  const prefix='link:'+source+':'
  const rows=this.q('SELECT b.doc FROM settings s JOIN batches b ON b.id=json_extract(s.doc,\'$\') WHERE substr(s.key,1,?)=? AND s.key=?||b.id ORDER BY b.updated DESC LIMIT 40').all(prefix.length,prefix,prefix)
  return rows.map(x=>this.summary(doc(x)))
 }
 fromSession(source,asked){
  const b=asked?this.get('link:'+source+':'+asked,null):this.get('link:'+source,null)
  const current=b?this.batch(b,false):null
  if(asked||!current?.archived||!this.tree)return current
  // Keep the supervisor's implicit context in step with the visible batch.
  // Explicit references to archived results remain readable.
  if(!this.q('SELECT 1 FROM super_sessions WHERE sid=?').get(source))return current
  const live=this.q('SELECT b.doc FROM super_links l JOIN batches b ON b.id=l.batch WHERE l.sid=? AND b.archived=0 ORDER BY b.updated DESC LIMIT 1').get(source)
  return live?doc(live):null
 }
 batch(id,required=true){const b=doc(this.q('SELECT doc FROM batches WHERE id=?').get(id));if(required)check(b,'找不到这批任务。');return b}
 task(id){const t=doc(this.q('SELECT doc FROM tasks WHERE id=?').get(id));check(t,'找不到这项任务。');return t}
 items(id){return this.q('SELECT doc FROM tasks WHERE batch=? ORDER BY n').all(id).map(doc)}
 byState(state){return this.q('SELECT doc FROM tasks WHERE state=? ORDER BY rowid').all(state).map(doc)}
 workingCount(){return this.q("SELECT COUNT(*) n FROM tasks WHERE state IN ('queued','running')").get().n}
 overview(){
  const counts=Object.fromEntries(this.q("SELECT t.state,COUNT(*) n FROM tasks t JOIN batches b ON t.batch=b.id WHERE b.archived=0 AND t.state IN ('failed','verify','blocked','paused') GROUP BY t.state").all().map(r=>[r.state,r.n]))
  return {...counts,attention:(counts.failed||0)+(counts.blocked||0)+(counts.verify||0)}
 }
 attention(filter='issues',skip=0){
  const list=filter==='issues'?['verify','failed','blocked']:[filter]
  check(list.every(k=>['verify','failed','blocked','paused'].includes(k)),'不支持的筛选条件。')
  const params=list.map(()=>'?').join(','),offset=clamp(skip,0,500000)
  const rows=this.q(`SELECT t.doc,b.id AS batch,b.updated FROM tasks t JOIN batches b ON t.batch=b.id
    WHERE b.archived=0 AND t.state IN (${params})
    ORDER BY CASE t.state WHEN 'verify' THEN 1 WHEN 'blocked' THEN 2 ELSE 3 END, b.updated DESC,t.batch,t.n LIMIT 41 OFFSET ?`).all(...list,offset)
  const batches=new Map()
  return {rows:rows.slice(0,40).map(r=>{
   const t=doc(r)
   if(!batches.has(r.batch))batches.set(r.batch,this.batch(r.batch))
   const b=batches.get(r.batch)
   return {id:t.id,n:t.n,ref:t.ref,title:t.title,state:t.state,reason:t.lastError,note:cut(t.note||t.step,420),batch:r.batch,batchTitle:b.title,mode:b.mode,modelLabel:b.modelLabel,revision:t.revision}
  }),more:rows.length>40,overview:this.overview(),offset,filter}
 }
 modelInUse(id){
  return !!this.q("SELECT 1 ok FROM batches WHERE json_extract(doc,'$.model')=? OR json_extract(doc,'$.reviewer')=? OR json_extract(doc,'$.auditor')=? OR EXISTS (SELECT 1 FROM json_each(batches.doc,'$.room.seats') AS seat WHERE json_extract(seat.value,'$.model')=?) LIMIT 1").get(id,id,id,id)
 }
 uncertain(){
  return this.q("SELECT DISTINCT t.doc FROM tasks t JOIN receipts r ON r.task=t.id WHERE r.state IN ('started','unknown') AND t.state!='verify'").all().map(doc)
 }
 readyQueue(){
  return this.q("SELECT id,batch,priority FROM tasks INDEXED BY t_queue WHERE state='queued' ORDER BY priority DESC,enqueued,n").all()
 }
 counts(id){return Object.fromEntries(this.q('SELECT state,COUNT(*) AS n FROM tasks WHERE batch=? GROUP BY state').all(id).map(r=>[r.state,r.n]))}
 summary(b){return {id:b.id,title:b.title,created:b.created,updated:b.updated,mode:b.mode,modelLabel:b.modelLabel,archived:b.archived,counts:this.counts(b.id),total:b.total}}
 list(archived=false,limit=70,skip=0){
  return this.q('SELECT doc FROM batches WHERE archived=? ORDER BY updated DESC LIMIT ? OFFSET ?').all(archived?1:0,clamp(limit,1,100),Math.max(0,skip)).map(r=>this.summary(doc(r)))
 }
 cards(id){return this.q('SELECT card AS doc FROM tasks INDEXED BY t_cards WHERE batch=? ORDER BY n').all(id).map(doc)}
 detail(id){
  const b=this.batch(id)
  return {...b,briefState:this.get('brief-state:'+id,{}),hasBrief:!!this.q('SELECT 1 ok FROM settings WHERE key=?').get('brief:'+id),counts:this.counts(id),items:this.cards(id)}
 }
 putBatch(b){
  b.updated=now()
  this.q('INSERT INTO batches VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET updated=excluded.updated,archived=excluded.archived,doc=excluded.doc').run(b.id,b.updated,b.archived?1:0,JSON.stringify(b))
 }
 putTask(t){
  t.updated=now()
  this.q(`INSERT INTO tasks(id,batch,n,state,doc,card,priority,enqueued) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(id)
   DO UPDATE SET state=excluded.state,doc=excluded.doc,card=excluded.card,priority=excluded.priority,enqueued=excluded.enqueued`)
    .run(t.id,t.batch,t.n,t.state,JSON.stringify(t),card(t),t.expedited?3:t.priority||0,t.enqueued||0)
 }
 line(batch,task,kind,label,body=''){
  this.q('INSERT INTO timeline(batch,task,stamp,kind,label,body) VALUES (?,?,?,?,?,?)').run(batch,task||'',now(),kind,oneLine(label,140),cut(body,100000))
 }
 history(batch,task='',before=0,limit=50){
  return this.q('SELECT seq,stamp,kind,label,body,task FROM timeline WHERE batch=? AND task=? AND seq<? ORDER BY seq DESC LIMIT ?')
   .all(batch,task,Number(before)||Number.MAX_SAFE_INTEGER,clamp(limit,1,100)).reverse()
 }
 lastResult(t){
  return this.q("SELECT body FROM timeline WHERE task=? AND batch=? AND kind IN ('answer','consensus') ORDER BY seq DESC LIMIT 1").get(t.id,t.batch)?.body||''
 }
 receipt(t,description,identity){
  const id=uuid()
  this.q('INSERT INTO receipts VALUES (?,?,?,?,?,?,?)').run(id,t.batch,t.id,now(),'started',oneLine(description,350),hash(identity))
  return id
 }
 settle(id,state,proof){this.q('UPDATE receipts SET state=?,proof=? WHERE id=?').run(state,cut(proof,400),id)}
 receipts(tid){return this.q('SELECT id,stamp,state,description,proof FROM receipts WHERE task=? ORDER BY stamp DESC,rowid DESC LIMIT 80').all(tid)}
 doubtful(tid){return !!this.q("SELECT 1 FROM receipts WHERE task=? AND state IN ('started','unknown') LIMIT 1").get(tid)}
 reconcile(tid){this.q("UPDATE receipts SET state='user_checked' WHERE task=? AND state IN ('started','unknown')").run(tid)}
 drafts(){return this.get('draft-index',[])}
 openPlan(id){
  check(typeof id==='string'&&/^[0-9a-f]{24}$/.test(id)&&this.drafts().some(x=>x.id===id),'这份草稿已处理，请返回首页刷新。')
  const plan=this.get('draft:'+id,null)
  check(plan,'找不到草稿。')
  return plan
 }
 savePlan(input){
  check(input&&Array.isArray(input.rows)&&input.rows.length>0&&input.rows.length<=4000,'请核对计划内容。')
  check(cut(input.goal,12000),'请先填写完成标准。')
  const rows=input.rows.map((r,i)=>{
   check(r&&Array.isArray(r.after||[])&&(r.after||[]).every(n=>Number.isInteger(n)&&n>0&&n<=i),'前置关系无效。')
   check(typeof r.body==='string'&&typeof r.title==='string'&&r.body.length<=30000,'第 '+(i+1)+' 行内容过长，请先精简。')
   return {title:oneLine(r.title,150),body:r.body,ref:oneLine(r.ref,90),source:oneLine(r.source,100),priority:clamp(r.priority,0,2,0),
    use:!!r.use,duplicate:!!r.duplicate,info:cut(r.info,70),after:r.after||[]}
  })
  check(JSON.stringify(rows).length<3400000,'请精简材料后再保存。')
  return this.tx(()=>{
   const index=this.drafts()
   const old=input.planId?this.openPlan(input.planId):null
   check(old||index.length<12,'草稿箱已满，请先处理已有的 12 份草稿。')
   check(!old||old.planStamp===input.planStamp,'这份草稿已有更新，请重新打开。')
   const id=old?.planId||uuid(),stamp=uuid()
   const requestId=old?.requestId||input.requestId||''
   if(requestId&&!old){
    const row=this.q('SELECT doc FROM inbox WHERE id=? AND open=1').get(requestId)
    check(row&&doc(row).action==='preview'&&this.read(requestId),'原版会话的委派已经处理。')
   }
   const plan={planId:id,planStamp:stamp,requestId,goal:cut(input.goal,12000),title:oneLine(input.title||input.goal,65),rows,
    model:cut(input.model,60),reviewer:cut(input.reviewer,60),mode:input.mode==='discuss'?'discuss':'work',rounds:clamp(input.rounds,1,3,1)}
   if(old?.parentSid||input.parentSid)plan.parentSid=this.tree.parent(old?.parentSid||input.parentSid).sid
   if(plan.mode==='discuss'&&input.room)plan.room=roomSpec(input.room)
   const card={id,stamp,title:plan.title,n:rows.filter(r=>r.use).length,updated:now(),linked:!!requestId}
   this.set('draft:'+id,plan);this.set('draft-index',[card,...index.filter(t=>t.id!==id)])
   return card
  })
 }
 retirePlan(id,stamp,reopen=false){
  const old=this.openPlan(id)
  check(old.planStamp===stamp,'这份草稿已有更新，请重新打开。')
  this.set('draft-index',this.drafts().filter(t=>t.id!==id))
  this.q('DELETE FROM settings WHERE key=?').run('draft:'+id)
  if(reopen&&old.requestId)this.q('UPDATE inbox SET open=1 WHERE id=?').run(old.requestId)
  return true
 }
 create(b,tasks,requestId,source,once,planId,planStamp,parentSid){
  this.tx(()=>{
   if(planId){
    const plan=this.openPlan(planId)
    this.retirePlan(planId,planStamp)
    requestId=null
    if(plan.parentSid){
     check(!parentSid||parentSid===plan.parentSid,'草稿属于另一主会话，请重新打开。')
     parentSid=plan.parentSid
    }
    if(plan.requestId){
     source=this.q('SELECT source FROM inbox WHERE id=? AND open=0').get(plan.requestId)?.source
     check(source,'未找到关联会话。')
    }
   }
   if(requestId){
    const input=this.q('SELECT source FROM inbox WHERE id=? AND open=1').get(requestId)
    check(input&&this.read(requestId),'这条委派已处理，请检查现有批次。')
    source=input.source
   }
   this.putBatch(b)
   if(once){
    check(!this.get('accepted:'+once,null),'请求已受理，请查阅最近委派。')
    this.set('accepted:'+once,b.id)
   }
   if(source){this.set('link:'+source,b.id);this.set('link:'+source+':'+b.id,b.id)}
   if(this.tree){
    const linked=source&&this.q('SELECT sid FROM super_sessions WHERE sid=?').get(source)
    if(linked||parentSid){
     check(!source||source===parentSid||!parentSid,'请在发起委派的会话中核对。')
     this.tree.attach(linked?.sid||parentSid,b)
    }
   }
   this.line(b.id,null,'grant','已确认本批任务与授权',b.goal+'\n\n'+JSON.stringify({policy:b.policy,model:b.modelLabel,reviewer:b.reviewLabel,room:b.room,auditor:b.auditorLabel,auditFor:b.auditFor,autoBrief:b.autoBrief},null,2))
   for(const task of tasks)this.putTask(task)
  })
  this.log('batch_created',{count:tasks.length});this.change(b.id)
 }
 change(id,tid=''){
  if(this.closed)return
  if(!this.pending.has(id))this.pending.set(id,setTimeout(()=>this.flush(id),260))
  this.emit('change',{batch:id,task:tid})
 }
 flush(id){
  clearTimeout(this.pending.get(id));this.pending.delete(id)
  try{const file=this.progressFile(id);jsonFile(file,this.render(id,'progress'));return file}
  catch(e){this.log('progress_error',{code:e.code});this.emit('warning',{message:'进度文件写入失败，请检查磁盘空间或文件占用。'});return ''}
 }
 progressFile(id){return join(this.progress,id,'进度.md')}
 recover(){
  const ids=new Set()
  this.tx(()=>{
   const affected=new Map([...this.byState('running'),...this.byState('queued'),...this.uncertain()].map(t=>[t.id,t]))
   for(const t of affected.values()){
    t.state=this.doubtful(t.id)?'verify':'paused'
    t.note=t.state==='verify'?'上次退出前动作结果未知，请核对回执。':'已保留进度，请确认后继续。'
    t.revision++;this.putTask(t);this.line(t.batch,t.id,'state','重新打开',t.note);ids.add(t.batch)
   }
  })
  for(const id of ids)this.change(id)
  if(ids.size)this.log('recovered',{count:ids.size})
 }
 render(id,format='md'){
  const b=this.batch(id),rows=format==='progress'?this.cards(id):this.items(id),counts=this.counts(id)
  if(format==='csv'){
   const lines=[['序号','来源','原始编号','任务','指令','状态','核验依据','实际读取范围','复核','摘要','当前结论','备注'],...rows.map(t=>[t.n,t.source,t.ref,t.title,t.goal||b.goal,states[t.state],t.proof||'',(t.sources||[]).map(x=>x.path+' '+(x.location||'L')+x.start+'–'+x.end).join(' / '),t.reviewNote||'',t.summary,t.state==='done'?this.lastResult(t):'',t.note])]
   return '\uFEFF'+lines.map(row=>row.map(csvCell).join(',')).join('\r\n')+'\r\n'
  }
  const roll=ledger(this,b,rows)
  const result=['# '+esc(b.title),'','批次 '+id+'　·　更新于 '+lineTime(now()),'',esc(b.goal),'',Object.entries(counts).map(([k,v])=>states[k]+' '+v).join('　·　'),'',roll.text,'']
  if(b.room){
   result.push('## 讨论安排','',b.room.seats.length+' 席 · '+b.rounds+' 轮 · '+(b.room.style==='exchange'?'自由讨论':'每轮独立作答')+' · 由首席汇总','')
   for(const [i,seat] of b.room.seats.entries())result.push('- '+(i+1)+'　'+esc(seat.role)+' · '+esc(seat.label)+(seat.focus?'　'+esc(seat.focus):''))
   result.push('','每条发言标题记录实际使用的模型。','')
  }
  const review=roll.last
  const safeBody=str=>String(str||'').replaceAll('<','&lt;').replaceAll('![','!\\[')
  if(review){
   result.push('## '+(review.stale?'先前汇总（任务进度已变化）':'整批汇总'),'','模型 '+esc(review.modelLabel)+'　·　'+lineTime(review.finished),'',esc(review.question),'')
   if(review.shortened||review.compact)result.push('已按模型容量精简部分内容，请对照单项记录核验。','')
   if(review.invalid?.length||!review.refs?.length)result.push('引用序号需要核查，以下内容仅供参考。','')
   result.push(format==='progress'?esc(cut(review.answer,600)):safeBody(review.answer),'')
  }
  const pending=roll.rows.filter(t=>['failed','blocked','verify'].includes(t.state))
  if(pending.length)result.push('## 需要你处理','',...pending.map(t=>'- #'+t.n+' '+esc(t.title)+'　'+labelsFor(t)),'')
  function labelsFor(t){return states[t.state]+'　'+esc(t.text)}
  result.push('## 任务清单','','| 序号 | 来源与编号 | 任务 | 状态 | 最新结果或下一步 | 核验依据 |','|---|---|---|---|---|---|')
  for(const t of rows)result.push('| '+[t.n,[t.source,t.ref].join(' '),t.title,states[t.state],t.note||t.summary||t.step||'等待开始',t.proof||''].map(esc).join(' | ')+' |')
  if(format!=='progress'){
   for(const t of rows){
    result.push('','## '+t.n+'　'+esc(t.title),'','### 工作要求','',esc(t.goal||b.goal),'',esc(t.body))
    for(const x of t.sources||[])result.push('','- 实际读取　'+esc(x.path)+'　'+esc(x.location||'L')+x.start+'–'+x.end+'　读取时版本 '+x.digest.slice(0,16))
    const all=this.q('SELECT kind,label,body,stamp FROM timeline WHERE task=? AND batch=? ORDER BY seq').all(t.id,id)
    for(const m of all){
     if(!['answer','consensus','opinion','tool','request','failure','scope','note','decision','partial','audit','candidate','checkpoint'].includes(m.kind))continue
     result.push('','### '+esc(m.label)+' · '+lineTime(m.stamp),'',m.body.replaceAll('<','&lt;').replaceAll('![','!\\['))
    }
    for(const r of this.receipts(t.id))result.push('','- 执行回执　'+esc(r.description)+'　'+esc(r.state)+'　'+esc(r.proof))
   }
  }
  return result.join('\n')+'\n'
 }
 export(id,format,preview=null){
  check(['csv','md','diag'].includes(format),'不支持的导出格式。')
  if(format!=='diag')this.batch(id)
  const file=join(this.exports,format==='diag'?'诊断-'+now()+'.json':'委派-'+id+'-'+now()+'.'+format)
  jsonFile(file,format==='diag'?(preview||this.diagnostic()):this.render(id,format))
  return file
 }
 close(){
  if(this.closed)return
  for(const id of [...this.pending.keys()])this.flush(id)
  this.log('app_stop');this.closed=true
  this.db.exec('PRAGMA wal_checkpoint(TRUNCATE)');this.db.close()
 }
}
