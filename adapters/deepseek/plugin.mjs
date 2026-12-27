// Cordis plugin loaded by the original DSH web application, over a private Node IPC channel.
import {installProtocolSwitch} from './reissue.mjs'
import {dep,uuid,cut} from '../../core/lib.mjs'
const {defineTool}=await dep('@deepseek-ai/dsh-tools')
const {BlockAssembler}=await dep('@deepseek-ai/dsh-llm')
const {createToolResultMessage}=await dep('@deepseek-ai/dsh-llm/message')
export const name='personal-super-agent'
export const inject=['tools','llm']
const send=data=>{if(process.connected)process.send({wb:1,...data},()=>{})}
export function apply(ctx){
 const bridge=installProtocolSwitch(ctx,send)
 const calls=new Map(),pending=new Map(),active=new Set()
 // Only live-turn counts cross this boundary. No upstream messages or file paths are copied.
 const activity=()=>send({op:'activity',count:active.size,rss:process.memoryUsage().rss})
 ctx.on('session/event',(session,event)=>{
  if(event?.type==='turn/start'){active.add(session.id);activity()}
  if(event?.type==='turn/end'&&active.delete(session.id))activity()
 })
 ctx.on('session/disposed',session=>{if(active.delete(session.id))activity()})
 // Tag only local panel calls via the 0.3 adapter hook. The relay never forwards this header.
 ctx.on('llm-pi-ai/request-headers',(request,initial,next)=>{
  const headers=next()
  const sid=request.sessionId
  if(typeof sid==='string'&&sid.startsWith('wb-')&&calls.has(sid.slice(3))&&
    /^http:\/\/127\.0\.0\.1:\d+\//.test(request.baseURL)&&String(request.provider).startsWith('work-')){
   headers.set('x-wb-call',sid.slice(3))
  }
  if(/^http:\/\/127\.0\.0\.1:\d+\//.test(request.baseURL))bridge.tag(request,headers)
  return headers
 })
 const sample=setInterval(()=>send({op:'engine-metric',rss:process.memoryUsage().rss}),120000)
 sample.unref()
 const handle=async p=>{
  if(!p||p.wb!==1)return
  const {id,op}=p
  if(op==='fallback-result'){bridge.resolve(id,p.match);return}
  if(op==='halt'){for(const c of calls.values())c.abort();setImmediate(()=>process.emit('SIGTERM','SIGTERM'));return}
  if(op==='tool-result'){pending.get(id)?.(p.value);return}
  if(op==='cancel'){calls.get(id)?.abort();return}
  if(op==='ping'){send({op:'ready'});return}
  if(op!=='generate')return
  const controller=new AbortController();calls.set(id,controller)
  try{
   const {provider,model,system,messages,tools,maxTokens}=p.input
   const assembler=new BlockAssembler()
   const wireMessages=messages.map(m=>m.role==='tool'?createToolResultMessage({callId:m.toolCallId,content:m.content,isError:!!m.isError}):m)
   const source=ctx.llm.stream({provider,model,sessionId:'wb-'+id,system,messages:wireMessages,tools:tools?.length?tools:undefined,maxTokens,signal:controller.signal})
   let text='',last=Date.now()
   for await(const c of source){
    if(controller.signal.aborted)break
    assembler.push(c)
    if(c.type==='text-delta'){text+=c.text;if(Date.now()-last>72){send({op:'delta',id,text});text='';last=Date.now()}}
   }
   if(text)send({op:'delta',id,text})
   if(controller.signal.aborted)return
   const end=assembler.finish
   if(end.kind==='error'||end.kind==='aborted'){
    const e=end.failure||{}
    send({op:'error',id,error:cut(e.code,65),status:e.status,debug:process.env.WB_PROBE?cut(e.message,190):undefined})
    return
   }
   const message=assembler.message({provider,model,replayState:assembler.replayState})
   send({op:'answer',id,message,reason:end.kind,usage:assembler.usage})
  }catch(e){
   send({op:'error',id,error:cut(e?.code||e?.name,65),status:e?.status,debug:process.env.WB_PROBE?cut(e.message,170):undefined})
  }finally{calls.delete(id)}
 }
 process.on('message',handle)
 const request=(input,exec)=>new Promise(resolve=>{
  const id=uuid()
  const timer=setTimeout(()=>finish('暂时没有响应，请在左侧 Super Agent 中重试。'),15000)
  function finish(text){clearTimeout(timer);pending.delete(id);resolve(String(text))}
  pending.set(id,finish)
  send({op:'panel-tool',id,input,session:String(exec?.agent?.session?.id||'')})
 })
 ctx.tools.register(defineTool({
  name:'super_agent',
  host:'independent',
  description:'Coordinate any goal from the current conversation. Use preview for delegated work, even a single open-ended request. A file is source material, not a mandatory list. Include goal and, only for distinct subtasks, one item per line. This only creates a proposed batch, never authorizes work. Use progress for status and propose_change for scoped changes. Do not send credentials. 用户要求委派、交办、调整或跟进工作时请用此工具。单项工作只需 goal。必须由用户在委派预览中核对授权后才开始。用户明确要求桌面助手看屏、操作窗口、点击、填写时用 desktop_preview 传递需求草稿。desktop_status 仅查本会话的桌面进度。不能通过此工具开麦、获取截图、执行动作或代替用户授权。',
  parameters:{
   action:{type:'string',required:true,enum:['preview','progress','propose_change','list','desktop_preview','desktop_status'],description:'preview 预览，progress 查进度与结论，list 列出当前会话的委派批次，propose_change 提议调整，desktop_preview 提交桌面草稿，desktop_status 查桌面进度'},
   goal:{type:'string',description:'用户原始的工作目标、验收要求，或需要调整的指令。'},
   lines:{type:'string',description:'可选。仅当目标需要拆分时传入，一行一项。保留来源编号。不要编造不在需求中的事项。'},
   items:{type:'string',description:'progress 可指定要查询的任务序号，例如 5,9 或 51-100。一次不超过 50 项。'},
   batch:{type:'string',description:'Optional batch ID shown by this tool.'}
  },
  output:{schema:{type:'string'},render:(_args,value)=>[{type:'text',text:value}]},
  execute:request
 }))
 ctx.on('dispose',()=>{
  clearInterval(sample)
  process.off('message',handle)
  for(const c of calls.values())c.abort()
  for(const cb of pending.values())cb('扩展正在重新加载')
 })
 send({op:'ready'})
}
