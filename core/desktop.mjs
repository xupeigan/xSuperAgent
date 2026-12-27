// One desktop lane per running workspace. Batch jobs and chats never wait for this lane.
import {check,cut,hash,now,uuid,UserError} from './lib.mjs'
import {localHint} from './desktop-words.mjs'
import {DeskLedger,actionName} from './desk-ledger.mjs'
import {askVision,challengeMessages,destination,prompt} from './vision.mjs'
const messages={
 PRACTICE:'练习表没有打开。请确认公司允许启动附带的本机练习窗口。',
 MISSING:'缺少桌面组件，请核对免安装文件，或使用完整开发包。',PACK:'桌面组件校验失败。请从完整交付文件重新打开。',PACK_TIMEOUT:'桌面组件准备超时，请检查磁盘或终端防护策略。',
 PERMISSION:'没有权限打开桌面组件。请检查本机应用控制。',DISK:'磁盘空间不足，桌面组件没有启动。',WORKER:'桌面组件未正常启动或已退出。请检查内网执行策略。',
 NO_SPEECH:'没有听清。可以重新说一次，或者直接输入。',MIC:'无法打开默认麦克风。请检查 Windows 录音权限和设备。',MIC_DROPPED:'录音不连续，请重试或改用键盘。',ASR:'本机语音组件无法使用，可继续用键盘。',
 WINDOW_CHANGED:'窗口状态、内容或大小已变化。请重新选择窗口。',WINDOW_SIZE:'窗口太大或太小。请调整后重新选择。',STALE:'画面或授权已变化，请重新预览。',PROTECTED:'已拦截受保护的窗口或控件，请自己操作。',
 CAPTURE:'无法预览这个窗口。请恢复窗口或改用文字。',BLANK:'这个程序没有提供可用画面，已停止。',SELECT:'请选择一个有效窗口。',REGION:'选择范围太小，请重新框选。',LARGE:'画面或文字过大，请缩小范围。',
 NO_ACK:'窗口没有确认收到消息，请检查窗口。',NONEMPTY:'输入框已有内容，已保留原文。',INPUT_UNSUPPORTED:'这里只能填写可识别的空白文本框。请自行粘贴到表格或网页。',
 ACTION:'建议不符合单步动作规则。可以换个说法或自己接管。',EXPIRED:'本次预览已过期。',TIMEOUT:'读取窗口或语音超时，未继续。',UNCERTAIN:'结果无法确认。请先核对窗口，避免重复操作。',JOURNAL:'无法保存授权记录，本步没有执行。请检查磁盘。',
 BUSY:'桌面助手正在处理另一个请求，请稍后再试。',CANCELLED:'已停止。'
}
const names={empty:'等待指令',draft:'核对指令',scanning:'读取窗口列表',pick:'选择窗口',capturing:'本机取景',preview:'核对画面',checking:'测试识图',asking:'等待视觉回复',approval:'等待确认',running:'正在执行一步',after:'核对操作结果',done:'本轮已结束',interrupted:'已接管',error:'需要检查',warming:'准备离线语音',listening:'请说一句话',speech:'正在听',decoding:'本机转写'}
const live=['scanning','pick','capturing','preview','checking','asking','approval','running','after','warming','listening','speech','decoding']
const mic=['warming','listening','speech','decoding']
const quiet=['empty','draft','done','interrupted','error']
const maxSteps=5
const empty=()=>({id:'',owner:'',stage:'empty',practice:false,point:null,goal:'',answer:'',note:'',code:'',count:0,rows:[],receipt:'',model:'',mode:'',app:'',action:null,expires:0,dimensions:null})
const stopWord=text=>/^(?:请)?(?:暂停(?:操作|执行)?|停止(?:操作|执行)?(?:并等待我的确认)?|取消(?:操作|上一步)?|停下|我来接管|由我接管|接管)[。！!，,\s]*$/.test(text)
export class DesktopHub{
 constructor({store,models,driver,event,notify,counts}){
  this.store=store;this.models=models;this.driver=driver;this.event=event;this.notify=notify;this.counts=counts
  this.s=empty();this.book=new DeskLedger(store);this.epoch=0;this.rev=1;this.frame=null
  // Do not pop a floating bar over another application when the process starts.
  this.dock=false
 }
 trim(){if(!this.voice)this.driver.releaseVoice()}
 get live(){return live.includes(this.s.stage)}
 get active(){return this.live&&!['pick','preview','approval','after'].includes(this.s.stage)}
 get locked(){return ['asking','checking','approval','running','after'].includes(this.s.stage)}
 get voice(){return mic.includes(this.s.stage)}
 view(frame=false){
  const {owner,...s}=this.s
  return {...s,canPractice:!!this.driver.canPractice,hint:localHint(s.goal),rev:this.rev,fromChat:!!owner,dock:this.dock,stageName:names[s.stage],live:this.live,active:this.active,voice:this.voice,
   maxSteps,ledger:this.book.view(),saveWarning:!!this.book.failed,hasProgress:!!this.book.rows.length,
   progress:this.book.file,lastVision:this.models.rows?.find(m=>destination(m)===this.store.get('desktop-vision',''))?.id||'',targets:this.models.list().map(m=>({id:m.id,grant:destination(m),label:m.label,model:m.model,protocol:m.protocol,endpoint:m.endpoint})),
   region:this.frame?this.region||[0,0,1000,1000]:null,picture:frame&&this.frame?.picture||''}
 }
 publish(show=false){
  if(this.closed)return
  ++this.rev
  if(show)this.dock=true
  this.event('desktop',{rev:this.rev,show,live:this.live,stageName:names[this.s.stage]})
  this.notify({event:'desktop',rev:this.rev,stage:this.s.stage,dock:this.dock,label:names[this.s.stage],live:this.live,voice:this.voice,show})
  this.counts()
 }
 mark(kind,code='',required=false){
  this.book.record(this.s.id,kind,this.s.action?.kind,code,required)
 }
 clearFrame(){
  clearTimeout(this.timer);this.s.expires=0
  this.frame=null;this.approval='';this.s.action=null;this.s.rows=[];this.region=null;this.s.dimensions=null;this.s.app='';this.s.practice=false;this.s.point=null
  this.s.mode='';this.s.model='';this.grant=''
 }
 invalidate(full=false){
  ++this.epoch;this.controller?.abort();this.controller=null
  this.clearFrame()
  if(full||this.voice)this.driver.stop()
  else this.driver.releaseVision()
 }
 begin(stage,extra={},ms=0){
  Object.assign(this.s,{stage,code:'',note:'',expires:0},extra)
  clearTimeout(this.timer)
  if(ms){
   this.s.expires=now()+ms
   const stamp=this.epoch
   this.timer=setTimeout(()=>{if(this.epoch===stamp&&this.s.expires)this.stop('expired')},ms)
   this.timer.unref()
  }
  this.publish()
 }
 ready(stage,info){
  this.frame=info
  this.mark(stage==='after'?'after':'capture')
  this.begin(stage,{dimensions:[info.width,info.height],note:stage==='after'?'这是操作后的本机预览。尚未发送给模型。':'只在本机显示，请先核对范围。'},120000)
 }
 stop(reason='stop'){
  const running=this.s.stage==='running'
  const possible=running||this.s.code==='UNCERTAIN'
  const note=possible?messages.UNCERTAIN:reason==='expired'?'授权或画面已过期，已释放桌面组件。':'你已接管。已完成的动作不会撤销，模型回复将被忽略。'
  if(this.s.id)this.mark(possible?'uncertain':reason)
  this.invalidate(true)
  this.begin('interrupted',{note,code:possible?'UNCERTAIN':''})
 }
 close(){
  this.closed=true
  if(this.s.id&&!['empty','done','interrupted','error'].includes(this.s.stage))this.mark(this.s.stage==='running'?'uncertain':'interrupted')
  this.invalidate(true)
 }
 draft(goal,{owner='',show=false,revision=false}={}){
  const previous=this.s
  this.invalidate()
  this.s=empty()
  this.s.stage='draft';this.s.goal=cut(goal,3000)
  this.s.id=revision&&previous.id?previous.id:uuid()
  this.s.owner=revision?previous.owner:owner
  if(revision){this.s.receipt=previous.receipt;this.s.count=previous.count}
  this.mark(revision?'revise':'draft');this.publish(show)
 }
 fromChat(input,sid){
  check(typeof sid==='string'&&sid&&!sid.startsWith('wb-'),'请从原版会话提出桌面请求。')
  if(input.action==='desktop_status'){
   if(this.s.owner!==hash(sid))return '本会话当前未关联桌面操作。'
   return '桌面任务 '+this.s.id.slice(0,8)+'　'+names[this.s.stage]+'，已执行 '+this.s.count+' 步。'+(this.s.receipt||'')+' 画面和回复内容仅在本机悬浮条中显示。'
  }
  check(input.action==='desktop_preview'&&cut(input.goal),'请提供桌面任务内容。')
  check(typeof input.goal==='string'&&input.goal.length<=3000,'桌面指令请控制在 3000 字以内。')
  if(this.live||this.s.id||this.s.goal)return '桌面助手已有一项内容待处理。请用户在悬浮条接管或清空，不会覆盖当前任务。'
  this.draft(input.goal,{owner:hash(sid),show:true})
  return '桌面草稿 '+this.s.id.slice(0,8)+' 已交给桌面悬浮条。请用户核对目标。未读取窗口、打开麦克风或执行动作。'
 }
 confirmTarget(p){
  const m=this.models.get(p.id)
  check(m&&p.consent===true&&p.grant===destination(m),'请核对模型和实际接收地址，再确认发送。','MODEL_CHANGED')
  return m
 }
 async job(fn){
  const n=++this.epoch
  const c=this.controller=new AbortController()
  const current=()=>{if(n!==this.epoch||this.closed)throw new DOMException('Stopped','AbortError')}
  try{await fn(current,c.signal);current()}
  catch(e){
   if(n!==this.epoch||this.closed)return
   const running=this.s.stage==='running'
   const outcome=running&&['WORKER','TIMEOUT','NO_ACK','CANCELLED','UNCERTAIN','EPIPE'].includes(e.code)||running&&!Object.hasOwn(messages,e.code)
   const code=outcome?'UNCERTAIN':e instanceof UserError?e.code:Object.hasOwn(messages,e.code)?e.code:'WORKER'
   let note=outcome?messages.UNCERTAIN:e instanceof UserError?e.message:messages[code]
   if(this.s.action?.kind==='fill'&&['INPUT_UNSUPPORTED','NONEMPTY'].includes(code))this.s.answer=this.s.action.text
   this.mark(outcome?'uncertain':'error',code)
   this.invalidate(true)
   this.begin('error',{code,note})
  }finally{if(this.controller===c)this.controller=null}
 }
 async dictate(goal){
  check(this.s.stage!=='running','窗口已经收到本步请求。若需中断，请用接管。')
  if(this.voice){this.stop();return}
  const prior=cut(goal??this.s.goal,3000)
  const newTask=['done','interrupted','error'].includes(this.s.stage)
  this.invalidate()
  if(newTask)this.s=empty()
  if(!this.s.id)this.s.id=uuid()
  this.begin('warming',{goal:prior,answer:''})
  await this.job(async current=>{
   const started=now()
   const {text,ms}=await this.driver.voice(stage=>{if(!this.closed&&this.voice&&['listening','speech','decoding'].includes(stage))this.begin(stage)})
   current()
   const value=cut(text,2000)
   check(value,'没有转写出内容。','NO_SPEECH')
   this.store.log('voice_recognition',{ms})
   this.store.log('voice_total',{ms:now()-started})
   if(stopWord(value)){this.stop();return}
   this.mark('speech')
   const combined=prior?prior+'\n补充或纠正　'+value:value
   if(combined.length>3000){this.begin('draft',{goal:prior,note:'追加后将超过 3000 字。已保留原稿，请先缩短指令后再听写。'});return}
   this.begin('draft',{goal:combined,note:'本机听写完成。请核对文字，尚未发送。',answer:value})
  })
 }
 async native(cmd){
  if(this.closed)return
  if(cmd==='wake'){if(!this.dock){this.dock=true;this.publish()}return}
  if(cmd==='dismiss'||cmd==='away'){
   const interrupted=cmd==='away'&&this.live
   this.dock=false
   if(this.live)this.stop()
   else this.driver.releaseVoice()
   if(this.s.code!=='UNCERTAIN'){
    this.invalidate(true)
    this.s=empty()
    if(interrupted){this.s.stage='interrupted';this.s.note='锁屏或休眠已中断桌面操作。请重新选择目标。'}
   }else{this.s.goal='';this.s.answer=''}
   this.publish()
   return
  }
  if(cmd==='stop')return this.stop()
  if(cmd==='peek'){
   if(this.dock)this.notify({event:'deskPeek',text:this.s.stage==='done'&&this.s.answer?this.s.answer:this.s.goal})
   return
  }
  if(cmd==='dock')return this.native(this.dock?'dismiss':'wake')
  if(cmd==='voice'){
   if(this.s.stage==='running'){this.stop();return}
   if(!this.dock)this.publish(true)
   return this.dictate()
  }
  if(cmd==='show')this.publish(true)
 }
 async handle(p){
  check(!this.closed,'桌面助手已关闭。')
  const cmd=p.cmd
  if(cmd==='state')return this.view(p.frame===true)
  if(cmd==='stop'){this.stop();return true}
  if(cmd==='dock'){
   check(typeof p.enabled==='boolean','请选择悬浮条状态。')
   return this.native(p.enabled?'wake':'dismiss').then(()=>true)
  }
  check(p.rev===this.rev,'桌面状态已更新，请核对新画面。','STALE')
  if(this.s.expires&&this.s.expires<=now()){this.stop('expired');throw new UserError('本步已过期，请重新预览。','EXPIRED')}
  const s=this.s
  const allowed=(...stages)=>check(stages.includes(s.stage),'这一操作已经过期，请从当前步骤继续。','STALE')
  if(cmd==='buffer'){
   allowed(...quiet)
   check(typeof p.goal==='string'&&p.goal.length<=3000,'文字过长。')
   if(!Number.isSafeInteger(p.stamp)||p.stamp<=(this.lastStamp||0))return false
   this.lastStamp=p.stamp
   s.goal=p.goal
   return true
  }
  if(cmd==='clear'){
   check(!this.active,'请先接管当前动作。')
   this.mark('clear');this.invalidate(true);this.s=empty();this.publish();return true
  }
  if(cmd==='voice'){await this.dictate(p.goal);return true}
  if(['draft','revise'].includes(cmd)){
   check(s.stage!=='running','请先核对本步动作。')
   check(typeof p.goal==='string'&&p.goal.length<=3000,'请将指令控制在 3000 字内。')
   this.draft(p.goal,{revision:!!s.id&&cmd==='revise'&&!['done','interrupted','error'].includes(s.stage)})
   return true
  }
  if(cmd==='probe'){
   allowed(...quiet)
   this.confirmTarget(p)
   if(!s.id)s.id=uuid()
   this.begin('checking')
   await this.job(async(current,signal)=>{
    const {digits,picture}=await this.driver.request('challenge');current()
    const result=await askVision(this.models,p.id,p.grant,challengeMessages(picture),signal,{probe:true});current()
    this.driver.releaseVision()
    check(result.replace(/\s/g,'')===digits,'模型未能读对随机测试图。可以换用支持图片的模型，或用本地点选。','VISION_TEST')
    this.store.set('desktop-vision',p.grant)
    this.mark('probe')
    this.begin('draft',{note:'随机测试图的 5 位数字全部读对。请继续检查实际窗口画面。'})
   })
   return true
  }
  if(cmd==='practice'){
   allowed(...quiet)
   check(this.driver.canPractice,'当前开发环境中没有练习表。')
   const goal=cut(p.goal,3000)||'在第三行输入测试通过'
   this.draft(goal,{revision:!!s.id&&s.stage==='draft'})
   const practice=this.s
   this.begin('capturing',{practice:true,note:'只读取专用的空白练习表'})
   await this.job(async current=>{
    await this.driver.openPractice();current()
    const rows=await this.driver.request('windows');current()
    check(rows.length===1&&rows[0].title.includes('本地练习表'),'未识别到练习窗口。','PRACTICE')
    this.windowId=rows[0].id
    practice.app=rows[0].app;practice.rows=rows
    const f=await this.driver.request('capture',{id:this.windowId});current()
    const suggestion=localHint(goal)
    if(suggestion.row){
     practice.point=await this.driver.request('locate',{token:f.token,row:suggestion.row});current()
    }
    this.ready('preview',f)
   })
   return true
  }
  if(cmd==='locate'){
   allowed('preview')
   const suggestion=localHint(s.goal)
   check(this.frame&&suggestion.row,'未识别到明确的行号和内容。')
   const token=this.frame.token,remaining=s.expires
   this.begin('capturing')
   await this.job(async current=>{
    const point=await this.driver.request('locate',{token,row:suggestion.row});current()
    if(now()>=remaining){this.stop('expired');return}
    this.begin('preview',{point,note:point?'请确认红点。':'未能识别唯一空框，请手动点选。'},Math.max(10,remaining-now()))
   })
   return true
  }
  if(cmd==='windows'){
   allowed(...quiet,'pick','preview','after')
   const goal=cut(p.goal??s.goal,3000)
   check(goal,'请先说一句或输入目标。')
   if(!s.id||s.stage==='done'){this.draft(goal);return this.handle({...p,rev:this.rev})}
   check(s.count<maxSteps,'本轮已达到 5 步上限。请核实结果，再新建桌面任务。')
   this.invalidate()
   this.begin('scanning',{goal,answer:''})
   await this.job(async current=>{
    const rows=await this.driver.request('windows')
    current()
    check(rows.length,'没有可预览的窗口。请恢复目标窗口，确认它未被最小化或保护。','NO_WINDOW')
    this.begin('pick',{rows},120000)
   })
   return true
  }
  if(cmd==='capture'){
   allowed('pick','preview')
   const win=s.rows.find(r=>r.id===p.id)
   check(win&&(!this.frame||p.id===this.windowId),'请先选择窗口。','SELECT')
   this.windowId=win.id;s.point=null
   this.begin('capturing',{app:win.app,dimensions:null})
   this.frame=null
   await this.job(async current=>{
    const info=await this.driver.request('capture',{id:p.id,region:p.region||[0,0,1000,1000]})
    current()
    s.rows=[win];this.region=p.region||[0,0,1000,1000]
    this.ready('preview',info)
   })
   return true
  }
  if(cmd==='finish'){
   allowed('after','approval','preview')
   this.mark('done');this.invalidate()
   this.begin('done',{note:'本轮已结束。没有需要执行的动作。'})
   return true
  }
  if(cmd==='point'||cmd==='send'){
   allowed('preview','after')
   check(this.frame&&s.count<maxSteps,'本轮操作已达到上限，请先核实结果。')
   const after=s.stage==='after',manual=cmd==='point'
   if(manual){
    check(!after||s.mode==='manual','请重新选窗后改为本地填写。')
    check(typeof p.text==='string'&&p.text.trim()&&p.text.length<=400&&!/[\x00-\x1f\x7f]/.test(p.text),'请填写 400 字以内的单行文字。')
    check(Number.isInteger(p.x)&&Number.isInteger(p.y)&&p.x>=0&&p.x<=1000&&p.y>=0&&p.y<=1000,'请点选要填写的空白输入框。')
    s.mode='manual'
   }else{
    check(!s.practice,'练习表仅限本机点选。','LOCAL_ONLY')
    this.confirmTarget(p)
    check(['read','guide','assist'].includes(p.mode),'请选择使用方式。')
    if(after)check(this.grant===p.grant&&s.model===p.id&&s.mode===p.mode&&s.mode==='assist','复核时请使用同一模型和范围。')
    this.grant=p.grant;s.model=p.id;s.mode=p.mode
   }
   const token=this.frame.token
   this.begin('asking',{note:manual?'核对本地填写建议':'仅向已确认的模型发送当前画面'})
   await this.job(async (current,signal)=>{
    let plan
    if(manual)plan=await this.driver.request('point',{x:p.x,y:p.y,text:p.text,token})
    else{
     const question='用户最终要求\n'+s.goal+(after?'\n核对上一动作的实际结果。回执为 '+s.receipt+'。若已完成，简要说明结果。':'')
     const messages=await this.driver.request('context',{token,mode:s.mode,system:prompt(s.mode),question})
     current()
     const raw=await askVision(this.models,s.model,this.grant,messages,signal)
     current()
     plan=await this.driver.request('plan',{raw,token})
    }
    current()
    if(!manual)this.store.set('desktop-vision',this.grant)
    if(plan.action.kind==='answer'){
     let spot=null
     if(s.mode==='guide'&&plan.action.point){
      spot=await this.driver.request('spot',{token,point:plan.action.point})
      current()
     }
     this.mark(s.mode!=='assist'?'read':'done');this.invalidate()
     this.begin('done',{answer:cut(plan.action.text,12000),note:spot?'已在目标窗口指示位置，未执行点击。':'模型已回复。本机没有待执行的动作。'})
     if(spot&&this.dock)this.notify({event:'deskSpot',...spot,rev:this.rev})
    }else{
     check(['manual','assist'].includes(s.mode)&&!!plan.approval&&Object.hasOwn(actionName,plan.action.kind),'无法识别这一步。','ACTION')
     this.approval=plan.approval;s.action=plan.action
     this.mark('approval')
     this.begin('approval',{note:'请核对位置和内容，每次确认只执行图示这一步。'},80000)
    }
   })
   return true
  }
  if(cmd==='confirm'){
   allowed('approval')
   check(p.confirm===true&&s.action&&this.approval&&this.frame&&s.count<maxSteps,'请先核对图示位置与操作内容。')
   const token=this.frame.token,approval=this.approval,kind=s.action.kind
   this.approval=''
   this.begin('running')
   await this.job(async current=>{
    this.mark('running','',true)
    const effect=await this.driver.request('run',{token,approval})
    current()
    s.count++
    s.receipt=actionName[kind]+(effect.confirmedText?' · 写入后读回一致':' · 已发送，窗口效果需核实')
    this.mark(effect.confirmedText?'readBack':'sent')
    this.frame=null;s.action=null;s.point=null
    if(p.after!==true){
     this.mark('done');this.invalidate()
     this.begin('done',{note:'本步已结束，没有再取图。'});return
    }
    this.begin('capturing',{note:'正在读取执行后的同一片区域'})
    const info=await this.driver.request('after',{token})
    current()
    this.ready('after',info)
   })
   return true
  }
  throw new UserError('未知桌面操作。')
 }
}
