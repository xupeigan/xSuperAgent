import {createRequire} from 'node:module'
import {join,dirname,resolve} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {randomBytes,createHash} from 'node:crypto'
import {existsSync,writeFileSync,mkdirSync,renameSync,readFileSync} from 'node:fs'

export const version='0.7.0'
export const root=dirname(dirname(fileURLToPath(import.meta.url)))
const candidate=dirname(root)
export const modulesRoot=existsSync(join(root,'node_modules','marked'))?root:(
 existsSync(join(candidate,'payload.sha256'))&&existsSync(join(candidate,'node_modules','marked'))?
 candidate:resolve(process.env.WB_DEPS||root))
export const requires=createRequire(join(modulesRoot,'package.json'))
export const dep=spec=>import(pathToFileURL(requires.resolve(spec)).href)
export const uuid=()=>randomBytes(12).toString('hex')
export const hash=s=>createHash('sha256').update(s).digest('hex')
export const parse=(s,fallback={})=>{try{return JSON.parse(s)}catch{return fallback}}
export const now=()=>Date.now()
export const clamp=(v,a,b,d=a)=>Number.isFinite(Number(v))?Math.max(a,Math.min(b,Math.floor(Number(v)))):d
export const cut=(val,cap=180)=>String(val??'').trim().slice(0,cap)
export const oneLine=(s,cap=120)=>cut(s,cap*3).replace(/[\s\u0000-\u001f]+/g,' ').slice(0,cap)
export class UserError extends Error{
 constructor(message,code='INPUT',status=400){super(message);this.code=code;this.status=status}
}
export const check=(ok,msg,code,status)=>{if(!ok)throw new UserError(msg,code,status)}
export function jsonFile(file,value){
 mkdirSync(dirname(file),{recursive:true})
 const tmp=file+'.'+uuid()+'.tmp'
 writeFileSync(tmp,typeof value==='string'?value:JSON.stringify(value,null,2)+'\n',{flag:'wx'})
 renameSync(tmp,file)
}
export function readJson(file,def){if(!existsSync(file))return def;return JSON.parse(readFileSync(file,'utf8').replace(/^\uFEFF/,''))}
export function ensure(folder){mkdirSync(folder,{recursive:true});return folder}
export function textBlock(text){return {type:'text',text:String(text)}}
export const userMessage=text=>({role:'user',content:[textBlock(text)]})
export function fault(e){
 if(e instanceof UserError)return {code:e.code,message:e.message}
 if(e?.name==='AbortError')return {code:'CANCELLED',message:'已停止本次请求'}
 const map={EACCES:'当前账号没有访问权限',EPERM:'文件被占用或缺少权限',ENOENT:'找不到文件或目录',ENOSPC:'可用磁盘空间不足',ECONNREFUSED:'连接被拒绝，请检查模型服务地址',ETIMEDOUT:'连接超时',ENOTFOUND:'找不到服务地址',EADDRINUSE:'本机端口已被占用',EEXIST:'文件已存在，未重复写入',ERR_SQLITE_ERROR:'本机数据库暂时不可用'}
 if(map[e?.code])return {code:e.code,message:map[e.code]}
 return {code:'INTERNAL',message:'操作未完成，可在诊断中查看错误编号'}
}
export const abortError=()=>new DOMException('已取消','AbortError')
export function safeEnv(){
 const env={}
 for(const key of ['SystemRoot','SystemDrive','ProgramFiles','ProgramFiles(x86)','ProgramW6432','ComSpec','PATHEXT','PROCESSOR_ARCHITECTURE','WINDIR','TEMP','TMP','OS','USERNAME','HOMEDRIVE','NUMBER_OF_PROCESSORS','PROCESSOR_IDENTIFIER','LANG'])if(process.env[key])env[key]=process.env[key]
 return {...env,PATH:dirname(process.execPath)+';'+(process.env.PATH||''),POWERSHELL_TELEMETRY_OPTOUT:'1',POWERSHELL_UPDATECHECK:'Off',DOTNET_CLI_TELEMETRY_OPTOUT:'1',GOTELEMETRY:'off'}
}
export async function bytes(req,max=2*1024*1024){
 check(!req.headers?.['content-length']||Number(req.headers['content-length'])<=max,'文件或请求过大','TOO_BIG',413)
 let n=0;const parts=[]
 for await(const buf of req){n+=buf.length;check(n<=max,'文件或请求过大','TOO_BIG',413);parts.push(buf)}
 return Buffer.concat(parts)
}
