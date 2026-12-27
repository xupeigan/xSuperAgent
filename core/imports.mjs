import {posix,extname} from 'node:path'
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads'
import {check,requires,UserError,oneLine,cut} from './lib.mjs'
const MAX_ROWS=4000, MAX_COLS=120, MAX_TEXT=3200000
function decode(raw){
 if(raw[0]===0xff&&raw[1]===0xfe)return new TextDecoder('utf-16le').decode(raw)
 if(raw[0]===0xfe&&raw[1]===0xff)return new TextDecoder('utf-16be').decode(raw)
 try{return new TextDecoder('utf-8',{fatal:true}).decode(raw)}catch{return new TextDecoder('gb18030').decode(raw)}
}
export function delimited(text,mode='auto'){
 const t=text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n')
 check(t.length<=MAX_TEXT,'清单内容过长，请拆成几批导入。')
 const sample=t.split('\n').slice(0,5).filter(x=>x.trim())
 let sep=mode==='csv'?',':mode==='tab'?'\t':null
 if(mode==='auto'||mode==='csv'){
  if(sample.some(x=>x.includes('\t')))sep='\t'
  else if(sample.length&&sample.every(x=>x.includes(';'))&&!sample[0].includes(','))sep=';'
  else if(mode==='auto'&&sample.length>1&&sample.every(x=>x.includes(','))&&/编号|标题|问题|任务|id\b|title/i.test(sample[0]))sep=','
 }
 if(!sep){
  const r=t.split('\n').map((line,i)=>({row:i+1,cells:[line.trim()]})).filter(r=>r.cells[0])
  check(r.length<=MAX_ROWS,'单次最多预览 4000 行。');return r
 }
 let row=1,first=1,quote=false,cell='',cells=[]
 const rows=[]
 const append=()=>{check(cells.length<MAX_COLS,'最多识别 120 列。');cells.push(cell.trim());cell=''}
 for(let i=0;i<=t.length;i++){
  const c=t[i]??'\n'
  if(c==='"'&&(quote||!cell.length)){
   if(quote&&t[i+1]==='"'){cell+='"';i++}else quote=!quote
  }else if(!quote&&c===sep)append()
  else if(!quote&&c==='\n'){
   append()
   if(cells.some(Boolean))rows.push({row:first,cells})
   check(rows.length<=MAX_ROWS,'最多预览 4000 行，请拆分清单。')
   cells=[];first=row+1
  }else cell+=c
  if(c==='\n')row++
 }
 check(!quote,'CSV 引号未闭合，请检查包含换行的单元格。')
 return rows
}
export function parseXml(arr,handlers){
 const {SaxesParser}=requires('saxes')
 check(arr,'工作簿缺少必要的表格文件。')
 const parser=new SaxesParser()
 parser.on('doctype',()=>{throw new UserError('不支持包含外部声明的表格。')})
 parser.on('opentag',el=>handlers.open?.(el.name.split(':').at(-1),el.attributes))
 parser.on('closetag',el=>handlers.close?.(el.name.split(':').at(-1)))
 for(const event of ['text','cdata'])parser.on(event,t=>handlers.text?.(t))
 parser.write(decode(arr)).close()
}
export function workbook(raw,index=0){
 const {unzipSync}=requires('fflate')
 check(raw.length<=12*1024*1024,'XLSX 文件上限为 12 MB。')
 let sum=0
 const safe=f=>{check(f.originalSize<=20*1024*1024&&(sum+=f.originalSize)<40*1024*1024,'工作表解压后过大，请先导出 CSV。');return true}
 const files=unzipSync(raw,{filter:f=>/^xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml)$/i.test(f.name)&&safe(f)})
 const rel=new Map(),sheets=[]
 parseXml(files['xl/_rels/workbook.xml.rels'],{open:(tag,a)=>{
  if(tag==='Relationship'&&a.TargetMode!=='External'&&a.Target)rel.set(a.Id,posix.resolve('/xl',a.Target).slice(1))
 }})
 parseXml(files['xl/workbook.xml'],{open:(tag,a)=>{
  if(tag!=='sheet')return
  const target=rel.get(a['r:id'])
  if(target?.startsWith('xl/worksheets/')&&target.endsWith('.xml'))sheets.push({name:cut(a.name,120),target})
 }})
 const sheet=sheets[index]
 check(sheet,'工作簿中找不到所选工作表。')
 const str=[]
 if(files['xl/sharedStrings.xml']){
  let take=false,capture=false,v=''
  parseXml(files['xl/sharedStrings.xml'],{open:t=>{if(t==='si'){take=true;v=''}if(t==='t'&&take)capture=true},
   close:t=>{if(t==='t')capture=false;if(t==='si'){str.push(v);take=false;check(str.length<250000,'共享文本数量过多。')}},
   text:s=>{if(capture)v+=s}})
 }
 const xml=unzipSync(raw,{filter:f=>f.name===sheet.target&&safe(f)})[sheet.target]
 const rows=[]
 let n=0,cells,fmt='',col=0,v='',capture=false,chars=0,hasFormula=false
 parseXml(xml,{open:(t,a)=>{
  if(t==='row'){cells=[];n=Number(a.r)||n+1}
  if(t==='c'&&cells){
   const letters=a.r?.match(/^[A-Z]+/)?.[0]
   col=letters?[...letters].reduce((s,ch)=>s*26+ch.charCodeAt(0)-64,0)-1:cells.length
   fmt=a.t;v=''
  }
  if(t==='f')hasFormula=true
  if(t==='v'||t==='t')capture=true
 },text:s=>{if(capture)v+=s},close:t=>{
  if(t==='v'||t==='t')capture=false
  if(t==='c'&&cells&&v!==''){
   check(col>=0&&col<MAX_COLS,'所用列超过 120 列，建议选择需要的列另存 CSV。')
   const val=(fmt==='s'?str[Number(v)]??'':v).trim()
   chars+=val.length;check(chars<MAX_TEXT,'单张表文本过长。')
   while(cells.length<=col)cells.push('')
   cells[col]=val
  }
  if(t==='row'&&cells){
   if(cells.some(Boolean))rows.push({row:n,cells})
   check(rows.length<=MAX_ROWS,'最多预览 4000 行。');cells=null
  }
 }})
 return {rows,sheets:sheets.map(s=>s.name),sheet:index,hasFormula}
}
export function parseFile(raw,name='tasks.txt',index=0){
 const ext=extname(name).toLowerCase()
 if(ext==='.xlsx')return workbook(raw,index)
 check(['.csv','.tsv','.txt','.md','.log'].includes(ext),'支持 XLSX、CSV、TSV 和纯文本。旧版 XLS 请另存为 XLSX。')
 return {rows:delimited(decode(raw),ext==='.csv'?'csv':ext==='.tsv'?'tab':'lines'),sheets:[],sheet:0}
}
export async function parseOffThread(raw,name,index=0){
 return new Promise((resolve,reject)=>{
  const w=new Worker(new URL('./imports.mjs',import.meta.url),{workerData:{type:'table',raw,name,index},resourceLimits:{maxOldGenerationSizeMb:192}})
  const timer=setTimeout(()=>{w.terminate();reject(new UserError('读取时间过长，请缩小文件。'))},15000)
  w.on('message',v=>{clearTimeout(timer);if(v.error)reject(new UserError(v.error));else resolve(v.result)})
  w.on('error',()=>{clearTimeout(timer);reject(new UserError('解析失败，请确认清单格式。'))})
  w.on('exit',c=>{clearTimeout(timer);if(c)reject(new UserError('清单超过处理上限。'))})
 })
}
if(!isMainThread&&workerData?.type==='table'){
 try{parentPort.postMessage({result:parseFile(workerData.raw,workerData.name,workerData.index)})}
 catch(e){parentPort.postMessage({error:e instanceof UserError?e.message:'无法解析清单。请检查文件格式、密码和工作表。'})}
}
export function csvCell(s){
 let v=String(s??'').replace(/\u0000/g,'')
 if(/^\s*[=+\-@\t\r]/.test(v))v="'"+v
 return '"'+v.replaceAll('"','""')+'"'
}
