import {join} from 'node:path'
import {spawnSync} from 'node:child_process'
import {createServer} from 'node:http'
import {listenLoopback,httpPort} from './loopback.mjs'
import {Readable} from 'node:stream'
import {pipeline} from 'node:stream/promises'
import {check,bytes,cut,oneLine,uuid,clamp,readJson,jsonFile,UserError,safeEnv,parse,now} from './lib.mjs'
import {example} from './offline.mjs'
import {compatible,inspectResponse,switchWindow,ProtocolSwitch} from './quota.mjs'

// Only the parent process holds real credentials. The original UI receives a disposable relay credential.
function protect(data,opening=false){
 if(!data)return ''
 const run=opening?'Unprotect':'Protect'
 const script="try{Add-Type -AssemblyName System.Security; $v=[Convert]::FromBase64String([Console]::In.ReadToEnd()); $r=[Security.Cryptography.ProtectedData]::"+run+"($v,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser);[Console]::Out.Write([Convert]::ToBase64String($r))}catch{exit 3}"
 const p=spawnSync(join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe'),['-NonInteractive','-NoLogo','-NoProfile','-Command',script],
 {input:opening?data:Buffer.from(data,'utf8').toString('base64'),windowsHide:true,encoding:'utf8',timeout:15000,env:safeEnv()})
 check(p.status===0&&p.stdout?.trim(),'无法使用当前 Windows 账号保护或读取密钥，请重新录入。','KEY_STORAGE')
 return opening?Buffer.from(p.stdout.trim(),'base64').toString('utf8'):p.stdout.trim()
}
export function endpoint(value,protocol){
 let u
 try{u=new URL(value)}catch{throw new UserError('请填写带 http 或 https 的完整模型服务地址。')}
 check(/^https?:$/.test(u.protocol)&&!u.username&&!u.password&&!u.search&&!u.hash,'服务地址不应含用户名、密码、查询参数或锚点。')
 check(!u.port||httpPort(Number(u.port)),'此端口受标准网页请求限制，请向管理员确认可用的 HTTP 或 HTTPS 模型地址。','MODEL_PORT')
 let p=u.pathname.replace(/\/+$/,'')
 if(!p)p='/v1'
 const suffix=protocol==='anthropic'?'/messages':'/chat/completions'
 if(!p.endsWith(suffix)){
  check(!/\/(messages|chat\/completions|responses)$/.test(p),'模型协议与接口地址不匹配。')
  if(protocol==='anthropic'&&!p.endsWith('/v1'))p+='/v1'
  p+=suffix
 }
 u.pathname=p
 return u.href
}
function normalize(p,old){
 check(['openai','anthropic'].includes(p.protocol),'请选择正确的协议')
 const url=endpoint(cut(p.endpoint,1500),p.protocol)
 const model=cut(p.model,130)
 check(model&&!/[\x00-\x20]/.test(model),'请填写模型 ID，不能有空格或换行')
 const secret=cut(p.secret,8100)
 check(!/[\x00-\x1f]/.test(secret),'密钥格式无效')
 const same=old&&old.endpoint===url&&old.protocol===p.protocol
 if(!same&&old?.sealed&&!secret&&!p.clearSecret)throw new UserError('地址或协议已改变。请重新输入密钥或选择清空密钥，避免凭据发到另一台服务器。')
 const ctx=clamp(p.context,4096,1048576,65536)
 return {id:old?.id||uuid().slice(0,12),label:oneLine(p.label,50)||model,endpoint:url,protocol:p.protocol,model,
  sealed:secret?protect(secret):p.clearSecret?'':same?old?.sealed||'':'',reasoning:!!p.reasoning,
  timeout:clamp(p.timeout,15,1800,180),context:ctx,maxTokens:clamp(p.maxTokens,256,Math.min(ctx-1024,65536),4096)}
}
function modelResponse(res,status,message){
 if(res.headersSent){res.end();return}
 res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify({type:'error',error:{type:'internal_model_error',message}}))
}
function exampleChat(body,res){
 const response='这是离线演示，当前没有连接公司模型。点击左侧 Super Agent 旁的 ＋，选择「委派工作」可试用离线样例。到「更多 → 设置 → 模型」接入 GLM、DeepSeek 等内网模型。'
 const chunk=(delta,finish_reason=null)=>'data: '+JSON.stringify({id:'chatcmpl-'+uuid(),model:body.model,object:'chat.completion.chunk',created:Math.floor(Date.now()/1000),choices:[{index:0,delta,finish_reason}]})+'\n\n'
 if(body.stream===false){res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify({choices:[{message:{role:'assistant',content:response},finish_reason:'stop'}]}));return}
 res.writeHead(200,{'Content-Type':'text/event-stream'});res.end(chunk({role:'assistant',content:''})+chunk({content:response})+chunk({},'stop')+'data: [DONE]\n\n')
}
export class Models{
 constructor(data,log=()=>{}){
  this.file=join(data,'settings','models.json');this.rows=readJson(this.file,[])
  this.log=log;this.key=uuid()+uuid();this.plain=new Map();this.pressure=new Map();this.active=0;this.activity=()=>{}
  this.findCall=null;this.routeEvent=()=>{}
  this.switches=new ProtocolSwitch(id=>this.get(id))
 }
 get(id){return this.rows.find(r=>r.id===id)}
 list(){return this.rows.map(({sealed,...m})=>({...m,hasKey:!!sealed}))}
 link(source,target,confirmed){
  const m=this.get(source),alt=this.get(target)
  check(m&&typeof target==='string','请先选择已保存的模型。')
  if(target){
   check(confirmed===true,'需要确认允许把请求材料发送给备用模型。')
   check(compatible(m,alt),'备用模型需要足够的上下文和回复容量，并支持主模型的推理设置。')
  }
  const rows=this.rows.map(r=>r.id===source?{...r,fallback:target}:r)
  jsonFile(this.file,rows);this.rows=rows;this.pressure.delete(source);this.switches.clear(source)
  this.log('routing_updated',{n:target?1:0})
  return this.list()
 }
 prepared(p){return normalize(p,this.get(p.id))}
 save(p,referenced=false){
  const v=this.prepared(p),old=this.get(v.id)
  if(referenced&&old)check(old.protocol===v.protocol&&old.endpoint===v.endpoint&&old.model===v.model,'这份配置已用于委派。更换模型或地址请新增配置，避免旧任务被送到其他服务。原配置可更新密钥和容量。','MODEL_CHANGED')
  const unchanged=old&&old.protocol===v.protocol&&old.endpoint===v.endpoint&&old.model===v.model
  for(const r of this.rows)if(r.fallback===v.id)check(unchanged&&compatible(r,v),'其他配置正使用此备用模型。请先解除对应的额度切换。')
  if(old?.fallback){
   check(unchanged&&compatible(v,this.get(old.fallback)),'此修改会改变备用授权或超出备用模型能力。请先解除额度切换。')
   v.fallback=old.fallback
  }
  this.pressure.delete(v.id);this.switches.clear(v.id)
  const all=this.rows.filter(r=>r.id!==v.id)
  check(all.length<12,'每个用户最多保存 12 个模型配置')
  check(!all.some(r=>r.label===v.label),'模型显示名已使用，请换一个名称。')
  const ix=this.rows.findIndex(r=>r.id===v.id)
  all.splice(p.primary?0:ix<0?all.length:ix,0,v)
  jsonFile(this.file,all);this.rows=all;this.plain.delete(v.id)
  return v.id
 }
 remove(id){
  check(!this.rows.some(r=>r.fallback===id),'此模型仍是其他配置的备用模型，请先解除对应的额度切换。')
  this.pressure.delete(id);this.switches.clear(id)
  const next=this.rows.filter(r=>r.id!==id);jsonFile(this.file,next);this.rows=next;this.plain.delete(id)
 }
 request(m,body,signal,transient=false){
  let key=''
  if(m.sealed){
   key=transient?protect(m.sealed,true):this.plain.get(m.id)??protect(m.sealed,true)
   if(!transient)this.plain.set(m.id,key)
  }
  const anthropic=m.protocol==='anthropic'
  const headers={'content-type':'application/json','accept':body.stream?'text/event-stream':'application/json'}
  if(anthropic)headers['anthropic-version']='2023-06-01'
  if(key){
   if(anthropic)headers['x-api-key']=key
   else headers.authorization='Bearer '+key
  }
  return fetch(m.endpoint,{method:'POST',headers,redirect:'error',body:JSON.stringify({...body,model:m.model}),signal})
 }
 async test(p){
  const m=this.prepared(p),start=now()
  const aborter=new AbortController(),timer=setTimeout(()=>aborter.abort(),Math.min(m.timeout*1000,60000))
  try{
   const r=await this.request(m,{messages:[{role:'user',content:'请只回复 OK'}],max_tokens:128,stream:true},aborter.signal,true)
   check(r.ok,'模型服务返回 HTTP '+r.status+'，请检查接口地址、密钥和模型 ID。','TEST_HTTP')
   let partial=''
   for await(const s of r.body){
    partial+=Buffer.from(s).toString('utf8')
    if(m.protocol==='anthropic'?/"(?:message_start|content_block_start|content_block_delta)"/.test(partial):/"choices"\s*:/.test(partial)){
     check(/^data:/m.test(partial),'服务能连接，但未按所需协议返回流式数据。请确认该接口支持流式对话。','STREAM_UNAVAILABLE')
     return {ms:now()-start,stream:true}
    }
    if(partial.length>64000)break
   }
   throw new UserError('服务已响应，但未识别到所选协议的模型输出。','TEST_REPLY')
  }catch(e){if(e instanceof UserError)throw e
   throw new UserError(aborter.signal.aborted?'连接测试超时。':'未能连接，请检查内网、证书和完整接口地址。','TEST_CONNECTION')
  }finally{clearTimeout(timer);aborter.abort()}
 }
 async start(){
  const server=this.server=createServer((req,res)=>this.relay(req,res).catch(()=>modelResponse(res,500,'Local model relay failed')))
  await listenLoopback(server,this.log)
  this.url='http://127.0.0.1:'+server.address().port
 }
 stop(){this.server?.closeAllConnections();this.server?.close();this.plain.clear();this.switches.clear()}
 async route(m,b,signal,call,token,previous=null){
  // Read the user's grant again at the point of use. A fallback never follows a second link.
  const alt=()=>{const x=this.get(this.get(m.id)?.fallback);return !previous&&compatible(m,x)&&!call?.probe?x:null}
  let switched=!!previous,target=m
  const switchTo=backup=>{
   signal.throwIfAborted();switched=true;target=backup
   if(call){call.routed=backup.id;call.quota=false;call.rejected=0}
   this.log('quota_switch',{status:402})
   this.routeEvent(previous||m,backup,call)
  }
  const viaEngine=backup=>{
   if(call)call.quota=true
   if(!this.switches.offer(token,m,backup,call))this.routeEvent(m,null,call)
   return {quota:true}
  }
  if(previous)switchTo(m)
  else if(alt()&&this.pressure.get(m.id)>now()){
   const backup=alt()
   if(backup.protocol!==m.protocol){
    if(token)return viaEngine(backup)
   }else switchTo(backup)
  }
  while(true){
   signal.throwIfAborted()
   const r=await this.request(target,b,signal)
   const x=await inspectResponse(r,b.stream)
   if(!x.quota){
    if(!r.ok&&call)call.rejected=r.status
    return {...x,r}
   }
   this.log('quota_exhausted',{status:r.status,n:switched?1:0})
   const backup=switched?null:alt()
   if(!backup){
    if(call)call.quota=true
    this.routeEvent(target,null,call)
    return {quota:true}
   }
   this.pressure.set(m.id,now()+switchWindow)
   if(backup.protocol!==m.protocol)return viaEngine(backup)
   switchTo(backup)
  }
 }
 async relay(req,res){
  const match=req.url.match(/^\/([a-z0-9]{4,16})\/v1\/(chat\/completions|messages)(?:\?.*)?$/)
  if(!match||req.method!=='POST'||req.headers.origin||!(req.headers.authorization==='Bearer '+this.key||req.headers['x-api-key']===this.key))return modelResponse(res,403,'Access denied')
  const id=match[1],m=this.get(id)??(id==='demo'?example:null)
  if(!m||match[2]!== (m.protocol==='openai'?'chat/completions':'messages'))return modelResponse(res,404,'Unknown model')
  const ac=new AbortController(),start=now(),timer=setTimeout(()=>ac.abort(),(m.timeout||180)*1000)
  res.on('close',()=>{if(!res.writableFinished)ac.abort()})
  this.active++;this.activity()
  let stage='gateway_error',status=0,code
  try{
   const b=JSON.parse((await bytes(req,32*1024*1024)).toString('utf8'))
   if(id==='demo'){stage='demo';return exampleChat(b,res)}
   // A nested upstream preset may still advertise tools whose providers are disabled.
   if(Array.isArray(b.tools)){
    b.tools=b.tools.filter(t=>!['web_fetch','web_search'].includes(t?.function?.name||t?.name))
    if(!b.tools.length){delete b.tools;delete b.tool_choice;delete b.parallel_tool_calls}
   }
   if(m.protocol==='openai'){delete b.store;if(b.max_completion_tokens&&!b.max_tokens){b.max_tokens=b.max_completion_tokens;delete b.max_completion_tokens}}
   const stamp=req.headers['x-wb-call']
   const call=typeof stamp==='string'?this.findCall?.(stamp):null
   const continuation=req.headers['x-wb-resume']
   const previous=continuation?this.switches.use(continuation,id,call):null
   if(continuation&&!previous)return modelResponse(res,409,'Expired model selection')
   if(stamp&&this.findCall&&(!call||call.model!==(previous?.id||id)))return modelResponse(res,409,'Inactive model request')
   const {quota,body,r}=await this.route(m,b,ac.signal,call,req.headers['x-wb-stream'],previous)
   if(quota){
    status=402;stage='gateway_quota'
    return modelResponse(res,402,'额度已用尽，没有可用的已授权备用模型。请检查模型与设置。')
   }
   status=r.status
   if(!r.ok)return modelResponse(res,status,'Model gateway HTTP '+status)
   const type=r.headers.get('content-type')||''
   if(!body||(!/event-stream|json|octet-stream|text\/plain/i.test(type)&&type)){
    await body?.cancel().catch(()=>{});return modelResponse(res,502,'Unexpected model response')
   }
   this.log('model_headers',{ms:now()-start,status})
   if(call)call.committed=true
   res.writeHead(200,{'Content-Type':type||'text/event-stream','Cache-Control':'no-store'})
   await pipeline(Readable.fromWeb(body),res)
   stage='gateway_ok'
  }catch(error){
   // Keep only a fixed category. Never copy the network error, URL, prompt or host name.
   const cause=error?.cause?.code||error?.code
   if(error?.cause?.message==='bad port')code='MODEL_PORT'
   else if(['ECONNREFUSED','ECONNRESET','ETIMEDOUT','ENOTFOUND','EAI_AGAIN','UND_ERR_CONNECT_TIMEOUT','UND_ERR_SOCKET','CERT_HAS_EXPIRED','UNABLE_TO_VERIFY_LEAF_SIGNATURE','SELF_SIGNED_CERT_IN_CHAIN'].includes(cause))code=cause
   stage=ac.signal.aborted?'gateway_cancel':'gateway_error'
   if(!res.destroyed)modelResponse(res,ac.signal.aborted?504:502,'Could not reach model')
  }finally{this.active--;this.activity();clearTimeout(timer);this.log(stage,{ms:now()-start,status,code})}
 }
}
