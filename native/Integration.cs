using System;
using System.Collections.Generic;
using System.Drawing;
namespace PersonalHarness {
 internal partial class Window {
  // The chat never receives the panel capability, credentials or desktop frames.
  string theme="";
  void TellChat(object msg){
   if(quitting||original.CoreWebView2==null||original.Source==null||!Trusted(original.Source.AbsoluteUri,dshUrl))return;
   try{original.CoreWebView2.PostWebMessageAsJson(Desktop.Json.Serialize(msg));}
   catch(InvalidOperationException){}
  }
  static bool Section(string name){
   return name=="models"||name=="performance"||name=="diagnostics"||name=="super"||name=="desktop";
  }
  void Seat(Dictionary<string,object> m){
   var section=Str(m,"section");
   if(!Section(section))return;
   double scaleX=(double)work.Width/Math.Max(1.0,Convert.ToDouble(m["viewport"]));
   if(scaleX<.25||scaleX>8)return;
   Func<string,int> px=k=>(int)Math.Round(scaleX*Convert.ToDouble(m[k]));
   var rc=new Rectangle(px("x"),px("y"),px("width"),px("height"));
   if(rc.Width<90||rc.Height<80||rc.X<0||rc.Y<0||rc.Right>work.Width+3||rc.Bottom>work.Height+3)return;
   bool first=mounted!=section;
   seat=rc;mounted=section;open=true;wide=false;side.Padding=System.Windows.Forms.Padding.Empty;
   Arrange();MemoryTargets();
   if(first)Post("surface",new{action="settings",section=section});
  }
  void OnChat(string json){
   if(quitting||json.Length>70000)return;
   try{
    var m=Desktop.Json.Deserialize<Dictionary<string,object>>(json);
    string op=Str(m,"op");
    if(op=="theme"){
     string value=Str(m,"theme");
     if(value=="dark"||value=="light"){
      theme=value;if(panelReady)Post("theme",theme);if(dock!=null)dock.Scheme(theme);
     }
     return;
    }
    if(op=="deskToggle"){if(dockWanted)SendDesk("dismiss");else OpenDesk();return;}
    if(op=="guideResult"||op=="draftResult"){DockReply(m);return;}
    if(op=="seat"){Seat(m);return;}
    if(op=="unseat"){
     if(mounted==Str(m,"section")&&mounted!="")ShowPanel(false,false);
     return;
    }
    if(op=="manualMark"){MarkNow();return;}
    if(op=="overlayClose"){if(open&&mounted=="")ShowPanel(false,false);return;}
    if(op=="sessionQuery"&&panelReady){Post("sessionQuery",m);return;}
    if(op!="surface")return;
    switch(Str(m,"action")){
     case "intake":case "discuss":case "report":case "decision":case "diagnosis":case "data":case "incoming":
     case "models":case "overview":case "control":case "history":
      if(!panelReady){Say("请稍等片刻");return;}
      ShowPanel(true,false);Post("surface",m);break;
    }
   }catch{Desktop.WindowIssue("CHAT_ADAPTER");}
  }
  void OnSurface(Dictionary<string,object> msg){
   object value;
   if(!msg.TryGetValue("value",out value))return;
   var p=value as Dictionary<string,object>;
   if(p==null)return;
   switch(Str(p,"op")){
    case "index":case "sessionResult":case "notice":case "batchUpdate":case "showSettings":
    case "sessionChanged":case "inboxUpdate":case "pendingBatch":
     TellChat(value);break;
    case "reference":case "accepted":
     ShowPanel(false,false);TellChat(value);break;
   }
  }
 }
}
