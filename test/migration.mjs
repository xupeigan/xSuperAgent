// Launch two verified local builds against one new synthetic profile.
// No real profile, copied prompts, credentials, or outbound model requests are used.
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {join,resolve,basename,dirname} from 'node:path'
import {mkdtempSync,readFileSync,writeFileSync,readdirSync,existsSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {createHash} from 'node:crypto'
import {Models} from '../core/models.mjs'
import {version} from '../core/lib.mjs'
import assert from 'node:assert/strict'

assert.ok(process.argv[2]&&process.argv[3],'Pass two trusted local SuperAgent.exe paths, first previous then current, both with their release.json alongside')
const [old,next]=process.argv.slice(2,4).map(p=>resolve(p))
for(const f of [old,next])assert.equal(basename(f),'SuperAgent.exe')
const q=mkdtempSync(join(process.env.WB_DEV_HOME,'实际升级 ')),data=join(q,'PersonalHarness')
const note=join(q,'verification.txt')
const env={...process.env,PH_VERIFY_ROOT:q}
for(const k of Object.keys(env))if(k.startsWith('WB_')||k==='DSH_PATH'||k==='DSH_HOME'||k==='PLAYWRIGHT_MJS')delete env[k]
for(const n of ['test-scope','test-chat','hold-open'])writeFileSync(join(q,n+'.txt'),'Synthetic sample only')
const hash=p=>createHash('sha256').update(readFileSync(p)).digest('hex')
const manifest=exe=>{
 const m=JSON.parse(readFileSync(join(dirname(exe),'release.json'),'utf8'))
 assert.match(m.version,/^\d+\.\d+\.\d+$/)
 assert.match(m.layer,/^[a-f\d]{64}$/)
 assert.equal(hash(exe),m.sha256,'EXE and its release.json do not match')
 return m
}
const prior=manifest(old),target=manifest(next)
assert.equal(target.version,version)
assert.notEqual(prior.version,target.version,'Use two distinct application versions for the database backup check')
const result={from:prior.version,to:version,sourceHash:prior.sha256,targetHash:target.sha256,
 layerChanged:prior.layer!==target.layer,runs:[]}
const checkDB=path=>{
 const db=new DatabaseSync(path,{readOnly:true})
 try{
  assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok')
  const tasks=db.prepare('SELECT id,state,n FROM tasks ORDER BY n').all()
  const release=JSON.parse(db.prepare("SELECT doc FROM settings WHERE key='release'").get().doc)
  const id=db.prepare('SELECT id FROM batches').get().id
  const extra=db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='health'").get()
  return {release,id,tasks,health:!!extra}
 }finally{db.close()}
}
const go=async(exe,want,kind,which)=>{
 let trace=''
 const n=existsSync(note)?readFileSync(note,'utf8').length:0
 const child=spawn(exe,[],{cwd:q,env,windowsHide:true,stdio:'ignore'})
 const [status]=await once(child,'exit')
 if(existsSync(note))trace=readFileSync(note,'utf8').slice(n)
 console.log(want,kind,status,trace.split(/\r?\n/).filter(s=>/Runtime|Demo |SUCCESS|ERROR|Service exited/.test(s)))
 assert.equal(status,0)
 assert.ok(trace.includes('Runtime '+want+' '+kind+' '))
 assert.ok(trace.includes('Demo "'+which+'"')&&trace.includes('QA_SUCCESS')&&trace.includes('Service exited True'))
 if(which==='started')assert.ok(trace.includes('ORIGINAL_CHAT_OK'))
 const elapsed=Number(trace.match(/Runtime [^ ]+ [a-z]+ (\d+) ms/)[1])
 result.runs.push({version:want,cache:kind,cacheMs:elapsed,visible:which})
 return checkDB(join(data,'tasks.sqlite'))
}
console.log('Isolated trial',q)
const before=await go(old,prior.version,'prepare','started')
assert.equal(before.release,prior.version)
assert.equal(before.tasks.length,6);assert.ok(before.tasks.every(x=>x.state==='done'))
const history=join(data,'harness','sessions')
const logs=readdirSync(history,{recursive:true}).filter(p=>p.endsWith('.zstd')||p.endsWith('.jsonl'))
assert.ok(logs.length>0)
const prev=logs.map(p=>[p,hash(join(history,p))])
const legacy=new Models(data)
const id=legacy.save({label:'用户本地示例',protocol:'openai',endpoint:'http://127.0.0.1:49139/v1',model:'no-outbound'})
const catalog=join(data,'settings','models.json')
const original=hash(catalog)
const after=await go(next,version,result.layerChanged?'prepare':'upgrade','restored')
assert.equal(after.release,version);assert.ok(after.health)
assert.deepEqual(after.tasks,before.tasks);assert.equal(after.id,before.id)
assert.equal(hash(catalog),original);assert.equal(new Models(data).get(id).model,'no-outbound')
const backups=join(data,'backups')
const names=readdirSync(backups)
assert.equal(names.length,1)
const saved=join(backups,names[0])
assert.equal(hash(join(saved,'models.json')),original)
assert.deepEqual(checkDB(join(saved,'tasks.sqlite')),before)
assert.equal(JSON.parse(readFileSync(join(saved,'version.json'))).version,prior.version)
const again=await go(next,version,'cached','restored')
assert.deepEqual(again,after);assert.deepEqual(readdirSync(backups),names)
assert.ok(prev.every(([p,h])=>existsSync(join(history,p))&&hash(join(history,p))===h))
assert.ok(existsSync(join(data,'progress',before.id,'进度.md')))
Object.assign(result,{previousHistoryFiles:logs.length,unchangedTasks:after.tasks.length,previousModelConfig:true,autoBackup:true,launchAgain:true})
writeFileSync(join(q,'migration.json'),JSON.stringify(result,null,2))
console.log('PASS',JSON.stringify(result))
