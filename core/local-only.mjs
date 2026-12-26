// Guard ordinary Node connections in the DSH host. Model requests travel through the
// authenticated loopback gateway. This does not replace OS or enterprise egress policy.
import {Socket} from 'node:net'
const connect=Socket.prototype.connect
Socket.prototype.connect=function(...args){
 const a=Array.isArray(args[0])?args[0]:args
 const host=typeof a[0]==='object'?a[0]?.host:typeof a[0]==='number'?a[1]:null
 if(typeof host==='string'&&!['127.0.0.1','localhost','::1','[::1]'].includes(host)){
  const e=Error('Only configured internal model routes are enabled in this edition')
  e.code='ENETUNREACH'
  throw e
 }
 return connect.apply(this,args)
}
