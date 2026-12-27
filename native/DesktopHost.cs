using System;
using System.Collections.Generic;
using System.Drawing;
using System.Runtime.InteropServices;
using System.Windows.Forms;

namespace PersonalHarness {
 internal partial class Window {
  [DllImport("user32.dll")] static extern bool RegisterHotKey(IntPtr hWnd,int id,uint fsModifiers,uint vk);
  [DllImport("user32.dll")] static extern bool UnregisterHotKey(IntPtr hWnd,int id);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  const int WakeId=0x4301,SpeakId=0x4302,StopId=0x4303;
  DesktopDock dock;
  DeskPointer pointer;
  string skyUrl="";
  int deskRev,skyRequest;
  bool dockWanted,deskLive,exitFromTray,hotWake,hotSpeak,hotStop,fromApp,askForVoice;
  bool IsOutside(){
   IntPtr window=GetForegroundWindow();
   return window!=IntPtr.Zero&&window!=Handle&&(dock==null||window!=dock.Handle);
  }
  void SetupDesk(){
   Shown+=delegate{
    if(!Desktop.QA&&!hotWake){
     hotWake=RegisterHotKey(Handle,WakeId,0x4003,(uint)Keys.J);
     if(!hotWake)Desktop.WindowIssue("DESK_SHORTCUT_BUSY");
    }
   };
   try{
    Microsoft.Win32.SystemEvents.SessionSwitch+=OnSessionChange;
    Microsoft.Win32.SystemEvents.PowerModeChanged+=OnPowerChange;
    FormClosed+=delegate{
     Microsoft.Win32.SystemEvents.SessionSwitch-=OnSessionChange;
     Microsoft.Win32.SystemEvents.PowerModeChanged-=OnPowerChange;
    };
   }catch{Desktop.WindowIssue("DESK_SESSION_EVENTS");}
  }
  void OnSessionChange(object sender,Microsoft.Win32.SessionSwitchEventArgs e){
   if(e.Reason==Microsoft.Win32.SessionSwitchReason.SessionLock||e.Reason==Microsoft.Win32.SessionSwitchReason.ConsoleDisconnect||e.Reason==Microsoft.Win32.SessionSwitchReason.RemoteDisconnect)
    Ui(()=>SendDesk("away"));
  }
  void OnPowerChange(object sender,Microsoft.Win32.PowerModeChangedEventArgs e){
   if(e.Mode==Microsoft.Win32.PowerModes.Suspend)Ui(()=>SendDesk("away"));
  }
  void OpenDesk(){
   if(quitting)return;
   fromApp=IsOutside();
   if(dock!=null){dock.WithContext(fromApp);dock.FocusBar();return;}
   SendDesk("wake");
  }
  void SendDesk(string command){
   if(quitting)return;
   if(command=="show"){OpenDesk();return;}
   if(command=="voice"){
    if(dock==null){askForVoice=true;OpenDesk();}else dock.Speak();
    return;
   }
   if(command=="stop"||command=="away"||command=="dismiss"){
    HideSpot();skyRequest=0;askForVoice=false;
    TellChat(new{op="cancelGuide"});
    if(command!="stop"&&dock!=null)dock.Hide();
   }
   if(command!="wake"&&command!="dismiss"&&command!="stop"&&command!="dock"&&command!="peek"&&command!="away")return;
   try{
    if(service==null||service.HasExited)return;
    service.StandardInput.WriteLine("desk "+command);service.StandardInput.Flush();
   }catch{Desktop.WindowIssue("DESK_REQUEST");}
  }
  void HideSpot(){if(pointer!=null){pointer.Dispose();pointer=null;}}
  void Spot(Dictionary<string,object> m){
   if(!dockWanted||dock==null||Convert.ToInt32(m["rev"])!=deskRev)return;
   HideSpot();pointer=new DeskPointer(Convert.ToInt32(m["x"]),Convert.ToInt32(m["y"]),Convert.ToInt64(m["window"]),Px(35));
  }
  void EndDock(){
   HideSpot();skyRequest=0;
   if(IsHandleCreated){
    if(hotSpeak)UnregisterHotKey(Handle,SpeakId);
    if(hotStop)UnregisterHotKey(Handle,StopId);
    if(quitting&&hotWake){UnregisterHotKey(Handle,WakeId);hotWake=false;}
   }
   hotSpeak=hotStop=false;
   if(dock!=null){dock.Shutdown();dock=null;}
   skyUrl="";
  }
  void StartBar(){
   if(quitting||!dockWanted||dock!=null||environment==null||!Trusted(skyUrl,panelUrl))return;
   dock=new DesktopDock(environment,skyUrl,scale,Dark,fromApp,DockCommand);
   if(!Desktop.QA){
    hotSpeak=RegisterHotKey(Handle,SpeakId,0x4003,(uint)Keys.Space);
    hotStop=RegisterHotKey(Handle,StopId,0x4003,(uint)Keys.X);
   }
   dock.Scheme(theme);dock.Shortcuts(hotSpeak,hotStop);dock.Show();dock.Sync(deskRev);
   if(askForVoice){askForVoice=false;dock.Speak();}
   Desktop.Trace("DOCK_OPEN");
  }
  void DeskEvent(Dictionary<string,object> m){
   if(quitting)return;
   deskLive=Convert.ToBoolean(m["live"]);dockWanted=Convert.ToBoolean(m["dock"]);deskRev=Convert.ToInt32(m["rev"]);
   HideSpot();
   if(dockWanted){
    StartBar();
    if(dock!=null){dock.Sync(deskRev);if(Convert.ToBoolean(m["show"]))dock.FocusBar();}
   }else if(dock!=null){EndDock();Desktop.Trace("DOCK_CLOSED");}
   SendDeskKeys();
  }
  void SendDeskKeys(){
   if(panelReady)Post("deskKeys",new{wake=hotWake,speak=hotSpeak,stop=hotStop});
   TellChat(new{op="deskState",open=dockWanted,active=deskLive,wake=hotWake});
  }
  void DockCommand(Dictionary<string,object> m){
   if(quitting||dock==null||!dockWanted)return;
   string op=Str(m,"op");
   if(op=="close"){SendDesk("dismiss");return;}
   if(op=="hideSpot"){HideSpot();return;}
   if(op=="fromDock"){
    string action=Str(m,"action"),text=Str(m,"text");
    if((action!="intake"&&action!="discuss")||text.Length==0||text.Length>12000)return;
    if(!ready||!chatReported||!panelReady||open){
     dock.Post(new{op="notice",message="请先返回会话，再转交文字。"});return;
    }
    TellChat(new{op="dockDocument",action=action,text=text});
    RestoreUnlessTesting();SendDesk("dismiss");return;
   }
   if(op=="models"){SendDesk("dismiss");RestoreUnlessTesting();TellChat(new{op="showSettings",section="models"});return;}
   if(op=="cancelGuide"){skyRequest=0;TellChat(new{op="cancelGuide"});return;}
   if(op!="guide"&&op!="draft")return;
   int n=Convert.ToInt32(m["n"]);
   if(n<0||n>100000)return;
   skyRequest=Convert.ToInt32(m["token"]);
   if(!ready||!chatReported){
    dock.Post(new{op=op=="guide"?"guideResult":"draftResult",token=skyRequest,ok=false,found=false,message="会话正在加载，请稍后再试"});return;
   }
   RestoreUnlessTesting();if(open)ShowPanel(false,false);
   if(op=="guide")TellChat(new{op="guide",action=Str(m,"action"),n=n,token=skyRequest});
   else if(Str(m,"text").Length<=16000)TellChat(new{op="draft",text=Str(m,"text"),n=n,token=skyRequest});
  }
  void RestoreUnlessTesting(){if(!Desktop.QA)Restore();}
  void DockReply(Dictionary<string,object> m){
   if(dock==null||skyRequest<=0||Convert.ToInt32(m["token"])!=skyRequest)return;
   if(Str(m,"op")=="guideResult"||Str(m,"op")=="draftResult"){
    dock.Post(m);skyRequest=0;
    if(Str(m,"op")=="guideResult")dock.FocusBar();
   }
  }
  protected override void WndProc(ref Message m){
   if(m.Msg==0x0312&&!quitting){
    int v=m.WParam.ToInt32();
    if(v==WakeId&&hotWake)OpenDesk();
    if(v==SpeakId&&hotSpeak)SendDesk("voice");
    if(v==StopId&&hotStop)SendDesk("stop");
    return;
   }
   base.WndProc(ref m);
  }
 }
}
