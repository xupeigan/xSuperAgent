// Private worker. Decode only a checked pack, off the same thread as active chats.
// New caches always use a fresh directory. A failed prepare never becomes the active cache.
import {parentPort,workerData} from 'node:worker_threads'
import {openSync,readSync,closeSync,lstatSync,readFileSync,writeFileSync,existsSync,mkdirSync,mkdtempSync,readdirSync,realpathSync,createReadStream,createWriteStream} from 'node:fs'
import {join,resolve,dirname,sep} from 'node:path'
import {createHash} from 'node:crypto'
import {createInflateRaw,inflateRawSync} from 'node:zlib'
import {pipeline} from 'node:stream/promises'
import {Transform} from 'node:stream'

const check=(condition,reason='PACK_INVALID')=>{if(!condition)throw Error(reason)}
const hash=b=>createHash('sha256').update(b).digest('hex')
const regular=(path,dir=false)=>{
 const s=lstatSync(path)
 check(!s.isSymbolicLink()&&(dir?s.isDirectory():s.isFile()&&s.nlink===1))
 return s
}
function under(root,item){
 check(typeof item==='string'&&item.length>0&&item.length<600&&!/[:\\*?"<>|\x00-\x1f]/.test(item))
 check(!item.split('/').some(p=>!p||p==='.'||p==='..'||/[. ]$/.test(p)))
 const full=resolve(root,item)
 check(full.startsWith(resolve(root)+sep))
 return full
}
async function hashFile(file){
 const h=createHash('sha256')
 for await(const chunk of createReadStream(file,{highWaterMark:512*1024}))h.update(chunk)
 return h.digest('hex')
}
async function valid(root,rows){
 try{
  regular(root,true)
  const entries=new Set(rows.map(r=>r[0]))
  const walk=dir=>{
   for(const item of readdirSync(dir,{withFileTypes:true})){
    check(!item.isSymbolicLink())
    const n=dir+'/'+item.name
    if(item.isDirectory())walk(n)
    else check(entries.has(n.slice(root.length+1)))
   }
  }
  walk(root)
  for(const [name,,size,expected]of rows){
   const file=under(root,name)
   check(regular(file).size===size)
   check((size<2**20?hash(readFileSync(file)):await hashFile(file))===expected)
  }
  return true
 }catch{return false}
}
async function prepare(group,where,cache){
 const source=join(where,'mini-'+group+'.pack')
 const index=join(where,'mini-index.json')
 regular(index)
 const raw=readFileSync(index)
 check(hash(raw)==='42bbef643c9179255a9c6b3eec7fac97573ca1436da0bcce14b1e3380dfcccf5')
 const descriptor=JSON.parse(raw.toString('utf8'))
 check(descriptor.format===1&&descriptor.version==='0.2.1')
 const {entries,bytes,hash:expected,expanded}=descriptor.packs[group]
 check(/^[a-f0-9]{64}$/.test(expected)&&entries.length>10&&entries.length<8000&&expanded<700*1024*1024)
 check(regular(source).size===bytes)
 mkdirSync(cache,{recursive:true});regular(cache,true)
 check(realpathSync(cache).toLowerCase()===resolve(cache).toLowerCase())
 const prefix=group+'-'+expected.slice(0,20)+'-'
 const directoryList=readdirSync(cache).filter(n=>n.startsWith(prefix)&&n.length===prefix.length+6)
 for(const n of directoryList.slice(-8).reverse()){
  const dir=join(cache,n)
  if(await valid(dir,entries))return dir
 }
 check(await hashFile(source)===expected)
 const dir=mkdtempSync(join(cache,prefix))
 const fd=openSync(source,'r')
 let pos=0,total=0
 try{
  for(const [name,packed,size,digest] of entries){
   check(Number.isSafeInteger(packed)&&packed>0&&pos+packed<=bytes&&Number.isSafeInteger(size)&&size>=0&&total+size<=expanded)
   const dest=under(dir,name)
   mkdirSync(dirname(dest),{recursive:true})
   check(realpathSync(dirname(dest)).toLowerCase()===dirname(dest).toLowerCase())
   if(size<=2**20&&packed<=2**21){
    const chunk=Buffer.allocUnsafe(packed)
    check(readSync(fd,chunk,0,packed,pos)===packed)
    const raw=inflateRawSync(chunk,{maxOutputLength:size+1})
    check(raw.length===size&&hash(raw)===digest)
    writeFileSync(dest,raw,{flag:'wx'})
   }else{
    const h=createHash('sha256')
    let length=0
    const watch=new Transform({transform(chunk,enc,cb){
     length+=chunk.length
     if(length>size)return cb(Error('PACK_INVALID'))
     h.update(chunk);cb(null,chunk)
    }})
    await pipeline(createReadStream(source,{start:pos,end:pos+packed-1}),createInflateRaw(),watch,createWriteStream(dest,{flags:'wx'}))
    check(length===size&&h.digest('hex')===digest)
   }
   total+=size;pos+=packed
  }
 }finally{closeSync(fd)}
 check(pos===bytes&&total===expanded)
 return dir
}
if(parentPort){
 const {where,cache,group}=workerData
 try{
  check(['base','voice'].includes(group))
  const folder=await prepare(group,where,cache)
  parentPort.postMessage({folder})
 }catch(e){
  parentPort.postMessage({error:e.code==='ENOSPC'?'DISK':e.code==='EACCES'||e.code==='EPERM'?'PERMISSION':e.code==='ENOENT'?'MISSING':'PACK'})
 }
}
