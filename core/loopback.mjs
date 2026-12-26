import {once} from 'node:events'
import {UserError} from './lib.mjs'

// Fetch Standard port blocking (https://fetch.spec.whatwg.org/#port-blocking).
// An ephemeral Windows assignment can be unusable for both fetch and WebView2.
// Ask Windows for another local port, never relax an HTTP client restriction.
const blocked=new Set([
 0,1,7,9,11,13,15,17,19,20,21,22,23,25,37,42,43,53,69,77,79,87,95,101,102,103,104,109,110,111,
 113,115,117,119,123,135,137,139,143,161,179,389,427,465,512,513,514,515,526,530,531,532,540,548,554,556,563,587,601,636,989,
 990,993,995,1719,1720,1723,2049,3659,4045,4190,5060,5061,6000,6566,6665,6666,6667,6668,6669,6679,6697,10080
])
export const httpPort=port=>Number.isSafeInteger(port)&&port>0&&port<65536&&!blocked.has(port)
export async function listenLoopback(server,log=()=>{}){
 for(let attempt=0;attempt<16;attempt++){
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const port=server.address().port
  if(httpPort(port))return port
  log('local_port_retry',{attempt:attempt+1})
  await new Promise((resolve,reject)=>server.close(error=>error?reject(error):resolve()))
 }
 throw new UserError('系统未能分配可用的本机网页端口，请重开工作台。','LOCAL_PORT')
}
