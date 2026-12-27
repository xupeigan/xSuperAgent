'use strict'
// The sidebar and the global shortcut both open the same transient window.
// No capture, live text or voice is mirrored into the settings view.
const desk={keys:null,open:false}
on.desktop=()=>host('deskToggle')
function desktopSettings(){
 const wake=desk.keys?.wake===false?'唤起快捷键已被占用，点击左侧「桌面助手」即可打开。':'在其他应用中也可按 Ctrl + Alt + J 唤起。'
 content(`<div class="page narrow stack"><section class="col"><h2>桌面助手</h2>
   <p>${esc(wake)}</p><div>${btn('desktop',desk.open?'收起悬浮条':'打开悬浮条','display','outline small')}</div>
   <h3>悬浮条打开时</h3><div class="soft col">
   <div class="between">语音输入 <kbd>Ctrl + Alt + 空格</kbd></div>
   <div class="between">立即接管 <kbd>Ctrl + Alt + X</kbd></div>
   <div class="between">停止当前步骤或收起 <kbd>Esc</kbd></div></div>
   <p>点击蓝点换位，拖动蓝点自由移动。语音在本机识别，也可以直接打字。</p>
   <h3>窗口与授权</h3>
   <p class="hint">需要看屏幕时，先选择一个窗口。仅在你确认后，将预览中的图像发往指定模型。每次实际点击或填写前，都能核对目标和内容。你可以随时打断或改口。</p>
   <div class="col" id="deskPreferences"></div><div>${btn('miniLicenses','桌面组件许可','file','outline small')}</div></section></div>`)
 refreshDeskSettings().catch(complain)
}
async function refreshDeskSettings(){
 const original=$('#deskPreferences')
 if(!original||!UI.boot.desktop)return
 const state=await call('deskInfo')
 if($('#deskPreferences')!==original)return
 desk.open=state.open
 const b=$('[data-go=desktop]')
 if(b)b.lastChild.textContent=desk.open?'收起悬浮条':'打开悬浮条'
 const k=desk.keys
 const conflict=k&&desk.open&&(!k.speak||!k.stop)?notice('快捷键被占用，请使用悬浮条上的'+[!k.speak?'麦克风':'',!k.stop?'接管按钮':''].filter(Boolean).join('和')+'。','amber'):''
 original.innerHTML=conflict+'<h3>识图测试</h3>'+
  (state.targets.length?'<p class="hint">只发送一张本机生成的随机数字图。测试不会截屏，也不会切换到备用模型。</p><div class="row desk-check">'+
  combo('deskTarget',state.targets.map(t=>[t.id,t.label]),state.lastVision,'aria-label="待测视觉模型"')+
  btn('testVision','测试识图','', 'outline small',disabled(state.live||state.open))+'</div>':'<p class="hint">请先到「模型」添加支持图片的接口。本机听写和本地点选填写无需模型。</p>')+
  (state.open||state.live?'<p class="hint">请先收起悬浮条，再测试识图。</p>':'')+
  (state.hasProgress?'<div>'+btn('deskRecord','打开桌面助手进度','file','outline small')+'</div>':'')
}
on.deskRecord=async()=>{
 const {progress}=await call('deskInfo')
 if(progress)await openOutput(progress,'桌面助手进度')
}
on.testVision=async(_,button)=>{
 const state=await call('deskInfo')
 const choice=state.targets.find(m=>m.id===qv('deskTarget'))
 must(choice&&!state.live&&!state.open,'请先收起悬浮条，再测试识图。')
 const agree=await modal('测试一次识图',`<div class="soft break"><b>${esc(choice.label)}</b><br>${esc(choice.endpoint)}</div><p>仅发送随机数字测试图。此操作会调用所选模型一次。</p>`,{ok:'发送测试图'})
 if(!agree)return
 busy(button,true)
 try{
  await call('desktop',{cmd:'probe',id:choice.id,grant:choice.grant,consent:true,rev:state.rev})
  const info=await call('deskInfo')
  toast(info.testMessage||'测试结束，请重新核对。',!info.success)
 }finally{busy(button,false);await refreshDeskSettings()}
}
function deskEvent(){
 if(UI.section==='desktop'&&UI.view==='settings')return refreshDeskSettings()
}
if(native)native.addEventListener('message',e=>{
 if(e.data?.op==='deskKeys')desk.keys=e.data.value
})
