import {createServer} from 'node:http'
import {listenLoopback} from '../core/loopback.mjs'
import {bytes,uuid} from '../core/lib.mjs'
export async function fixture(resolver=()=>({text:'测试回复已送达'})){
 const calls=[]
 const server=createServer(async(req,res)=>{
  try{
   const b=JSON.parse(await bytes(req,32*1024*1024))
   const a=req.url.endsWith('/messages')
   const keys=(b.tools||[]).map(t=>t.function?.name||t.name)
   calls.push({url:req.url,model:b.model,n:b.messages.length,tools:keys,auth:!!(req.headers.authorization||req.headers['x-api-key'])})
   const answer=await resolver(b,keys,a,req)
   if(!answer)return res.end()
   if(answer.error){res.writeHead(answer.error);return res.end(JSON.stringify({error:answer.reason||{message:'Rejected'}}))}
   const args=answer.args||{},text=answer.text||'',name=answer.tool||'',id='call_'+uuid().slice(0,10)
   res.writeHead(200,{'Content-Type':'text/event-stream'})
   const write=(e,obj)=>res.write((e?'event: '+e+'\n':'')+'data: '+JSON.stringify(obj)+'\n\n')
   if(!a){
    const emit=(delta,finish_reason=null)=>write('',{id:'chatcmpl-'+id,model:b.model,object:'chat.completion.chunk',created:123456,choices:[{index:0,delta,finish_reason}],...(finish_reason?{usage:{prompt_tokens:100,completion_tokens:18,total_tokens:118}}:{})})
    emit({role:'assistant',content:''})
    if(name)emit({tool_calls:[{index:0,id,type:'function',function:{name,arguments:JSON.stringify(args)}}]})
    else emit({content:text})
    emit({},name?'tool_calls':'stop');res.end('data: [DONE]\n\n')
   }else{
    const emit=(type,fields={})=>write(type,{type,...fields})
    emit('message_start',{message:{id:'msg_'+id,type:'message',role:'assistant',model:b.model,content:[],stop_reason:null,stop_sequence:null,usage:{input_tokens:32,output_tokens:1}}})
    emit('content_block_start',{index:0,content_block:name?{type:'tool_use',name,id,input:{}}:{type:'text',text:''}})
    emit('content_block_delta',{index:0,delta:name?{type:'input_json_delta',partial_json:JSON.stringify(args)}:{type:'text_delta',text}})
    emit('content_block_stop',{index:0})
    emit('message_delta',{delta:{stop_reason:name?'tool_use':'end_turn',stop_sequence:null},usage:{output_tokens:8}})
    emit('message_stop');res.end()
   }
  }catch(e){console.error(e.message);res.end()}
 })
 await listenLoopback(server)
 return {server,calls,url:'http://127.0.0.1:'+server.address().port+'/v1',stop(){server.closeAllConnections();server.close()}}
}
export const labModels=url=>[{endpoint:url,protocol:'openai',model:'glm-local',label:'内网 GLM'},{endpoint:url,protocol:'anthropic',model:'deepseek-local',label:'内网 DeepSeek'}]
