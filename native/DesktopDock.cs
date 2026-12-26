using System;
using System.Collections.Generic;
using System.Drawing;
using System.Windows.Forms;
using System.Runtime.InteropServices;
namespace PersonalHarness {
 // A top-level tool window, without another renderer. No screenshot, model token or grant travels here.
 internal sealed class DesktopDock : Form {
  readonly Button mic=new Button(),stop=new Button(),show=new Button(),hide=new Button();
  readonly Button peek=new Button(),copyText=new Button();
  readonly TextBox note=new TextBox();
  readonly Timer tuck=new Timer{Interval=30000};
  bool expanded=false;
  public bool ShowingText {get{return expanded&&note.TextLength>0;}}
  readonly Label grip=new Label(),title=new Label();
  readonly ToolTip tips=new ToolTip();
  readonly Action<string> send;
  readonly float scale;
  readonly Color accent=Color.FromArgb(49,103,238);
  Point grab;
  bool dragging,live,voice;
  int Px(int v){return (int)Math.Round(scale*v);}
  protected override bool ShowWithoutActivation {get{return true;}}
  protected override CreateParams CreateParams {get{var p=base.CreateParams;p.ExStyle|=0x80;return p;}}
  public DesktopDock(float scale,bool dark,Action<string> send) {
   this.scale=scale;this.send=send;
   AutoScaleMode=AutoScaleMode.None;DoubleBuffered=true;ShowInTaskbar=false;TopMost=true;
   Text="MiniSkydive · Super Agent";Font=new Font("Microsoft YaHei UI",9f);
   FormBorderStyle=FormBorderStyle.None;StartPosition=FormStartPosition.Manual;
   BackColor=dark?Color.FromArgb(33,37,45):Color.White;ForeColor=dark?Color.WhiteSmoke:Color.FromArgb(29,40,64);
   ClientSize=new Size(Px(385),Px(54));KeyPreview=true;
   var area=Screen.PrimaryScreen.WorkingArea;
   Location=Desktop.QA?new Point(-5200,-1500):new Point(area.Right-Width-Px(20),area.Bottom-Height-Px(46));
   if(Desktop.QA)Opacity=0;
   grip.Text="⠿";grip.TextAlign=ContentAlignment.MiddleCenter;grip.ForeColor=accent;grip.Cursor=Cursors.SizeAll;
   grip.SetBounds(Px(3),Px(4),Px(20),Px(46));title.SetBounds(Px(23),Px(1),Px(108),Px(52));
   title.TextAlign=ContentAlignment.MiddleLeft;title.Cursor=Cursors.SizeAll;title.AutoEllipsis=true;
   Controls.AddRange(new Control[]{grip,title});
   foreach(var part in new Label[]{grip,title}){
    part.MouseDown+=(o,e)=>{if(e.Button==MouseButtons.Left){grab=new Point(Cursor.Position.X-Left,Cursor.Position.Y-Top);dragging=true;part.Capture=true;}};
    part.MouseUp+=(o,e)=>{dragging=false;part.Capture=false;};
    part.MouseMove+=(o,e)=>{
     if(!dragging||e.Button!=MouseButtons.Left)return;
     var q=Screen.FromPoint(Cursor.Position).WorkingArea;
     Location=new Point(Math.Max(q.Left,Math.Min(q.Right-Width,Cursor.Position.X-grab.X)),Math.Max(q.Top,Math.Min(q.Bottom-Height,Cursor.Position.Y-grab.Y)));
    };
    part.DoubleClick+=delegate{send("show");};tips.SetToolTip(part,"拖动可移动悬浮条，双击查看详情");
   }
   Paint+=delegate(object s,PaintEventArgs e){using(var p=new Pen(live?accent:Color.FromArgb(133,153,191),Px(1)))e.Graphics.DrawRectangle(p,0,0,Width-1,Height-1);};
   AddButton(mic,130,59,"听写","说一句话，只进入草稿。再次点按停止。","voice");
   AddButton(show,191,52,"查看","回到同一任务，预览窗口和指令","show");
   AddButton(stop,245,52,"接管","中止录音、取景和后续动作","stop");
   AddButton(peek,298,53,"文字","查看当前指令或结果，30 秒后自动收起","peek");
   note.Multiline=true;note.ReadOnly=true;note.BorderStyle=BorderStyle.None;note.ScrollBars=ScrollBars.Vertical;
   note.ForeColor=ForeColor;note.BackColor=BackColor;note.SetBounds(Px(15),Px(61),Px(288),Px(68));
   note.Visible=false;note.AccessibleName="当前文字预览";Controls.Add(note);
   copyText.Text="复制";copyText.SetBounds(Px(310),Px(70),Px(61),Px(35));copyText.Visible=false;
   copyText.FlatStyle=FlatStyle.Flat;copyText.FlatAppearance.BorderSize=0;copyText.BackColor=accent;copyText.ForeColor=Color.White;
   copyText.Click+=delegate{if(!expanded||!copyText.Enabled)return;try{Clipboard.SetText(note.Text);copyText.Text="已复制";}catch{copyText.Text="重试";}};
   Controls.Add(copyText);
   tuck.Tick+=delegate{Fold();};
   AddButton(hide,352,28,"×","关闭悬浮条并释放快捷键","dock");
   KeyDown+=(o,e)=>{if(e.KeyCode==Keys.Escape){send("stop");e.Handled=true;}};
   FormClosing+=(o,e)=>{if(e.CloseReason==CloseReason.UserClosing){e.Cancel=true;send("dock");}};
   FormClosed+=delegate{tips.Dispose();};
   State("等待指令",false,false);
  }
  void AddButton(Button b,int x,int width,string text,string tip,string action){
   b.Text=text;b.Cursor=Cursors.Hand;b.UseVisualStyleBackColor=false;b.FlatStyle=FlatStyle.Flat;b.FlatAppearance.BorderSize=0;
   b.SetBounds(Px(x),Px(10),Px(width),Px(34));b.ForeColor=ForeColor;b.BackColor=BackColor;
   b.AccessibleName=text=="×"?"关闭悬浮条":text;
   tips.SetToolTip(b,tip);b.Click+=delegate{if(action=="peek"&&expanded)Fold();else send(action);};Controls.Add(b);
  }
  public void State(string label,bool isLive,bool isVoice){
   Fold();
   live=isLive;voice=isVoice;title.Text="MiniSkydive\n"+label;
   mic.Text=voice?"停止":"听写";mic.ForeColor=Color.White;
   mic.BackColor=voice?Color.FromArgb(179,53,61):accent;
   stop.ForeColor=Color.FromArgb(207,71,69);stop.Enabled=live;
   Invalidate();
  }
  public void Shortcuts(bool open,bool speak,bool cancel){
   tips.SetToolTip(show,open?"打开桌面助手　Ctrl + Alt + J":"点击查看，唤醒快捷键不可用");
   tips.SetToolTip(mic,speak?"听写一句到草稿　Ctrl + Alt + Space":"点击听写，语音快捷键不可用");
   tips.SetToolTip(stop,cancel?"我来接管　Ctrl + Alt + X":"点击接管，接管快捷键不可用");
  }
  public void Reveal(string text){
   if(IsDisposed)return;
   if(!expanded){
    int bottom=Bottom;
    ClientSize=new Size(Px(385),Px(144));
    if(!Desktop.QA)Top=Math.Max(Screen.FromControl(this).WorkingArea.Top,bottom-Height);
   }
   expanded=true;peek.Text="收起";copyText.Text="复制";
   note.Text=text.Length>0?text.Replace("\r\n","\n").Replace("\n","\r\n"):"还没有文字。可以点听写说一句。";
   note.Visible=copyText.Visible=true;copyText.Enabled=text.Length>0;
   tuck.Stop();tuck.Start();Invalidate();
  }
  void Fold(){
   if(!expanded)return;
   int b=Bottom;expanded=false;tuck.Stop();peek.Text="文字";note.Clear();
   copyText.Visible=note.Visible=false;ClientSize=new Size(Px(385),Px(54));Top=b-Height;Invalidate();
  }
  public void Shutdown(){tuck.Stop();tuck.Dispose();tips.Dispose();Dispose();}
 }
 internal partial class Window {
  [DllImport("user32.dll")] static extern bool RegisterHotKey(IntPtr hWnd,int id,uint fsModifiers,uint vk);
  [DllImport("user32.dll")] static extern bool UnregisterHotKey(IntPtr hWnd,int id);
  const int WakeId=0x4301,SpeakId=0x4302,StopId=0x4303;
  DesktopDock dock;
  bool dockWanted,deskLive,wantsDesk,exitFromTray,hotWake,hotSpeak,hotStop;
  Button deskButton=new Button();
  void SetupDesk(){
   Design(deskButton,"桌面助手",false);header.Controls.Add(deskButton);
   deskButton.Click+=delegate{OpenDesk();};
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
   if(!Desktop.QA)Restore();
   ShowPanel(true,wide);
   if(panelReady)Post("desktop",null);else wantsDesk=true;
  }
  void SendDesk(string command){
   if(quitting)return;
   if(command=="show"){OpenDesk();return;}
   if(command=="dock"&&deskLive)SendDesk("stop");
   if(command!="voice"&&command!="stop"&&command!="dock"&&command!="peek"&&command!="away")return;
   try{
    if(service==null||service.HasExited)return;
    service.StandardInput.WriteLine("desk "+command);service.StandardInput.Flush();
   }catch{Desktop.WindowIssue("DESK_REQUEST");}
  }
  void DropHotKeys(){
   if(!IsHandleCreated)return;
   if(hotWake)UnregisterHotKey(Handle,WakeId);
   if(hotSpeak)UnregisterHotKey(Handle,SpeakId);
   if(hotStop)UnregisterHotKey(Handle,StopId);
   hotWake=hotSpeak=hotStop=false;
  }
  void EndDock(){DropHotKeys();if(dock!=null){dock.Shutdown();dock=null;}}
  void DeskEvent(Dictionary<string,object> m){
   if(quitting)return;
   deskLive=Convert.ToBoolean(m["live"]);dockWanted=Convert.ToBoolean(m["dock"]);
   var label=Str(m,"label");var voice=Convert.ToBoolean(m["voice"]);
   deskButton.Text=deskLive?(voice?"语音中":"桌面进行中"):"桌面助手";
   deskButton.ForeColor=deskLive?Color.FromArgb(49,103,238):muted;
   if(dockWanted){
    if(dock==null){
     dock=new DesktopDock(scale,Dark,SendDesk);
     if(!Desktop.QA){
      hotWake=RegisterHotKey(Handle,WakeId,0x4003,(uint)Keys.J);
      hotSpeak=RegisterHotKey(Handle,SpeakId,0x4003,(uint)Keys.Space);
      hotStop=RegisterHotKey(Handle,StopId,0x4003,(uint)Keys.X);
     }
     dock.Shortcuts(hotWake,hotSpeak,hotStop);dock.Show();
     Desktop.Trace("DOCK_OPEN");
    }
    dock.State(label,deskLive,voice);
   }else if(dock!=null){EndDock();Desktop.Trace("DOCK_CLOSED");}
   if(Convert.ToBoolean(m["show"]))OpenDesk();
   if(panelReady)SendDeskKeys();
  }
  void SendDeskKeys(){Post("deskKeys",new{wake=hotWake,speak=hotSpeak,stop=hotStop});}
  protected override void WndProc(ref Message m){
   if(m.Msg==0x0312&&dockWanted&&!quitting){
    int v=m.WParam.ToInt32();
    if(v==WakeId&&hotWake)OpenDesk();
    if(v==SpeakId&&hotSpeak)SendDesk("voice");
    if(v==StopId&&hotStop&&deskLive)SendDesk("stop");
    return;
   }
   base.WndProc(ref m);
  }
 }
}
