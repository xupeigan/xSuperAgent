// Offline preflight. Reads candidate files as data, without loading the candidate's code.
// Run the browser and native tests as well before releasing a new version.
import {readFileSync,readdirSync,existsSync,writeFileSync} from 'node:fs'
import {resolve,join,dirname} from 'node:path'
import {fileURLToPath} from 'node:url'
const base=dirname(dirname(fileURLToPath(import.meta.url)))
const read=p=>readFileSync(p,'utf8')
const load=p=>JSON.parse(read(p))
const args=process.argv.slice(2)
const report=args.indexOf('--report'),compare=args.includes('--compare')
const root=resolve(args[0]&&!args[0].startsWith('--')?args[0]:process.env.WB_DEPS||base)
const pkgs=join(root,'node_modules','@deepseek-ai')
const pins=load(join(base,'package.json')).dependencies
const findings=[],candidates=[],changes=[]
const inspect=(label,ok,where)=>{findings.push({label,ok:!!ok,where});console.log(ok?'OK':'REVIEW',label,ok?'':where)}
for(const [name,wanted] of Object.entries(pins)){
 if(!name.startsWith('@deepseek-ai/'))continue
 const file=join(root,'node_modules',name,'package.json')
 let actual='missing'
 try{actual=load(file).version}catch{}
 if(actual!==wanted)changes.push(name+'　'+wanted+' → '+actual)
 candidates.push(actual)
 inspect(name+' '+actual,actual!=='missing'&&actual===candidates[0]&&(compare||actual===wanted&&wanted===pins['@deepseek-ai/dsh']),'package.json / pnpm-lock.yaml')
}
const checks=[
 ['dsh','bin.js',[], 'host.mjs · CLI'],
 ['dsh-llm','index.js',['llm/stream','streamWithRegistration','adapterStream'],'reissue.mjs · cross-protocol fallback'],
 ['dsh-llm-pi-ai','index.js',['llm-pi-ai/request-headers','sessionId'],'plugin.mjs · per-call routing'],
 ['dsh-tool-fs','index.js',['workingDirectory.ensure','readBytes','readLimit','applyPatch'],'host.mjs · supervisor read-only tools'],
 ['dsh-tool-fs-search','index.js',['sampleOverCapGlobResults'],'host.mjs · workspace search'],
 ['dsh-agent-preset','index.js',['plugins'],'host.mjs · supervisor preset'],
 ['dsh-compaction-basic','index.js',[],'host.mjs · history'],
 ['dsh-message-quotes','client.js',['conversation.chat.selection-actions','readText','clearSelection'],'client.js · native selection'],
 ['dsh-client-ui-conversation','client.js',['captureInsertion','insertText','draftRev','data-lexical-editor'],'client.js · draft'],
 ['dsh-client-ui-chat','client.js',['data-chat-flow','data-chat-flow-kind','data-chat-turn','assistant-step','data-chat-history'],'client.js · history'],
 ['dsh-api-session-controller','client.js',['bufferOlder','loadOlder','getSnapshot'],'client.js · history release'],
 ['dsh-client-ui-sidebar','client.js',['sidebar.session.action'],'client.js · new chat action'],
 ['dsh-client-modules','index.js',['clientPath','dsh.client'],'package.json · extension registration']
]
for(const [name,path,keys,where] of checks){
 let src=''
 try{src=read(join(pkgs,name,'lib',path))}catch{}
 const lost=keys.filter(k=>!src.includes(k))
 inspect(name+' · '+(lost.join(',')||'surface'),src.length>0&&!lost.length,where)
}
const plugin=load(join(base,'adapters','deepseek','package.json'))
for(const dep of plugin.dsh.client.inject){
 inspect('client dependency '+dep,existsSync(join(root,'node_modules',dep,'package.json')),'adapters/deepseek/package.json')
}
const boundary=[]
for(const name of readdirSync(join(base,'core'))){
 if(['bridge.mjs','dsh.mjs','runtime.mjs','server.mjs'].includes(name))continue
 const raw=read(join(base,'core',name))
 if(/@deepseek-ai\/|adapters\/deepseek|data-chat-flow|\/(?:bridge|runtime|server|dsh)\.mjs|llm-pi-ai\/|0\.3\.0-rc\.4/.test(raw))boundary.push(name)
}
for(const name of readdirSync(join(base,'web')).filter(n=>n.endsWith('.js'))){
 const raw=read(join(base,'web',name))
 if(/@deepseek-ai\/|adapters\/deepseek|data-chat-flow|__ModuleLoader__|llm-pi-ai\/|conversation\.chat\.selection-actions/.test(raw))boundary.push('web/'+name)
}
const bridge=read(join(base,'native','Handoff.cs'))
inspect('native handoff delegates to adapter',bridge.includes('personalWorkbench')&&!/querySelector|data-lexical-editor|探索未至之境/.test(bridge),'adapters/deepseek/client.js · handoff')
inspect('domain modules independent of DSH UI and SDK',!boundary.length,boundary.join('; '))
const issues=findings.filter(f=>!f.ok)
if(report!==-1){
 const lines=['# DeepSeek Harness 适配检查','','上游 '+candidates[0]+'　·　当前锁定 '+pins['@deepseek-ai/dsh']+'　·　模式 '+(compare?'候选比对':'正式版本核验'),'',
  '通过 '+(findings.length-issues.length)+' / '+findings.length+' 项。'+(issues.length?'先检查表中的“需适配”项。':'还需运行原版窗口、模型接口、任务接续与打包检查。'),'']
 if(changes.length)lines.push('## 版本差异','',...changes.map(t=>'- '+t),'','比对允许版本不同。正式发布前应同步变更三项版本和锁文件。','')
 lines.push('## 检查结果','','| 检查项 | 结果 | 涉及文件或接口 |','|---|---|---|',
 ...findings.map(r=>'| '+r.label.replaceAll('|','／')+' | '+(r.ok?'通过':'需适配')+' | '+(r.where||'—')+' |'),
 '','这里只读取候选目录现有文件。没有安装依赖、导入候选代码或修改个人数据。','')
 writeFileSync(resolve(args[report+1]),lines.join('\n'),{flag:'wx'})
}
if(issues.length){console.error('REVIEW required for',issues.length,'of',findings.length);process.exitCode=1}
else console.log('PASS',findings.length,'static checks.',compare?'Candidate only.':'Pinned release.','Run dynamic and packaged tests before shipping.')
