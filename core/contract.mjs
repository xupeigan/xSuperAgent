// Narrow the engine boundary. The engine uses a loopback URL and a short-lived relay key.
// Company gateway addresses, provider credentials and fallback grants stay in Models.
export function engineProfile({id,model,protocol,label,context,maxTokens,timeout,reasoning}){
 return {id,model,protocol,label,context,maxTokens,timeout,reasoning:!!reasoning}
}
export function checkEngine(host){
 for(const method of ['on','start','stop','generate'])if(typeof host?.[method]!=='function')throw new TypeError('引擎适配缺少方法 '+method)
 if(typeof host.calls?.get!=='function'||!Number.isFinite(host.calls?.size))throw new TypeError('引擎未提供请求记录。')
 if(!Number.isSafeInteger(host.front)||host.front<0)throw new TypeError('引擎未提供前台会话数。')
 return host
}
