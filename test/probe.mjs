import {Harness} from '../core/dsh.mjs'
import {userMessage,bytes} from '../core/lib.mjs'
import {mkdtemp} from 'node:fs/promises'
import {join} from 'node:path'
import {listenLoopback} from '../core/loopback.mjs'
import http from 'node:http'
const data=await mkdtemp(join(process.env.WB_DEV_HOME,'模拟 连接 '))
const dsh=new Harness({data,probe:true,onTool:async p=>'TASK OK',log:(...a)=>console.log(a)})
const demo={id:'test',label:'内网测试',model:'glm-work',protocol:'openai',context:64000,maxTokens:4096}
const s=http.createServer(async(req,res)=>{
 const b=JSON.parse(await bytes(req))
 console.log('call',req.url,b.model,b.messages.length,b.tools?.length)
 res.writeHead(200,{'Content-Type':'text/event-stream'})
 function frame(delta,finish_reason=null){res.write('data: '+JSON.stringify({id:'chatcmpl-test',object:'chat.completion.chunk',created:111,model:b.model,choices:[{index:0,delta,finish_reason}]})+'\n\n')}
 frame({role:'assistant',content:''});frame({content:'你好，成功连接！'});frame({},'stop');res.end('data: [DONE]\n\n')
})
await listenLoopback(s)
try{
 const value=await dsh.start([demo],'http://127.0.0.1:'+s.address().port)
 console.log('ready',!!value)
 const p=await dsh.generate(demo,{messages:[userMessage('工作正常吗')],onDelta:t=>console.log('delta',t)})
 console.log('received',p.reason,p.message?.content)
}finally{await dsh.stop();s.closeAllConnections();s.close()}
