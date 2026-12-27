import {join,resolve,relative,isAbsolute,parse as parts,dirname,sep} from 'node:path'
import {existsSync,realpathSync,lstatSync,statSync,readFileSync,writeFileSync,renameSync,mkdirSync} from 'node:fs'
import {spawn} from 'node:child_process'
import {isDocument,documentSize,readDocument} from './documents.mjs'
import {check,cut,oneLine,hash,uuid,clamp,modulesRoot,UserError,safeEnv,abortError,ensure} from './lib.mjs'

export const tests={
 go:['go test -count=1 .','go.exe','test','-count=1','.'],
 goall:['go test -count=1 ./...','go.exe','test','-count=1','./...'],
 node:['node --test','node.exe','--test'],
 npm:['npm test','npm.cmd','test'],
 pytest:['python -m pytest -q','python.exe','-m','pytest','-q'],
 dotnet:['dotnet test --no-restore','dotnet.exe','test','--no-restore'],
 maven:['mvn -o test','mvn.cmd','-o','test']
}
export const presets=Object.fromEntries(Object.entries(tests).map(([id,v])=>[id,v[0]]))
const blocked=/^(?:\.git|\.svn|\.hg|\.ssh|\.aws|\.env(?:\..*)?|\.npmrc|\.netrc|\.pypirc|\.credentials.*|id_(?:rsa|ed25519).*|.*\.(?:pem|pfx|p12|key|kdbx|jks|keystore)|CON|PRN|AUX|NUL|(?:LPT|COM)\d)(?:\..*)?$/i
const miss=(s='路径超出本次授权，或包含受保护的文件。')=>new UserError(s,'SCOPE')
export function pathKey(raw,dir=false){
 const key=String(raw??'').replaceAll('\\','/').trim().replace(/^\.\//,'').replace(/\/$/,'')
 if(dir&&key==='.')return '.'
 if(!key||key.length>560||key.startsWith('/')||key.split('/').some(k=>!k||k==='.'||k==='..'||/[<>:"|?*\u0000-\u001f]/.test(k)||/[. ]$/.test(k)||blocked.test(k)))throw miss()
 return key
}
function inside(base,p){
 const r=relative(base,p)
 return r===''||(!isAbsolute(r)&&r!=='..'&&!r.startsWith('..'+sep))
}
function locate(root,key,mayCreate=false){
 let cur=root
 if(!root||!existsSync(root)||lstatSync(root).isSymbolicLink()||realpathSync.native(root).toLowerCase()!==root.toLowerCase())throw miss('授权目录已移动或发生变化，请重新授权。')
 if(key==='.')return root
 for(const part of key.split('/')){
  cur=join(cur,part)
  if(!inside(root,cur))throw miss()
  if(!existsSync(cur)){
   if(!mayCreate)throw new UserError('找不到路径，请先查看文件列表。','PATH_MISSING')
   try{lstatSync(cur);throw miss()}catch(e){if(e.code!=='ENOENT')throw e}
   continue
  }
  const s=lstatSync(cur)
  if(s.isSymbolicLink()||!inside(root,realpathSync.native(cur))||s.isFile()&&s.nlink>1)throw miss('此路径指向链接，已停止访问。')
 }
 return cur
}
export function localDocumentPath(root,requested){
 if(typeof root!=='string'||!/^[A-Za-z]:[\\/]/.test(root)||root===parts(root).root||!isDocument(requested))throw miss()
 const key=pathKey(isAbsolute(requested)?relative(root,requested):requested)
 return locate(root,key)
}
const allowed=(paths,key)=>paths.some(a=>a==='.'||a.toLowerCase()===key.toLowerCase()||key.toLowerCase().startsWith(a.toLowerCase()+'/'))
const normalize=(list,def)=>[...new Set((Array.isArray(list)?list:[]).filter(s=>String(s).trim()).map(x=>pathKey(x,true)))].slice(0,60)
function protectRoot(input,data){
 check(isAbsolute(input)&&/^[a-z]:[\\/]/i.test(input)&&existsSync(input),'请选择存在的本地项目目录。')
 const root=realpathSync.native(input)
 check(statSync(root).isDirectory()&&root!==parts(root).root,'只允许指定项目目录，不能选择整个磁盘。')
 const system=process.env.SystemRoot
 check(!inside(system,root)&&!inside(root,data)&&!inside(data,root),'请选择应用数据和系统目录以外的项目。')
 return root
}
function selected(list,count){
 if(list==='all')return 'all'
 check(Array.isArray(list)&&list.length&&list.every(n=>Number.isInteger(n)&&n>=1&&n<=count),'请明确允许执行操作的任务序号。')
 return [...new Set(list)].sort((a,b)=>a-b)
}
export function validatePolicy(input={},count,data){
 const policy={root:'',reads:[],writes:[],writeFor:[],tests:[],testFor:[],maxSteps:clamp(input.maxSteps,2,32,12)}
 check(!input.requireTests||input.tests?.length,'要求验收时请先授权指定的测试命令。')
 policy.requireTests=input.requireTests===true
 policy.requireRead=input.requireRead===true
 check(!policy.requireRead||input.root,'要求文件依据时请明确项目目录和读取范围。')
 if(!input.root){
  check(!input.write&&!input.tests?.length,'请先选择项目。');return policy
 }
 policy.root=protectRoot(cut(input.root,800),data)
 policy.reads=normalize(input.reads)
 check(policy.reads.length,'请选择允许读取的文件或子目录，用点号指定整个项目。')
 for(const path of policy.reads)locate(policy.root,path)
 if(input.write){
  policy.writes=normalize(input.writes)
  check(policy.writes.length,'请明确允许修改的文件或子目录。')
  for(const key of policy.writes){if(!allowed(policy.reads,key))throw miss('修改范围必须在读取范围内。');locate(policy.root,key,true)}
  policy.writeFor=selected(input.writeFor,count)
 }
 if(input.tests?.length){
  check(Array.isArray(input.tests)&&input.tests.every(k=>Object.hasOwn(tests,k)),'测试命令没有授权。')
  check(input.trusted===true,'运行项目测试前请确认该项目及其测试脚本可信。')
  policy.tests=[...new Set(input.tests)];policy.testFor=selected(input.testFor,count)
 }
 return policy
}
function isOn(list,n){return list==='all'||list.includes(n)}
export function permissions(b,t){
 const p=t.policy||b.policy
  const enabled=isOn(p.testFor,t.n)
  return {...p,writes:isOn(p.writeFor,t.n)?p.writes:[],tests:enabled?p.tests:[],requireTests:!!(p.requireTests&&enabled)}
}
const str=description=>({type:'string',description})
const num=description=>({type:'integer',description})
const schema=(name,description,properties,required=Object.keys(properties))=>({name,description,parameters:{type:'object',properties,required,additionalProperties:false}})
const pathArg=str('以项目根目录为基准的相对路径，不能是链接')
export function schemas(p){
 const list=[schema('need_user','仅当材料确实不足、存在冲突或必须扩大授权时停止本项并向用户提一个具体问题。',{question:str('问题和当前已完成的部分')})]
 if(!p.root)return list
 list.push(schema('work_list','按文件名的一部分列出允许的文件，最多返回 80 个。',{filter:str('相对路径中的文字，可留空')},[]),
  schema('work_search','搜索项目文本的字面内容，返回相对路径、行号和片段。',{query:str('非空字面文本，不是正则表达式'),filter:str('可选的文件后缀或部分路径')},['query']),
  schema('work_read','读取本次允许的文本、代码、日志、CSV，或只读提取 XLSX、DOCX、PPTX 的正文。修改文本前必须先读取。',{path:pathArg,page:num('XLSX 工作表或 PPTX 页码，从 1 开始'),start:num('起始行或段落，默认 1'),lines:num('行数或段落数，上限 240')},['path']))
 if(p.writes.length)list.push(schema('work_edit','用精确且只出现一次的旧文本进行替换。保留原有 Windows 换行。不可删除文件。',{path:pathArg,before:str('已读取的原始片段，必须唯一'),after:str('替换片段')}),
  schema('work_create','只创建尚不存在的 UTF-8 文本文件。',{path:pathArg,content:str('新文件内容')}))
 if(p.tests.length)list.push(schema('work_test','只运行本批指定且受信的项目测试命令。',{preset:{type:'string',enum:p.tests,description:p.tests.map(k=>k+' = '+presets[k]).join('\n')}}))
 return list
}
function decodeText(bytes){
 if(bytes.includes(0))throw new UserError('跳过二进制文件。','BINARY')
 try{return new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes)}
 catch{throw new UserError('当前只支持读取和修改 UTF-8 文本。','ENCODING')}
}
function readSource(file){
 const s=statSync(file),office=isDocument(file)
 const cap=office?documentSize:3*1024*1024
 check(s.isFile()&&s.size<=cap,office?'文档超过 12 MiB 上限。':'请选择不超过 3 MB 的文本文件。')
 const bytes=readFileSync(file)
 check(bytes.byteLength<=cap,'读取期间文件大小发生变化。')
 return {digest:hash(bytes),bytes}
}
function readText(file){
 check(!isDocument(file),'Office 文件仅供只读查阅。')
 const result=readSource(file)
 return {...result,text:decodeText(result.bytes)}
}
// Re-check versions only within the current project grant. Never return contents here.
export async function inspectSources(batch,task,latest=()=>task,cache=null,signal=null){
 const p=permissions(batch,task),rows=[],known=new Map()
 for(const row of task.sources||[]){
  signal?.throwIfAborted()
  let status='denied'
  try{
   if(latest().revision!==task.revision||JSON.stringify(permissions(batch,latest()))!==JSON.stringify(p))throw miss()
   const key=pathKey(row.path)
   if(p.root&&hash(p.root.toLowerCase())===row.project&&allowed(p.reads,key)){
    if(!known.has(key)){
     const file=locate(p.root,key)
     if(cache&&!cache.seen.has(file)){
      if(cache.seen.size>=600||cache.bytes+statSync(file).size>120*1024*1024){
       known.set(key,null)
      }else{
       const result=readSource(file)
       cache.bytes+=result.bytes.length;cache.seen.set(file,result.digest)
      }
     }
     if(!known.has(key))known.set(key,cache?cache.seen.get(file):readSource(file).digest)
     if(cache||known.size%4===0)await new Promise(res=>setImmediate(res))
    }
    status=!known.get(key)?'limited':known.get(key)===row.digest?'same':'changed'
   }
  }catch(e){status=e.code==='SCOPE'?'denied':'unavailable'}
  rows.push({path:row.path,...(row.location?{location:row.location}:{}),start:row.start,end:row.end,status})
 }
 return rows
}
export function executeProgram(cmd,args,cwd,signal,{seconds=120,limit=150000,env={}}={}){
 signal.throwIfAborted()
 return new Promise((resolve,reject)=>{
  const run=spawn(cmd,args,{cwd,windowsHide:true,env:{...safeEnv(),...env},stdio:['ignore','pipe','pipe'],shell:false})
  const logs=[],errs=[]
  let len=0,closed=false,reason='',killTimer
  const cancel=why=>{
   if(closed||reason)return
   reason=why
   if(run.pid&&process.platform==='win32'){
    const stop=spawn(join(process.env.SystemRoot,'System32','taskkill.exe'),['/PID',String(run.pid),'/T','/F'],{windowsHide:true,stdio:'ignore'})
    stop.on('error',()=>{if(!closed)run.kill()})
    killTimer=setTimeout(()=>{if(!closed)run.kill()},2000)
   }else if(run.pid)run.kill()
  }
  const timer=setTimeout(()=>cancel('timeout'),seconds*1000)
  const abort=()=>cancel('stopped')
  signal.addEventListener('abort',abort,{once:true})
  const collect=target=>buf=>{if(len<limit){target.push(buf.subarray(0,limit-len));len+=buf.length}}
  run.stdout.on('data',collect(logs));run.stderr.on('data',collect(errs))
  function finish(code,error){
   if(closed)return
   closed=true;clearTimeout(timer);clearTimeout(killTimer);signal.removeEventListener('abort',abort)
   if(error){reject(new UserError('测试程序或搜索组件无法启动，请检查本机依赖。','TOOL_START'));return}
   if(reason==='stopped'){reject(abortError());return}
   if(reason==='timeout'){reject(new UserError('命令已超时，运行结果需要核对。','COMMAND_TIMEOUT'));return}
   resolve({code,stdout:Buffer.concat(logs).toString('utf8'),stderr:Buffer.concat(errs).toString('utf8'),limited:len>limit})
  }
  run.once('error',e=>finish(null,e));run.once('close',code=>finish(code))
 })
}
const rg=join(modulesRoot,'node_modules','@vscode','ripgrep-win32-x64','bin','rg.exe')
async function search(p,args,signal,listing){
 const q=cut(args.query,500),filter=cut(args.filter,100).toLowerCase()
 if(!listing)check(q&&!q.includes('\n'),'请给出一行搜索文字。')
 const argv=['--no-config','--sort','path','--no-messages','--color','never','--max-filesize','3M','-g','!**/{.git,node_modules,.svn,.hg,.ssh,.aws,dist,target,bin,obj,build,.lab-cache}/**','-g','!**/.env*','-g','!**/*.{key,pfx,pem,p12,kdbx,jks}']
 if(listing)argv.push('--files','--')
 else argv.push('--json','--fixed-strings','-i','--max-count','18','--',q)
 for(const r of p.reads){locate(p.root,r);argv.push(r)}
 const r=await executeProgram(rg,argv,p.root,signal,{seconds:24,limit:2200000})
 check(r.code===0||r.code===1,'搜索异常，请检查所选目录。')
 const found=[]
 for(const line of r.stdout.split(/\r?\n/)){
  if(!line)continue
  try{
   const obj=listing?null:JSON.parse(line)
   if(!listing&&obj.type!=='match')continue
   const path=pathKey(listing?line:obj.data.path.text)
   if(!allowed(p.reads,path)||!path.toLowerCase().includes(filter))continue
   locate(p.root,path)
   found.push(listing?path:path+':'+obj.data.line_number+' '+oneLine(obj.data.lines.text,320))
   if(found.length>=(listing?80:35))break
  }catch{}
 }
 return (found.join('\n')||'当前范围未找到匹配。')+(r.limited||found.length>=(listing?80:35)?'\n已截断，请缩小范围。':'')
}
function testCmd(preset){
 const [,exe,...args]=tests[preset]
 if(exe==='node.exe')return [process.execPath,args]
 if(exe.endsWith('.cmd'))return [join(process.env.SystemRoot,'System32','cmd.exe'),['/d','/s','/c',exe,...args]]
 return [exe,args]
}
export class ProjectTools{
 constructor(store){this.store=store;this.testing=new Map();this.epochs=new Map()}
 generation(root){if(!this.epochs.has(root))this.epochs.set(root,0);return this.epochs.get(root)}
 markEdit(root){
  for(const [k,n] of this.epochs)if(inside(k,root)||inside(root,k))this.epochs.set(k,n+1)
 }
 async turn(context,root){
  let waiting=false
  while(true){
   context.fresh();context.signal.throwIfAborted()
   const lock=[...this.testing.values()].find(x=>inside(x.root,root)||inside(root,x.root))
   if(!lock)break
   if(!waiting){context.step?.('同一项目正在测试，已排队等待');waiting=true}
   await new Promise((resolve,reject)=>{
    const cancel=()=>{lock.waiters.delete(done);reject(abortError())}
    const done=()=>{context.signal.removeEventListener('abort',cancel);resolve()}
    lock.waiters.add(done);context.signal.addEventListener('abort',cancel,{once:true})
   })
  }
  const lock={root,waiters:new Set()}
  this.testing.set(root,lock)
  return ()=>{this.testing.delete(root);for(const resolve of lock.waiters)resolve()}
 }
 async accept(ctx,answer){
  const {policy:p}=ctx
  const fail=(message,code)=>{ctx.line('partial','尚未通过验收的分析',answer);throw new UserError(message,code)}
  if(p.requireRead&&!ctx.sources?.length)fail('缺少实际文件依据。请指定相关文件，或调整本项的读取要求。','NO_READ')
  const freshRun=k=>{
   const test=ctx.testRuns?.get(k)
   return test&&test.at===this.generation(p.root)?test:null
  }
  if(p.requireTests){
   for(const preset of p.tests){
    ctx.fresh()
    if(!freshRun(preset)){
     ctx.step('按验收要求执行 · '+presets[preset])
     let result
     try{result=await this.run(ctx,'work_test',{preset})}
     catch(e){ctx.fresh();ctx.line('partial','验收中断前的分析',answer);throw e}
     ctx.fresh()
     ctx.line('tool','交付前验收 · '+presets[preset],result)
    }
   }
  }
  ctx.fresh()
  const results=[...(ctx.testRuns?.values()||[])]
  const valid=results.filter(x=>x.at===this.generation(p.root))
  if(valid.some(x=>x.empty))fail('命令返回成功，但未检测到可执行测试。请确认测试入口。','NO_TESTS')
  if(valid.some(x=>!x.pass))fail('存在未通过的测试。'+valid.filter(x=>!x.pass).map(x=>x.proof).join('；'),'TEST_FAILED')
  if(p.requireTests&&p.tests.some(k=>!freshRun(k)?.pass))fail('验收期间本项目又有修改，请重新核对测试结果。','STALE_TEST')
  if(valid.length){
   ctx.accepted=valid.map(x=>x.proof).join(' · ')
   ctx.evidence='tested'
  }else if(results.length){
   ctx.accepted='测试后项目又有修改，未重新验证'
   ctx.evidence='stale'
  }else if(ctx.wrote){
   ctx.accepted='已核对写入，未运行测试'
   ctx.evidence='written'
  }else{
   ctx.accepted=ctx.sources?.length?'已读 '+new Set(ctx.sources.map(x=>x.path)).size+' 个文件，未执行测试':'模型答复，未核验操作'
   ctx.evidence=ctx.sources?.length?'read':'answer'
  }
  return answer+(results.length||ctx.wrote?'\n\n**本机回执**　'+ctx.accepted:'')
 }
 async run(context,name,arg){
  const {task:t,policy:p,signal,fresh,seen}=context
  fresh();signal.throwIfAborted()
  check(arg&&typeof arg==='object','工具参数无效。')
  if(!schemas(p).some(v=>v.name===name))throw miss('当前任务没有此工具的授权。')
  if(name==='need_user')throw new UserError(cut(arg.question,700)||'请补充任务信息。','DECISION')
  if(name==='work_list'||name==='work_search')return await search(p,arg,signal,name==='work_list')
  const store=this.store
  const path=name==='work_test'?'.':pathKey(arg.path)
  const key=path.toLowerCase()
  if(name!=='work_test'&&!allowed(p.reads,path))throw miss()
  const file=locate(p.root,path,name==='work_create')
  if(name==='work_read'){
   if(isDocument(path)){
    const {bytes,digest}=readSource(file)
    const data=await readDocument(bytes,path,arg,signal)
    signal.throwIfAborted();fresh()
    const {start,end,location}=data
    if(start&&end){
     context.sources??=[]
     if(!context.sources.some(row=>row.path===path&&row.digest===digest&&row.location===location&&row.start===start&&row.end===end))
      context.sources.push({path,digest,location,project:hash(p.root.toLowerCase()),start,end})
    }
    return path+'\n'+data.text
   }
   const {text,digest}=readText(file)
   const start=clamp(arg.start,1,5000000,1),count=clamp(arg.lines,1,240,120)
   const lines=text.replace(/^\uFEFF/,'').split(/\r?\n/)
   check(start<=lines.length,'读取起点超出文件行数。')
   const local=lines.slice(start-1,start+count-1)
   const excerpt=local.map((s,i)=>String(i+start)+'  '+s).join('\n').slice(0,15000)
   const end=start+excerpt.split('\n').length-1
   if(local.join('').trim()&&excerpt.replace(/(?:^|\n)\d+  /g,'').trim()){
    seen.set(key,digest)
    context.sources??=[]
    if(!context.sources.some(row=>row.path===path&&row.digest===digest&&row.start===start&&row.end===end))
     context.sources.push({path,digest,project:hash(p.root.toLowerCase()),start,end})
   }
   return path+' 共 '+lines.length+' 行\n'+excerpt
  }
   const release=await this.turn(context,p.root)
   try{
    fresh();signal.throwIfAborted()
    locate(p.root,path,name==='work_create')
  if(name==='work_test'){
   if(!p.tests.includes(arg.preset))throw miss('此测试不在授权清单内。')
   const label=presets[arg.preset],id=store.receipt(t,label,JSON.stringify({n:t.n,attempt:t.attempt,root:p.root,label}))
    this.generation(p.root)
   try{
    const [exe,argv]=testCmd(arg.preset)
    const workEnv={}
    for(const k of ['USERPROFILE','APPDATA','LOCALAPPDATA','HOME','JAVA_HOME','GOPATH','GOROOT','GOCACHE','DOTNET_ROOT','MAVEN_HOME','PYTHONHOME','VIRTUAL_ENV'])if(process.env[k])workEnv[k]=process.env[k]
    const r=await executeProgram(exe,argv,p.root,signal,{seconds:180,env:{...workEnv,GOPROXY:'off',GOTOOLCHAIN:'local',npm_config_offline:'true'}})
    const output=r.stdout+'\n'+r.stderr
    const empty=r.code===0&&(/(?:^|\n)[ℹ#\s]*tests\s+0(?:\s|$)|no tests (?:ran|found|to run)|没有可用测试|未找到测试|no test is available/i.test(output)||(['go','goall'].includes(arg.preset)&&/\[no test files\]/i.test(output)&&!/^ok\s/m.test(output)))
    const proof=label+' · 退出码 '+String(r.code)+(empty?' · 没有可执行测试':'')
    const pass=r.code===0&&!empty
    store.settle(id,empty?'empty':pass?'ok':'failed',proof)
    context.testRuns??=new Map()
    context.testRuns.set(arg.preset,{proof,pass,empty,at:this.generation(p.root)})
    context.tested=pass;context.lastTest=proof
    return proof+'\n'+cut(r.stdout+'\n'+r.stderr,9000)+(r.limited?'\n输出已截断':'')
   }catch(e){store.settle(id,e.code==='TOOL_START'?'failed':'unknown','请在重试前核对项目状态');throw e}

  }
  if(!allowed(p.writes,path))throw miss('此文件不在本项允许修改的范围内。')
  const adding=name==='work_create'
  let next,before=''
  if(adding){
   check(!existsSync(file),'文件已经存在，未覆盖。','CHANGED')
   check(typeof arg.content==='string'&&arg.content.length,'请提供文件内容。')
   next=arg.content
  }else{
   const {text,digest}=readText(file)
   if(!seen.has(key))throw new UserError('修改前需要先调用 work_read 读取此文件。','READ_FIRST')
   check(seen.get(key)===digest,'文件已被其他操作改动。请重新核对后继续。','CHANGED')
   before=text
   const newline=text.includes('\r\n')?'\r\n':'\n'
   const adapt=s=>s.replace(/\r?\n/g,newline)
   check(typeof arg.before==='string'&&arg.before.length>0&&typeof arg.after==='string','需提供原始片段和替换文本。')
   const from=adapt(arg.before),to=adapt(arg.after)
   check(from!==to&&text.indexOf(from)>=0&&text.indexOf(from)===text.lastIndexOf(from),'旧文本不匹配或不唯一，请读取更完整的片段再试。','MATCH')
   next=text.replace(from,()=>to)
   check(next.trim().length,'禁止将整个文件清空。','SCOPE')
  }
  check(Buffer.byteLength(next)<=3*1024*1024&&!next.includes('\0'),'输出仅支持不超过 3 MB 的文本。')
  fresh();signal.throwIfAborted()
  const digest=hash(next),id=store.receipt(t,(adding?'创建 ':'修改 ')+path,JSON.stringify([path,hash(before),digest,t.revision]))
  try{
   if(!adding){
    const old=ensure(join(store.data,'file-history',t.batch))
    writeFileSync(join(old,id+'.original'),before,{flag:'wx'})
    const temp=file+'.'+uuid()+'.tmp'
    writeFileSync(temp,next,{flag:'wx'})
    locate(p.root,path)
    check(hash(readFileSync(file))===hash(before),'文件发生并行修改，写入已暂停。','CHANGED')
    renameSync(temp,file)
   }else{
    mkdirSync(dirname(file),{recursive:true});locate(p.root,path,true);writeFileSync(file,next,{flag:'wx'})
   }
   check(hash(readFileSync(file))===digest,'无法核对写入结果。','UNCERTAIN')
    this.markEdit(p.root)
    seen.set(key,digest);context.wrote=true;context.tested=undefined
   store.settle(id,'ok',digest)
   return (adding?'已创建并核对 ':'已修改并核对 ')+path+' · SHA-256 '+digest.slice(0,16)
  }catch(e){store.settle(id,'unknown','请核对 '+path+' 后再继续。');throw new UserError('需要核对文件写入结果，未自动重试。','UNCERTAIN')}
   }finally{release()}
 }
}
