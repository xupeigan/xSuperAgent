'use strict'
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)]
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const short=(s,n=100)=>{s=String(s||'');return s.length>n?s.slice(0,n)+'…':s}
const apiKey=location.hash.slice(1)||sessionStorage.getItem('session')
if(location.hash){sessionStorage.setItem('session',apiKey);history.replaceState({},'',location.pathname)}
const native=window.chrome?.webview
const host=(op,more={})=>native?.postMessage({op,...more})
const UI={view:'home',boot:{models:[],inbox:[],templates:[],capacity:{}},list:[],pick:new Set(),filter:'all',history:[],streams:new Map(),busy:false,wide:false,homeSkip:0,archive:false,current:null,task:null,seed:0,modal:null,command:'',search:'',reply:'',config:null}
const on={},views={},events={},hooks={}
const qv=(name,def='')=>document.getElementById(name)?.value??def
const qc=name=>!!document.getElementById(name)?.checked
const dateTime=stamp=>new Date(stamp).toLocaleString('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false})
const selected=(a,b)=>String(a)===String(b)?' selected':''
const checked=b=>b?' checked':''
const disabled=b=>b?' disabled':''
const btn=(action,text,ico='',cls='',more='')=>`<button type="button" data-go="${esc(action)}" class="${cls}" ${more}>${icon(ico)}${esc(text)}</button>`
const ib=(act,title,i)=>btn(act,'',i,'icon',`title="${esc(title)}" aria-label="${esc(title)}"`)
const field=(title,id,value='',placeholder='',extra='')=>`<label><span>${esc(title)}</span><input id="${id}" value="${esc(value)}" placeholder="${esc(placeholder)}" autocomplete="off" ${extra}></label>`
const area=(id,v,ph='',rows=3,more='')=>`<textarea id="${id}" rows="${rows}" placeholder="${esc(ph)}" ${more}>${esc(v)}</textarea>`
const combo=(id,choices,value,more='')=>`<select id="${id}" ${more}>${choices.map(([v,n])=>`<option value="${esc(v)}"${selected(v,value)}>${esc(n)}</option>`).join('')}</select>`
const dropdown=(title,id,choices,value)=>`<label><span>${esc(title)}</span>${combo(id,choices,value)}</label>`
const checkbox=(id,title,v,extra='')=>`<label class="check"><input type="checkbox" id="${id}"${checked(v)} ${extra}><span>${esc(title)}</span></label>`
const notice=(text,style='',i='info')=>`<div class="notice ${style}">${icon(i)}<span>${esc(text)}</span></div>`
const pill=(label,color='')=>`<span class="pill ${color}">${esc(label)}</span>`
const status=v=>pill(UI.boot.states?.[v]||v,v)
const models=()=>UI.boot.models.map(m=>[m.id,m.label])
const content=html=>{const node=$('#body');node.innerHTML=html}
const foot=(html='')=>$('#foot').innerHTML=html?`<div class="footwrap">${html}</div>`:''
const md=text=>{
 if(!text)return ''
 const html=marked.parse(String(text),{breaks:true,gfm:true})
 return `<div class="md">${DOMPurify.sanitize(html,{ALLOWED_TAGS:['p','b','strong','i','em','ul','ol','li','blockquote','hr','br','table','thead','tbody','tr','th','td','pre','code','h1','h2','h3','h4','del','kbd'],ALLOWED_ATTR:[],ALLOW_DATA_ATTR:false,ALLOW_ARIA_ATTR:false})}</div>`
}
let toastId
function toast(message,bad=false){
 const t=$('#toast');t.textContent=message;t.className=bad?'error':'';t.hidden=false
 clearTimeout(toastId);toastId=setTimeout(()=>{t.hidden=true},bad?5600:3100)
}
function complain(e){if(e.name!=='AbortError')toast(e.message||'操作未完成，请再试一次。',true)}
function must(v,s){if(!v)throw Error(s);return v}
async function call(op,payload={},options={}){
 const file=options.file
 const res=await fetch(file?'/import?name='+encodeURIComponent(file.name)+'&index='+(options.index||0):'/api',{method:'POST',headers:{'X-Panel':apiKey,'Content-Type':file?'application/octet-stream':'application/json'},body:file||JSON.stringify({...payload,op}),signal:options.signal})
 const x=await res.json()
 if(!x.ok)throw Object.assign(Error(x.error?.message||'操作未完成'),{code:x.error?.code})
 return x.value
}
function header(title='',back='home'){
 if(UI.unified)return surfaceHeader(title,back)
 $('#bar').innerHTML=title?`${ib(back,'返回','back')}<div class="bar-title fill truncate">${esc(title)}</div>${ib('home','委派首页','layers')}${ib('settings','模型与设置','tune')}${windowButtons()}`:`<button data-go="home" class="brand"><img src="/app.svg" alt="">Super Agent</button><span class="statusdot ${UI.boot.ready?'good':'busy'}" title="${UI.boot.ready?'引擎已连接':'引擎加载中'}"></span><div class="fill"></div>${ib('help','使用说明','help')}${ib('settings','模型与设置','tune')}${windowButtons()}`
}
function windowButtons(){return native?ib('wide',UI.wide?'还原窗口':'放大窗口',UI.wide?'collapse':'expand')+ib('collapse','关闭','close'):''}
function render(keep=false){
 const y=$('#body').scrollTop
 views[UI.view]?.()
 if(UI.unified)decorateSurface()
 $('#body').scrollTop=keep?y:0
}
function nav(view,keep=false){UI.view=view;UI.seed++;render(keep)}
function modal(title,body,{ok='确认',cancel='取消',danger=false,collect,focus,init}={}){
 const d=$('#dialog'),f=$('#modal')
 clearTimeout(toastId);$('#toast').hidden=true
 if(d.open)d.close()
 f.innerHTML=`<div class="between mb"><h2>${esc(title)}</h2>${ib('dialogCancel','关闭','close')}</div><div class="col">${body}</div><div id="modal-err" class="danger smalltext mt" hidden></div><div class="dialog-actions">${cancel?btn('dialogCancel',cancel,'','outline'):''}<button type="submit" id="modalOK" class="${danger?'danger outline':'primary'}">${esc(ok)}</button></div>`
 return new Promise(resolve=>{
  let value=false
  d.onclose=()=>{UI.modal=null;resolve(value)}
  f.onsubmit=e=>{
   e.preventDefault()
   try{value=collect?collect():true;d.close()}
   catch(err){$('#modal-err').hidden=false;$('#modal-err').textContent=err.message}
  }
  UI.modal=d;d.showModal();init?.()
  if(focus)document.getElementById(focus)?.focus()
 })
}
const confirmAction=(title,msg,ok,danger=false)=>modal(title,`<p class="pre muted">${esc(msg)}</p>`,{ok,danger})
function askText(title,ph='',value='',ok='保存'){
 return modal(title,area('responseInput',value,ph,5,'maxlength="12000" aria-label="你的要求"'),{ok,focus:'responseInput',collect:()=>must(qv('responseInput').trim(),'请输入内容。')})
}
async function choose(title,values){
 return modal(title,combo('choices',values,values[0]?.[0]),{ok:'选择',collect:()=>qv('choices')})
}
async function copy(text){
 try{await navigator.clipboard.writeText(String(text));toast('已复制')}
 catch{await modal('复制内容',area('copyInput',text,'',8,'readonly'),{ok:'关闭',cancel:'',focus:'copyInput'})}
}
async function openOutput(file,title='已保存到个人数据目录'){
 const good=await modal(title,`<div class="soft break smalltext">${esc(file)}</div><div class="hint">工作报告可能含有项目材料，分享前请先检查内容。</div>`,{ok:native?'在文件夹中查看':'复制路径',cancel:'完成'})
 if(good)native?host('reveal',{file}):await copy(file)
}
async function exportReport(format){
 const {file}=await call('export',{id:UI.current?.id,format,preview:format==='diag'?UI.diagKey:undefined})
 await openOutput(file,format==='diag'?'已导出诊断记录':'已导出报告')
}
async function loadBoot(){UI.boot=await call('boot');return UI.boot}
function busy(button,on,txt='处理中…'){
 if(!button)return
 if(on){
  if(!button.dataset.old)button.dataset.old=button.innerHTML
  button.disabled=true;button.textContent=txt
 }else if(button.dataset.old){
  button.disabled=false;button.innerHTML=button.dataset.old;delete button.dataset.old
 }
}
on.dialogCancel=()=>$('#dialog').close()
on.wide=()=>host('wide')
on.collapse=()=>host('collapse')
on.help=()=>modal('怎样委派工作',`<p>普通问答、文件编辑和会话切换仍在原版窗口中完成。每批授权只控制对应委派。</p>
<p><b>从对话发起</b><br>在原版聊天里说“用 Super Agent 将以下内容分项处理”。支持工具的模型可以生成委派预览。若模型没有调用工具，也可点“委派工作”直接描述目标。</p>
<p><b>从清单发起</b><br>说明完成标准，导入 Excel、CSV 或粘贴清单。预览中只勾选要执行的项，再指定授权范围。</p>
<p><b>随时调整</b><br>可以只暂停某一项、改变要求、追加资料或发起独立复核。工作进度自动写入个人目录。</p>
<p><b>多项一起跟进</b><br>勾选需要同一说明的等待项，点“统一补充”。项目变化后，用“核对文件依据”选出需要复查的条目。两项操作都先显示范围。</p>
<p class="hint">设置中可添加模型、调整并发和导出诊断。Ctrl + Shift + J 打开或关闭委派记录。Ctrl + Enter 预览当前委派。</p>`,{ok:'明白了',cancel:''})
on.showFile=(_,button)=>host('reveal',{file:button.dataset.file})
on.copy=async id=>copy(document.getElementById(id)?.innerText||'')
on.saveMarkdown=()=>exportReport('md')
on.saveCsv=()=>exportReport('csv')
document.addEventListener('click',async e=>{
 const button=e.target.closest('[data-go]')
 if(!button||button.disabled||button.dataset.waiting)return
 const [key,...id]=button.dataset.go.split(':')
 if(!on[key])return
 e.preventDefault()
 button.dataset.waiting='1'
 try{await on[key](id.join(':'),button,e)}
 catch(err){complain(err)}
 finally{delete button.dataset.waiting}
})
for(const type of ['input','change','keydown']){
 document.addEventListener(type,e=>{
  try{Promise.resolve(hooks[type]?.(e)).catch(complain)}catch(err){complain(err)}
 })
}
if(native)native.addEventListener('message',e=>{
 const p=e.data
 if(p.op==='theme'&&['dark','light'].includes(p.value))document.documentElement.dataset.theme=p.value
 if(p.op==='folder'){
  const element=$('#projectRoot')
  if(element){element.value=p.value;element.dispatchEvent(new Event('input',{bubbles:true}));element.dispatchEvent(new Event('change',{bubbles:true}))}
 }
 if(p.op==='wide'){UI.wide=p.value;const b=$('[data-go=wide]');if(b)b.innerHTML=icon(UI.wide?'collapse':'expand')}
 if(p.op==='handoff')on.handoffResult(p.value).catch(complain)
 if(p.op==='settings'&&!UI.modal)on.settings()
 if(p.op==='focus'&&UI.view==='home')$('#goal')?.focus()
})
