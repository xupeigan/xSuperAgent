// Shared, read-only document excerpts. No Office process, field execution, or external links.
import {extname,posix} from 'node:path'
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads'
import {check,clamp,oneLine,requires,UserError} from './lib.mjs'
import {workbook,parseXml} from './imports.mjs'

export const isDocument=path=>/\.(?:xlsx|docx|pptx)$/i.test(path)
export const documentSize=12*1024*1024
const unsupported='支持未加密的 XLSX、DOCX 和 PPTX 正文。'
const limit=12000
function member(bytes,name){
 const {unzipSync}=requires('fflate')
 let entries=0
 const parts=unzipSync(bytes,{filter:f=>{
  if(f.name!==name)return false
  check(!entries++&&f.originalSize<=12*1024*1024,'文档部分重复或过大。')
  return true
 }})
 check(parts[name],unsupported)
 return parts[name]
}
function presentation(bytes,number){
 const ids=[],rel=new Map()
 parseXml(member(bytes,'ppt/presentation.xml'),{open:(tag,a)=>{
  if(tag==='sldId'&&a['r:id'])ids.push(a['r:id'])
 }})
 parseXml(member(bytes,'ppt/_rels/presentation.xml.rels'),{open:(tag,a)=>{
  if(tag==='Relationship'&&a.TargetMode!=='External'&&a.Target)rel.set(a.Id,posix.resolve('/ppt',a.Target).slice(1))
 }})
 const part=rel.get(ids[number-1])
 check(/^ppt\/slides\/slide[0-9]+\.xml$/.test(part||''),'找不到该幻灯片。请核对页码。')
 return {xml:member(bytes,part),pages:ids.length}
}
function paragraphs(xml){
 const rows=[]
 let skip=0,take=false,line='',count=0
 const omit=new Set(['del','moveFrom','instrText','delText','drawing','pict','object','sdtPr','fldSimple','hidden'])
 parseXml(xml,{open:tag=>{
  if(omit.has(tag))skip++
  if(skip)return
  if(tag==='t')take=true
  if(tag==='tab'||tag==='br')line+=' '
 },text:part=>{
  if(skip||!take)return
  count+=part.length
  check(count<=3200000,'文档正文过长。')
  line+=part
 },close:tag=>{
  if(omit.has(tag))skip--
  if(skip)return
  if(tag==='t')take=false
  if(tag==='p'){
   const text=line.replace(/\s+/g,' ').trim()
   if(text)rows.push(text)
   check(rows.length<=100000,'文档段落过多。')
   line=''
  }
 }})
 return rows.map((value,i)=>({n:i+1,value}))
}
function excerpt(bytes,ext,params){
 const number=clamp(params.page,1,1000000,1)
 const from=clamp(params.start,1,5000000,1),take=clamp(params.lines,1,240,80)
 let rows,location,summary
 if(ext==='.xlsx'){
  const values=workbook(bytes,number-1)
  const names=values.sheets.slice(0,25).map((s,i)=>(i+1)+' '+oneLine(s,52))
  location='工作表 '+number+'「'+oneLine(values.sheets[number-1],70)+'」行'
  summary='共 '+values.sheets.length+' 张表（'+names.join(' / ')+(values.sheets.length>25?' …':'')+'）。仅显示单元格存储值，不计算公式。'
  rows=values.rows.map(row=>({n:row.row,value:row.cells.map(x=>x.replace(/[\r\n\t]+/g,' ')).join('\t')}))
 }else{
  const slides=ext==='.pptx'
  check(slides||ext==='.docx'&&number===1,unsupported)
  const {xml,pages}=slides?presentation(bytes,number):{xml:member(bytes,'word/document.xml')}
  rows=paragraphs(xml)
  location=slides?'幻灯片 '+number+' 段落':'正文段落'
  summary=(slides?'共 '+pages+' 页。':'')+'仅显示正文文字，段号按非空段落计。'
 }
 const eligible=rows.filter(r=>Number.isSafeInteger(r.n)&&r.n>=from)
 let content='',last=0,used=0,truncated=false
 for(const row of eligible.slice(0,take)){
  const line=String(row.n)+'  '+row.value+'\n'
  if(content.length+line.length>limit){
   if(content)break
   content=line.slice(0,limit)+'…\n';truncated=true
  }else content+=line
  used++
  last=row.n
 }
 const next=eligible[used]?.n
 const footer=(truncated?'本行过长，已截断。':'')+(next?'继续读取请从 '+next+' 开始。':'')
 const result=[summary,location,content||'此范围无可读取的正文。',footer].filter(Boolean).join('\n')
 return {text:result,location,start:eligible[0]?.n||0,end:last}
}
export function readDocument(bytes,path,options={},signal){
 signal?.throwIfAborted()
 check(isDocument(path)&&bytes?.length>0&&bytes.length<=documentSize,'请选择不超过 12 MiB 的 XLSX、DOCX 或 PPTX 文件。')
 const {page,start,lines}=options
 for(const n of [page,start,lines])check(n===undefined||Number.isSafeInteger(n)&&n>0,'页码、起点和行数使用从 1 开始的正整数。')
 return new Promise((resolve,reject)=>{
  const worker=new Worker(new URL('./documents.mjs',import.meta.url),{
   workerData:{type:'document',bytes,ext:extname(path).toLowerCase(),params:{page,start,lines}},
   resourceLimits:{maxOldGenerationSizeMb:192},
   execArgv:[]
  })
  let done=false
  const finish=(err,result)=>{
   if(done)return
   done=true
   clearTimeout(timer)
   signal?.removeEventListener('abort',cancel)
   worker.terminate().catch(()=>{})
   if(err)reject(err)
   else resolve(result)
  }
  const cancel=()=>finish(signal.reason||new UserError('已停止读取。'))
  const timer=setTimeout(()=>finish(new UserError('读取时间过长，请缩小文档。')),15000)
  signal?.addEventListener('abort',cancel,{once:true})
  worker.once('message',msg=>finish(msg.error?new UserError(msg.error):null,msg.result))
  worker.once('error',()=>finish(new UserError('文档过大或无法解析。')))
  worker.once('exit',()=>finish(new UserError('文档读取已中断。')))
 })
}
if(!isMainThread&&workerData?.type==='document'){
 try{parentPort.postMessage({result:excerpt(workerData.bytes,workerData.ext,workerData.params)})}
 catch(e){parentPort.postMessage({error:e instanceof UserError?e.message:unsupported})}
}
