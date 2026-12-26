import http from 'node:http'
import {listenLoopback} from '../core/loopback.mjs'
import {sleep} from './mini-fixture.mjs'
export async function visionFixture(){
 const queue=[],requests=[]
 const server=http.createServer(async(req,res)=>{
  const data=[]
  for await(const b of req)data.push(b)
  const body=JSON.parse(Buffer.concat(data))
  const {output='unexpected',protocol='openai',status=200,delay=0,cut=false,stream=true}=queue.shift()||{status:500}
  const last=body.messages.at(-1)?.content
  const serialized=JSON.stringify(body)
  requests.push({url:req.url,protocol,model:body.model,images:serialized.split('/9j/').length-1,role:body.messages[0]?.role,containsGoal:serialized.includes('第三行'),imageType:last.at(-1)?.type,extraTools:!!body.tools})
  if(delay)await sleep(delay)
  if(res.destroyed)return
  if(status!==200){res.writeHead(status,{'Content-Type':'application/json'});res.end('{"error":{"code":"insufficient_quota","message":"secret-mock-should-not-surface"}}');return}
  const anthropic=protocol==='anthropic'
  res.writeHead(200,{'Content-Type':stream?'text/event-stream':'application/json'})
  if(!stream){
   res.end(JSON.stringify(anthropic?{content:[{type:'text',text:output}],stop_reason:'end_turn'}:{choices:[{message:{content:output},finish_reason:'stop'}]}));return
  }
  const send=o=>res.write('data: '+JSON.stringify(o)+'\n\n')
  for(const text of [output.slice(0,3),output.slice(3)])send(anthropic?
   {type:'content_block_delta',delta:{type:'text_delta',text}}:{choices:[{delta:{content:text},finish_reason:null}]})
  if(!cut){
   if(anthropic){send({type:'message_delta',delta:{stop_reason:'end_turn'}});send({type:'message_stop'})}
   else{send({choices:[{delta:{},finish_reason:'stop'}]});res.write('data: [DONE]\n\n')}
  }
  res.end()
 })
 await listenLoopback(server,()=>{})
 const url='http://127.0.0.1:'+server.address().port
 return {queue,requests,url,setup(models){
  const a=models.save({label:'视觉 A',endpoint:url+'/chat',protocol:'openai',model:'model-a'})
  const b=models.save({label:'视觉 B',endpoint:url+'/messages/v1',protocol:'anthropic',model:'model-b'})
  models.link(a,b,true)
  return [a,b]
 },stop(){server.closeAllConnections();server.close()}}
}
