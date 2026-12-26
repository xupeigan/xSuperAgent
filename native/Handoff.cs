using System;
using System.Threading.Tasks;
namespace PersonalHarness {
 internal partial class Window {
  bool handingOff;
  async void DraftChat(string text){
   if(handingOff)return;
   handingOff=true;Desktop.Trace("HANDOFF_BEGIN");
   bool ok=false;
   try{
    if(text.Length==0||text.Length>20000||!ready||!Trusted(original.Source.AbsoluteUri,dshUrl))return;
    var c=original.CoreWebView2;
    const string askNew="window.personalWorkbench?.openDraft()";
    // No send shortcut, no clipboard mutation, no reading or replacing a user's draft.
    ShowPanel(false,false);await Task.Delay(330);
    if((await c.ExecuteScriptAsync(askNew))!="true"){
     Desktop.Trace("HANDOFF_OPEN_UNAVAILABLE");return;
    }
    Desktop.Trace("HANDOFF_NEW_OPENED");
    await Task.Delay(400);
    const string blank="window.personalWorkbench?.focusBlank()";
    for(int i=0;i<20&&!quitting;i++){
     if(!Trusted(original.Source.AbsoluteUri,dshUrl))return;
     if(Desktop.QA&&i==5)Desktop.Trace("HANDOFF_WAIT_FOR_BLANK");
     if((await c.ExecuteScriptAsync(blank))=="true"){
      Desktop.Trace("HANDOFF_BLANK");
      original.Focus();
      if(!Trusted(original.Source.AbsoluteUri,dshUrl)||(await c.ExecuteScriptAsync(blank))!="true")return;
      await c.CallDevToolsProtocolMethodAsync("Input.insertText",Desktop.Json.Serialize(new {text=text}));
      await Task.Delay(240);
      ok=(await c.ExecuteScriptAsync("window.personalWorkbench?.hasDraft()"))=="true";
      return;
     }
     await Task.Delay(125);
    }
   }catch(Exception e){Desktop.Trace("Handoff "+e.GetType().Name);}
   finally{
    handingOff=false;
    if(!quitting){
     if(!ok)ShowPanel(true,false);
     Post("handoff",ok);
    }
   }
  }
 }
}
