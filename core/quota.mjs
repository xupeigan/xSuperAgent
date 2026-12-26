// The relay is the only component that can forward model requests. Never inspect user input
// for billing words. Only a provider's explicit rejection, before a response, may switch.
const quotaCodes=new Set(['insufficient_quota','credit_balance_exhausted','insufficient_balance','balance_not_enough',
 'balance_insufficient','account_balance_not_enough','quota_exhausted','quota_exceeded','exceeded_quota',
 'insufficient_credits','insufficient_funds','1113','1308','1310','1316','1317'])
const denyCodes=new Set(['rate_limit_error','rate_limit_exceeded','too_many_requests','authentication_error','permission_error',
 'invalid_api_key','invalid_request','access_denied','overloaded_error','1301','1302','1305','1309','1311','1313','1314','1315','1318','1319','billing_hard_limit_reached'])
export function isQuota(status,data){
 if(![200,400,402,403,429].includes(status)||!data||typeof data!=='object'||Array.isArray(data))return false
 if(data.choices||data.delta||data.content||data.output||data.usage||data.type&&status===200&&data.type!=='error')return false
 const error=data.error&&typeof data.error==='object'?data.error:data
 if(status===200&&!data.error&&data.type!=='error')return false
 const code=String(error.code??data.code??'').trim().toLowerCase()
 const type=String(error.type??'').trim().toLowerCase()
 if(denyCodes.has(code)||denyCodes.has(type))return false
 // An explicit policy restriction, expired plan or bad credential is not a routing instruction.
 if(/^(?:organization|api_key|project)_(?:spend|usage)_limit_exceeded$/.test(code))return false
 const message=String(error.message??(typeof data.error==='string'?data.error:'')).trim().slice(0,600)
 if(/限流|频率|并发|每分钟|子账号月消费|消费上限|套餐已失效|套餐已到期|rate.?limit|too many requests|tokens? per minute|permission denied|access denied|invalid (?:api )?key|无权限|鉴权失败/i.test(message))return false
 if(quotaCodes.has(code)||!code&&quotaCodes.has(type))return true
 return /(?:余额|可用额度|可用余额|账户额度|剩余额度|配额|调用额度|套餐额度)(?:已|已经|为|已被)?(?:不足|耗尽|用完|用尽|为零|归零)|(?:账户|账号)(?:已)?欠费|insufficient (?:balance|funds|credits)|credit balance is too low|(?:credit balance|billing quota|usage quota|available quota) (?:is |has been )?(?:exhausted|depleted)|you exceeded your current quota/i.test(message)
}
export function compatible(owner,alt){
 return !!owner&&!!alt&&owner.id!==alt.id&&['openai','anthropic'].includes(owner.protocol)&&['openai','anthropic'].includes(alt.protocol)&&
   alt.context>=owner.context&&alt.maxTokens>=owner.maxTokens&&(!owner.reasoning||alt.reasoning)
}
export const switchWindow=5*60*1000
const bound=32768
// Read only a bounded error object or the initial stream frame. Keep the first bytes verbatim.
// A successful frame, including a role, tool delta or message_start, commits the route.
export async function inspectResponse(r,stream=true){
 if(!r.body)return {quota:false}
 const type=(r.headers.get('content-type')||'').toLowerCase()
 const isSse=type.includes('event-stream')
 if(r.ok&&!isSse&&!type.includes('json')&&(!stream||!type.includes('text/plain')))return {body:r.body,quota:false}
 if(!r.ok&&![400,402,403,429].includes(r.status)){
  await r.body.cancel().catch(()=>{});return {quota:false}
 }
 const reader=r.body.getReader(),saved=[]
 let size=0,ended=false,quota=false
 try{
  while(size<bound){
   const next=await reader.read()
   if(next.done)ended=true
   else{saved.push(next.value);size+=next.value.byteLength}
   if(size>bound)break
   const text=Buffer.concat(saved,size).toString('utf8').replace(/^\uFEFF/,'')
   let value=text
   if(isSse||/^(?:data:|event:|:)/.test(text)){
    const frames=text.replace(/\r\n/g,'\n').split('\n\n')
    if(!ended)frames.pop()
    const lines=frames.map(f=>f.split('\n').filter(x=>x.startsWith('data:')).map(l=>l.slice(5).trimStart()).join('\n')).filter(Boolean)
    if(!lines.length&&!ended)continue
    value=lines[0]||''
   }else if(!ended&&!text.trimEnd().endsWith('}'))continue
   try{quota=isQuota(r.status,JSON.parse(value))}catch{
    if(r.status===402&&ended&&value.length<240&&!/[{}<>]/.test(value))quota=isQuota(402,{message:value})
   }
   break
  }
 }catch(e){await reader.cancel().catch(()=>{});throw e}
 if(!r.ok||quota){await reader.cancel().catch(()=>{});return {quota}}
 // Replay buffered bytes once and delegate backpressure and cancellation to the upstream reader.
 const body=new ReadableStream({
  async pull(c){
   if(saved.length){c.enqueue(saved.shift());return}
   const next=ended?{done:true}:await reader.read()
   if(next.done)c.close();else c.enqueue(next.value)
  },
  cancel:why=>reader.cancel(why)
 })
 return {body,quota:false}
}

// Reservations contain opaque IDs only. If different providers need different wire
// formats, let the engine make a fresh request from its original neutral messages.
// One short-lived token binds the rejected turn to exactly one permitted retry.
export class ProtocolSwitch{
 constructor(lookup){this.lookup=lookup;this.offers=new Map()}
 offer(token,source,target,call){
  if(!/^[a-f0-9]{24}$/.test(token||'')||this.offers.has(token)||this.offers.size>=256)return false
  const timer=setTimeout(()=>this.offers.delete(token),15000)
  timer.unref()
  this.offers.set(token,{source:source.id,target:target.id,call,timer,claimed:false})
  return true
 }
 valid(row){
  if(!row||row.call?.probe||row.call?.committed)return false
  const source=this.lookup(row.source),target=this.lookup(row.target)
  return source?.fallback===row.target&&compatible(source,target)&&source.protocol!==target.protocol
 }
 claim(token,from){
  const row=this.offers.get(token)
  if(!this.valid(row)||row.claimed||row.source!==from)return null
  row.claimed=true
  if(row.call){row.call.quota=false;row.call.routed=row.target}
  const {id,model}=this.lookup(row.target)
  return {id,model}
 }
 use(token,target,call){
  const row=this.offers.get(token)
  if(!this.valid(row)||!row.claimed||row.target!==target||row.call!==call)return null
  this.offers.delete(token);clearTimeout(row.timer)
  return this.lookup(row.source)
 }
 clear(id){
  for(const [k,v] of this.offers)if(!id||id===v.source||id===v.target){
   clearTimeout(v.timer);this.offers.delete(k)
  }
 }
}
