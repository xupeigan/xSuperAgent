// Composition root. Only the desktop entry point selects the bundled engine.
// Keep the 0.5 Windows event name at this edge for existing consumers.
import {resolve,isAbsolute} from 'node:path'
import {pathToFileURL} from 'node:url'
import readline from 'node:readline'
import {check,fault} from './lib.mjs'
import {Workspace as EngineWorkspace} from './workspace.mjs'
import {makeEngine,engineName} from './runtime.mjs'

import {MiniDriver} from '../adapters/miniskydive/driver.mjs'
import {DesktopHub} from './desktop.mjs'
const makeDesktop=options=>new DesktopHub({...options,driver:new MiniDriver()})
export class Workspace extends EngineWorkspace{
 constructor(data,{engine=makeEngine,engineLabel=engineName,desktop=makeDesktop,notify,probe}={}){
  super(data,{engine,engineLabel,desktop,probe,notify:notify?msg=>notify(msg.event==='engineWeb'?{...msg,event:'dsh'}:msg):undefined})
 }
}
async function launch(){
 const data=process.argv[2]
 check(data&&isAbsolute(data),'需要本机用户数据目录。')
 const notify=p=>process.stdout.write(JSON.stringify(p)+'\n')
 const app=new Workspace(data,{notify})
 let closing=false
 const stop=async()=>{
  if(closing)return
  closing=true
  const guard=setTimeout(()=>process.exit(2),9000)
  try{await app.close()}finally{clearTimeout(guard);process.exit(0)}
 }
 const channel=readline.createInterface({input:process.stdin})
   channel.on('line',r=>{
   if(r==='quit')stop()
   else if(r==='counts')app.counts()
   else if(r==='mark'&&!closing)app.mark('MANUAL')
   else if(!closing&&/^desk (show|wake|dismiss|voice|stop|dock|peek|away)$/.test(r))app.desktop.native(r.slice(5)).catch(()=>app.broadcast('warning',{message:'请在桌面助手悬浮条中核对本次操作。'}))
   else if(r.startsWith('perf ')&&!closing)app.nativeSample(r.slice(5))
   else if(r==='perf_error'&&!closing)app.log('monitor_error')
   else{
    const m=r.match(/^(panel_ready|chat_ready|web_error|window_shutdown|ui_failure|toolbar_ready|history_window|history_restore|history_trim|adapter_limited|adapter_loaded) (\d{1,10})$/)
    if(m)app.log(m[1],{ms:Number(m[2])})
   }
  })
 channel.on('close',stop)
 process.once('SIGTERM',stop);process.once('SIGINT',stop)
 process.on('uncaughtException',err=>{app.log('fatal',{code:err.code});notify({event:'fatal',message:'服务异常，已保存的任务将在下次启动时恢复。'});stop()})
 process.on('unhandledRejection',err=>{app.log('unexpected',{code:err?.code});app.broadcast('warning',{message:'操作未完成，请在诊断中查看状态。'})})
 await app.start()
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 launch().catch(e=>{process.stdout.write(JSON.stringify({event:'fatal',message:fault(e).message})+'\n');process.exitCode=2;setTimeout(()=>process.exit(2),350)})
}
