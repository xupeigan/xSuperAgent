import {AsyncLocalStorage} from 'node:async_hooks'
import {uuid} from '../../core/lib.mjs'

// This file is the only protocol transition that depends on the upstream stream
// middleware. Reuse DSH's native model adapters instead of translating HTTP payloads.
export function installProtocolSwitch(ctx,send){
 const channel=new AsyncLocalStorage(),pending=new Map()
 const resolve=(id,match)=>pending.get(id)?.(match)
 const claim=(item,signal)=>new Promise(done=>{
  if(signal?.aborted||!process.connected)return done(null)
  const cancel=()=>finish(null)
  const timer=setTimeout(cancel,1600)
  function finish(match){
   clearTimeout(timer);pending.delete(item.id)
   signal?.removeEventListener('abort',cancel)
   done(match)
  }
  pending.set(item.id,finish)
  signal?.addEventListener('abort',cancel,{once:true})
  send({op:'fallback-lookup',id:item.id,from:item.source})
 })
 function tag(request,headers){
  const entry=channel.getStore()
  if(!entry||request.provider!=='work-'+entry.source)return
  headers.set(entry.resuming?'x-wb-resume':'x-wb-stream',entry.id)
  entry.tagged=true
 }
 async function* scoped(stream,entry){
  const iter=stream[Symbol.asyncIterator]()
  let done=false
  try{
   while(true){
    const step=await channel.run(entry,()=>iter.next())
    if(step.done){done=true;return}
    yield step.value
   }
  }finally{if(!done&&iter.return)await iter.return()}
 }
 async function* route(options,stream,item){
  let committed=false,usage
  for await(const chunk of scoped(stream,item)){
   // pi-ai emits an accounting record even for a rejected request. No model
   // content has been committed at that point. Keep at most that one record.
   if(!committed&&chunk.type==='usage'&&!usage){usage=chunk;continue}
   if(!committed&&item.tagged&&chunk.type==='finish'&&chunk.reason?.kind==='error'&&!options.signal?.aborted){
    // Ask the local relay for an opaque one-use reservation. No content or error
    // string is passed over this channel, and a normal rejection cannot create one.
    const next=await claim(item,options.signal)
    if(next&&!options.signal?.aborted){
     const retry={id:item.id,source:next.id,resuming:true}
     const messages=options.messages.map(m=>{
      if(m.role!=='assistant')return m
      const content=m.content.filter(c=>c.type==='text'||c.type==='tool-call')
      return {...m,source:{...m.source,replayState:undefined},content}
     }).filter(m=>m.role!=='assistant'||m.content.length)
     const replacement=channel.run(retry,()=>ctx.llm.stream({...options,messages,provider:'work-'+next.id,model:next.model}))
     yield* scoped(replacement,retry)
     return
    }
   }
   if(usage){yield usage;usage=null}
   // Even a single output chunk closes the failover window.
   committed=true
   yield chunk
  }
  if(usage)yield usage
 }
 ctx.on('llm/stream',(options,next)=>{
  const id=String(options?.provider||'').match(/^work-([a-f0-9]{12})$/)?.[1]
  if(!id||channel.getStore()?.resuming)return next()
  const item={id:uuid(),source:id}
  return route(options,channel.run(item,()=>next()),item)
 })
 ctx.on('dispose',()=>{for(const fn of pending.values())fn(null);channel.disable()})
 return {tag,resolve}
}
