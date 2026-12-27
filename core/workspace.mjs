import http from 'node:http'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {listenLoopback} from './loopback.mjs'
import {Store,states} from './store.mjs'
import {SessionTree} from './sessions.mjs'
import {Models} from './models.mjs'
import {engineProfile,checkEngine} from './contract.mjs'
import {findHistory} from './find.mjs'
import {pendingReply,replyToWaiting,compareBatch} from './followups.mjs'
import {Health} from './health.mjs'
import {Runner,commandPreview} from './runner.mjs'
import {UserError,check,version,root,modulesRoot,ensure,bytes,uuid,parse,cut,clamp,now,fault,oneLine} from './lib.mjs'
import {parseOffThread,delimited} from './imports.mjs'
import {permissions,presets,inspectSources} from './tools.mjs'

const mime={'.html':'text/html','.css':'text/css','.js':'text/javascript','.svg':'image/svg+xml'}
const staticFiles={'/':'web/index.html','/ui.css':'web/ui.css','/desktop.css':'web/desktop.css','/ui.js':'web/ui.js','/icons.js':'web/icons.js','/app.svg':'web/app.svg','/marked.js':'node_modules/marked/lib/marked.umd.js','/purify.js':'node_modules/dompurify/dist/purify.min.js'}
for(const file of ['intake','plans','find','discussion','authorize','tasks','attention','followups','report','health','settings','desktop','integration','start'])staticFiles['/'+file+'.js']='web/'+file+'.js'
for(const file of ['sky.html','sky.css','sky.js'])staticFiles['/'+file]='web/'+file
const skyOps=new Set(['state','buffer','clear','voice','windows','capture','locate','point','send','confirm','finish','stop','revise','probe'])
const htmlCsp="default-src 'none'; connect-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; object-src 'none'"
const sendJson=(res,value,status=200)=>{
 if(res.destroyed||res.headersSent)return
 res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'})
 res.end(JSON.stringify(value))
}
const noHost=()=>{}
export class Workspace{
 constructor(data,{notify=noHost,probe=false,engine,desktop,engineLabel='local'}={}){
  if(typeof engine!=='function')throw new TypeError('需要一个工作台引擎工厂。')
  this.engineLabel=engineLabel
  this.data=ensure(data);this.notify=notify;this.probe=probe
  this.key=uuid()+uuid();this.clients=new Set();this.starting=false;this.changing=false;this.countTimer=null
  this.store=new Store(data,(event,payload)=>this.broadcast(event,payload),engineLabel)
  this.tree=new SessionTree(this.store)
  this.health=new Health(this.store)
  this.historyPolicy=this.store.get('history-policy',{windowed:true,trim:true})
  this.store.monitor=this.health.enabled
  this.log=(a,b)=>this.store.log(a,b)
  if(['prepare','cached','upgrade'].includes(process.env.PH_BOOT_KIND))this.log('bootstrap_'+process.env.PH_BOOT_KIND,{ms:Number(process.env.PH_BOOT_MS)})
  this.models=new Models(data,this.log)
  this.skyKey=''
  this.desktop=desktop?.({store:this.store,models:this.models,event:(a,b)=>this.broadcast(a,b),notify:p=>{
   // Separate, short-lived capability. Never expose the panel key or API to the floating window.
   if(p.event==='desktop'){
    if(!p.dock)this.skyKey=''
    else if(!this.skyKey&&this.origin){
     this.skyKey=uuid()+uuid()
     this.notify({event:'sky',url:this.origin+'/sky.html#'+this.skyKey})
    }
   }
   this.notify(p)
  },counts:()=>this.counts()})
  this.host=checkEngine(engine({data,log:this.log,probe,onTool:(input,sid)=>this.fromChat(input,sid),onFallback:(token,from)=>this.models.switches.claim(token,from)}))
  this.runner=new Runner(this.store,this.host,this.models)
  this.host.on('activity',()=>{this.counts();this.checkPressure()})
  this.models.activity=()=>this.counts()
  this.models.findCall=id=>this.host.calls.get(id)
  this.routeAlerts=new Map()
  this.models.routeEvent=(m,alt,call)=>{
   const route=m.id+'-'+(alt?.id||'none')
   if(this.routeAlerts.get(route)>now())return
   this.routeAlerts.set(route,now()+60000)
   const message=alt?m.label+' 额度用尽，已转给 '+alt.label:m.label+' 额度用尽，没有可用的备用模型'
   this.broadcast('modelRoute',{message,switched:!!alt})
   this.notify({event:'modelRoute',message})
  }
  this.host.on('ready',url=>{notify({event:'engineWeb',url});this.broadcast('status',{ready:true})})
  this.host.on('exit',planned=>{if(!planned&&!this.closing){notify({event:'engineError',message:'会话服务已停止，可从设置重新启动。'});this.broadcast('status',{ready:false})}})
  this.previews=new Map()
  this.reminders=!!this.store.get('desktop-reminders',false)
  this.pendingNotices=new Set()
  this.lastNotice=0
 }
 fromChat(input,sid){
  if(['desktop_preview','desktop_status'].includes(input?.action)){
   check(this.desktop,'当前引擎没有连接桌面助手。')
   return this.desktop.fromChat(input,sid)
  }
  return this.runner.fromChat(input,sid)
 }
 // Do not pass any task IDs, paths, numbers, titles or model text to Windows notifications.
 milestone(kind){
  if(!this.reminders||this.closing||!['attention','done'].includes(kind))return
  this.pendingNotices.add(kind)
  if(this.reminderTimer)return
  this.reminderTimer=setTimeout(()=>{
   this.reminderTimer=null
   const done=this.pendingNotices.has('done')
   const attention=this.pendingNotices.has('attention')&&this.store.overview().attention>0
   this.pendingNotices.clear()
   if(!this.reminders||this.closing||!done&&!attention)return
   this.lastNotice=now()
   this.notify({event:'reminder',done,attention})
  },Math.max(1800,this.lastNotice+45000-now()))
  this.reminderTimer.unref()
 }
 broadcast(event,data={}){
  if(event==='milestone'){this.milestone(data.kind);return}
  const str=JSON.stringify({event,...data})+'\n'
  for(const c of this.clients){if(c.destroyed||c.writableLength>600000){this.clients.delete(c);c.end()}else c.write(str)}
  if(event==='inbox'){this.notify({event:'openPanel'});this.counts()}
  if(event==='change'&&!this.countTimer)this.countTimer=setTimeout(()=>{this.countTimer=null;this.counts()},150)
 }
 counts(){
  if(this.closing)return
  const s=this.store
  if(this.lastPressure)this.checkPressure()
  this.notify({event:'counts',active:Math.max(this.runner.activeCount()+this.host.front,this.models.active)+(this.desktop?.live?1:0),chat:this.host.front,attention:s.overview().attention+s.inbox().length})
 }
 checkPressure(){
  if(this.closing)return
  const before=this.lastPressure,next=this.runner.capacity()
  if(next.pressure!=='normal')this.desktop?.trim()
  if(before?.effective===next.effective&&before.pressure===next.pressure&&before.rateLimited===next.rateLimited&&before.limit===next.limit){
   if(before.active!==next.active){this.lastPressure=next;this.broadcast('capacity',{value:next})}
   return
  }
  this.lastPressure=next
  this.log('queue_capacity',{n:next.effective,active:next.active,code:next.rateLimited?'RATE_LIMIT':next.pressure.toUpperCase()})
  this.broadcast('capacity',{value:next})
  this.notify({event:'pressure',level:next.pressure})
  if(!before||next.effective>before.effective)this.runner.schedule()
 }
 monitorStatus(){
  this.notify({event:'monitor',enabled:this.health.enabled,...this.historyPolicy})
 }
 mark(code){
  const row=this.health.mark(code)
  this.notify({event:'marked',enabled:this.health.enabled})
  this.broadcast('marked',row)
  return row
 }
 nativeSample(text){
  if(text.length>700||this.closing)return
  const sample=this.health.record(parse(text,null),this.runner.capacity(),this.host.front)
  if(sample)this.broadcast('memory',{sample})
 }
 async start(){
  this.server=http.createServer((req,res)=>this.serve(req,res).catch(e=>{
   const f=fault(e);this.log('request_error',{code:f.code})
   if(this.probe&&!(e instanceof UserError))console.error('panel',e.stack)
   sendJson(res,{ok:false,error:f},e.status||400)
  }))
  this.server.requestTimeout=25000;this.server.headersTimeout=12000
  await listenLoopback(this.server,this.log)
  this.origin='http://127.0.0.1:'+this.server.address().port
  await this.models.start()
  this.panelUrl=this.origin+'/#'+this.key
  this.notify({event:'panel',url:this.panelUrl})
  this.counts()
  this.beat=setInterval(()=>this.broadcast('ping'),16000)
  this.monitorStatus()
  this.desktop?.publish()
  this.checkPressure()
  this.pressureTimer=setInterval(()=>this.checkPressure(),5000)
  this.samples=setInterval(()=>this.log('memory_parent',{rss:process.memoryUsage().rss}),120000)
  await this.restart()
 }
 async restart(){
  check(!this.closing&&!this.starting,'原版服务正在启动。')
  check(!this.host.front&&!this.models.active&&!this.host.calls.size&&!this.runner.activeCount(),'还有正在执行的任务，请先暂停或等它们完成。')
  this.starting=true
  this.broadcast('status',{ready:false})
  try{
   await this.host.stop()
   if(!this.closing)await this.host.start(this.models.rows.map(engineProfile),this.models.url,this.models.key)
  }catch(e){
   this.log('host_issue',{code:e.code})
   if(!this.closing){this.notify({event:'engineError',message:fault(e).message});this.broadcast('warning',{message:fault(e).message})}
  }finally{this.starting=false;this.broadcast('status',{ready:this.host.ready})}
 }
 async serve(req,res){
  res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Content-Security-Policy',htmlCsp)
  res.setHeader('Referrer-Policy','no-referrer');res.setHeader('Cache-Control','no-store');res.setHeader('X-Frame-Options','DENY')
  check(req.headers.host===new URL(this.origin).host&&(!req.headers.origin||req.headers.origin===this.origin),'访问来源不匹配。','ORIGIN',403)
  const u=new URL(req.url,this.origin)
  if(req.method==='GET'&&Object.hasOwn(staticFiles,u.pathname)){
   const rel=staticFiles[u.pathname],file=join(rel.startsWith('node_modules')?modulesRoot:root,rel)
   const body=readFileSync(file);res.writeHead(200,{'Content-Type':(mime[rel.slice(rel.lastIndexOf('.'))]||'text/plain')+'; charset=utf-8'});res.end(body);return
  }
  if(u.pathname==='/sky'&&req.method==='POST'){
   const authorized=()=>!this.closing&&this.desktop?.dock&&this.skyKey&&req.headers['x-sky']===this.skyKey
   check(authorized(),'请重新唤起桌面助手。','AUTH',403)
   const p=parse((await bytes(req,48000)).toString('utf8'),null)
   check(authorized()&&skyOps.has(p?.cmd),'本次请求不可用。','AUTH',403)
   const value=await this.action({...p,op:'desktop'})
   if(p.cmd==='state'){
    const {progress,ledger,...view}=value
    sendJson(res,{ok:true,value:view})
   }else sendJson(res,{ok:true,value})
   return
  }
  check(req.headers['x-panel']===this.key,'请从独立窗口打开面板。','AUTH',403)
  if(req.method==='GET'&&u.pathname==='/events'){
   res.writeHead(200,{'Content-Type':'application/x-ndjson; charset=utf-8','Cache-Control':'no-store','Connection':'keep-alive'})
   res.write('{"event":"connected"}\n');this.clients.add(res);res.on('close',()=>this.clients.delete(res));return
  }
  check(req.method==='POST'&&!this.closing,'面板已关闭。','INACTIVE',405)
  if(u.pathname==='/import'){
   const raw=await bytes(req,12*1024*1024)
   const value=await parseOffThread(raw,cut(u.searchParams.get('name'),400),clamp(u.searchParams.get('index'),0,500))
   check(value.rows.length||value.sheets?.length>1,'表格中没有可导入的内容。')
   sendJson(res,{ok:true,value});return
  }
  check(u.pathname==='/api','未知操作。')
  const p=parse((await bytes(req,8*1024*1024)).toString('utf8'),null)
  check(p&&typeof p.op==='string','请求内容不完整。')
  const ctl=new AbortController();res.on('close',()=>{if(!res.writableFinished)ctl.abort()})
  const start=now()
  const value=await this.action(p,ctl.signal)
  if(now()-start>900)this.log('panel_latency',{ms:now()-start})
  sendJson(res,{ok:true,value})
 }
 async action(p,signal=new AbortController().signal){
  const s=this.store,run=this.runner
  switch(p.op){
   case 'sessionTree':return this.tree.query(p)
   case 'deskInfo':{
    check(this.desktop,'请在 Windows 独立窗口中使用。')
    const {rev,dock,live,targets,lastVision,hasProgress,progress,note,stage}=this.desktop.view(false)
    const success=stage==='draft'&&note?.startsWith('随机测试图')
    return {rev,open:dock,live,targets,lastVision,hasProgress,progress,success,
     testMessage:success||stage==='error'?note:''}
   }
   case 'desktop':{
    check(this.desktop&&(!this.changing||['state','stop','clear'].includes(p.cmd)),'桌面组件不可用或设置正在更新。')
    return this.desktop.handle(p)
   }
   case 'routeModel':{
    const models=this.models.link(p.source,p.target,p.confirmed)
    this.routeAlerts.clear()
    return {models}
   }
   case 'reminders':{
    this.reminders=p.enabled===true
    s.set('desktop-reminders',this.reminders)
    if(!this.reminders){this.pendingNotices.clear();clearTimeout(this.reminderTimer);this.reminderTimer=null}
    return this.reminders
   }
   case 'boot':return {version,desktop:!!this.desktop,engineName:this.engineLabel,states,presets,reminders:this.reminders,models:this.models.list(),ready:this.host.ready,starting:this.starting,capacity:run.capacity(),overview:s.overview(),inbox:s.inbox(),drafts:s.drafts(),templates:s.get('templates',[]),data:this.data,historyPolicy:this.historyPolicy,monitor:this.health.enabled,memory:this.health.rows('memory',1)[0]||null}
   case 'findHistory':return findHistory(this.data,p,signal)
   case 'savePlan':return s.savePlan(p.plan)
   case 'openPlan':return s.openPlan(p.id)
   case 'discardPlan':return s.tx(()=>s.retirePlan(p.id,p.stamp,true))
   case 'list':return {rows:s.list(p.archived,50,clamp(p.skip,0,500000)),capacity:run.capacity(),overview:s.overview(),inbox:s.inbox()}
   case 'summary':return run.reports.info(String(p.id))
   case 'summarize':{
    check(this.host.ready&&p.confirmed===true,'请先连接模型并确认汇总范围。')
    return run.reports.submit(String(p.id),{numbers:p.numbers,question:p.question,signature:p.signature})
   }
   case 'stopSummary':return run.reports.cancel(String(p.id))
   case 'attention':return s.attention(p.filter,p.skip)
   case 'detail':return s.detail(String(p.id))
   case 'pendingReply':return pendingReply(s,p.id,p.numbers)
   case 'replyToWaiting':return replyToWaiting(run,p)
   case 'compareBatch':return compareBatch(s,p.id,p.numbers,signal)
   case 'inspectSources':{
    const t=s.task(String(p.id)),b=s.batch(t.batch)
    check(t.revision===p.revision,'任务已有变化，请刷新后重新比对。')
    return inspectSources(b,t,()=>s.task(t.id))
   }
   case 'task':{
    const t=s.task(String(p.id)),b=s.batch(t.batch)
    const {checkpoint,...record}=t
    return {...record,pendingReview:!!checkpoint,policy:permissions(b,t),goal:t.goal||b.goal,receipts:s.receipts(t.id),messages:s.history(t.batch,t.id,p.before)}
   }
   case 'events':return s.history(s.batch(p.id).id,'',p.before)
   case 'parse':return {rows:delimited(String(p.text||''),p.mode)}
   case 'plan':{
    check(cut(p.goal),'请先写下目标。')
    return run.engine.plan(p.goal,this.models.get(p.model),signal)
   }
   case 'create':{
    const tag=cut(p.once,70)
    check(/^[a-zA-Z0-9-]{12,70}$/.test(tag),'请重新打开确认页面。')
    const prior=s.get('accepted:'+tag,null)
    if(prior)return prior
    return run.create({...p,once:tag})
   }
   case 'adjust':return run.update(p.id,p.numbers,p.action,p)
   case 'applyCommand':return run.applyCommand(p.id,p.text,p.version,p.requestId)
   case 'command':return commandPreview(p.text,s.items(s.batch(p.id).id))
   case 'archive':run.archive(p.id,p.value);return true
   case 'dismiss':s.read(p.id);this.counts();this.broadcast('inbox-read');return true
   case 'template':{
    const title=oneLine(p.title,45),goal=cut(p.goal,12000)
    check(title&&goal,'请先写下名称和工作要求。')
    const templates=[{title,goal},...s.get('templates',[]).filter(t=>t.title!==title)].slice(0,25)
    s.set('templates',templates);return templates
   }
   case 'forgetTemplate':{
    const templates=s.get('templates',[]).filter(t=>t.title!==p.title)
    s.set('templates',templates);return templates
   }
   case 'capacity':s.set('concurrency',clamp(p.limit,1,6,2));run.schedule();this.checkPressure();return run.capacity()
   case 'historyPolicy':{
    check(typeof p.windowed==='boolean'&&typeof p.trim==='boolean','请选择历史显示和缓存选项。')
    this.historyPolicy={windowed:p.windowed,trim:p.trim}
    this.store.set('history-policy',this.historyPolicy)
    this.monitorStatus()
    return this.historyPolicy
   }
   case 'monitor':this.health.set(p.enabled);s.monitor=this.health.enabled;this.monitorStatus();return this.health.enabled
   case 'mark':return this.mark(p.code)
   case 'memoryNow':this.notify({event:'memoryNow'});return this.health.enabled
   case 'toolCheck':{
    check(p.confirmed===true&&this.host.ready,'请确认对已保存模型做两次测试调用。')
    return run.engine.probe(this.models.get(p.id),signal)
   }
   case 'checkModel':return this.models.test(p.model)
   case 'saveModel':case 'removeModel':{
    check(!this.desktop?.locked,'请先核对或接管当前桌面请求。')
    check(!this.starting&&!this.changing&&!this.host.front&&!this.models.active&&!this.host.calls.size&&!run.activeCount(),'原版会话或委派仍在工作。请等当前回答结束并暂停正在执行的委派。')
    check(p.confirm,'更新模型配置将重载原版窗口。请确认没有正在回答的对话。')
    this.changing=true
    try{
     const id=p.model?.id||p.id
     if(id&&p.op==='removeModel')check(!s.byState('paused').concat(s.byState('queued'),s.byState('blocked'),s.byState('verify'),s.byState('failed')).some(t=>{const b=s.batch(t.batch);return b.model===id||b.reviewer===id||b.auditor===id||b.room?.seats.some(x=>x.model===id)}),'这个模型还有待接续的任务，请先处理任务。')
     if(p.op==='saveModel')this.models.save(p.model,id&&s.modelInUse(id));else this.models.remove(p.id)
     this.log('settings_saved')
     await this.restart()
     return {models:this.models.list(),ready:this.host.ready}
    }finally{this.changing=false}
   }
   case 'restart':await this.restart();return this.host.ready
   case 'diagnostic':{
    const v=this.health.snapshot(s.diagnostic(p.limit||2400),p.mark),key=uuid()
    this.previews.set(key,v)
    if(this.previews.size>3)this.previews.delete(this.previews.keys().next().value)
    return {...v,preview:key}
   }
   case 'progress':{
    const id=s.batch(p.id).id
    const file=s.flush(id);check(file,'进度暂时无法保存。')
    return {file}
   }
   case 'export':{
    const preview=p.format==='diag'&&p.preview?this.previews.get(p.preview):null
    if(p.preview)check(preview,'诊断快照已更新，请刷新再导出。')
    return {file:s.export(p.id,p.format,preview)}
   }
   default:throw new UserError('未知操作。')
  }
 }
 async close(){
  if(this.closing)return
  this.closing=true;this.desktop?.close();clearTimeout(this.reminderTimer);clearInterval(this.beat);clearInterval(this.samples);clearInterval(this.pressureTimer)
  for(const c of this.clients)c.end()
  this.server.closeAllConnections();this.server.close()
  await this.runner.stop()
  clearTimeout(this.countTimer)
  await this.host.stop();this.models.stop();this.store.close()
 }
}
