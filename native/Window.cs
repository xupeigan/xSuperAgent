using System;
using System.IO;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Diagnostics;
using System.Web.Script.Serialization;
using System.Collections.Generic;
using System.Drawing;
using System.Windows.Forms;
using System.Runtime.InteropServices;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
using System.Security.Cryptography;
using System.Reflection;
[assembly: System.Runtime.Versioning.TargetFramework(".NETFramework,Version=v4.8")]

namespace PersonalHarness {
 internal static class Desktop {
  public static string Home,Runtime,Data,CheckRoot;
  public static bool QA;
  public static string AppName="Super Agent";
  internal static readonly JavaScriptSerializer Json=new JavaScriptSerializer();
  public static void Trace(string text){if(QA)File.AppendAllText(Path.Combine(CheckRoot,"verification.txt"),DateTime.Now.ToString("HH:mm:ss.fff")+" "+text+Environment.NewLine,Encoding.UTF8);}
  public static void WindowIssue(string code){
   try{
    if(String.IsNullOrEmpty(Data)||QA)return;
    string file=Path.Combine(Data,"window-errors.log");
    string line=DateTime.UtcNow.ToString("o")+" "+Release.Version+" "+code+Environment.NewLine;
    if(File.Exists(file)&&new FileInfo(file).Length>196608)File.WriteAllText(file,line,Encoding.UTF8);
    else File.AppendAllText(file,line,Encoding.UTF8);
   }catch{}
  }
  public static void Fail(string m){
   WindowIssue("START_OR_WINDOW_FAILURE");
   Environment.ExitCode=1;
   if(QA)Trace("ERROR "+m);else MessageBox.Show(m,AppName,MessageBoxButtons.OK,MessageBoxIcon.Warning);
  }
  [STAThread] public static void Main(){
   Application.EnableVisualStyles();Application.SetCompatibleTextRenderingDefault(false);
   try{
    CheckRoot=Environment.GetEnvironmentVariable("PH_VERIFY_ROOT");
    QA=!String.IsNullOrEmpty(CheckRoot)&&Path.IsPathRooted(CheckRoot)&&File.Exists(Path.Combine(CheckRoot,"test-scope.txt"));
    Home=Path.GetDirectoryName(Application.ExecutablePath);
    Runtime=File.Exists(Path.Combine(Home,"node.exe"))?Home:Path.GetDirectoryName(Home);
    Data=Path.Combine(QA?CheckRoot:Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"PersonalHarness");
    Directory.CreateDirectory(Data);Trace("Workspace "+Release.Version);
    var tag=BitConverter.ToString(SHA256.Create().ComputeHash(Encoding.UTF8.GetBytes(Data.ToUpperInvariant()))).Substring(0,23);
    bool created;
    using(var gate=new Mutex(true,"Local\\PersonalHarness_App_"+tag,out created))
    using(var recall=new EventWaitHandle(false,EventResetMode.AutoReset,"Local\\PersonalHarness_Show_"+tag)){
     if(!created){recall.Set();return;}
     try{
      string runtime=CoreWebView2Environment.GetAvailableBrowserVersionString(null);
      Trace("WebView2 "+runtime);
     }catch{Fail("未找到可用的 Microsoft Edge WebView2 运行时。请使用公司允许的 WebView2 离线运行时。无需单独安装 Node.js 或 DSH。");return;}
     using(var form=new Window()){
      var reg=ThreadPool.RegisterWaitForSingleObject(recall,(o,t)=>form.RequestShow(),null,-1,false);
      try{Application.Run(form);}finally{reg.Unregister(null);}
     }
     gate.ReleaseMutex();
    }
   }catch(Exception ex){Fail(QA?ex.ToString():"无法启动工作台。请检查 WebView2、可用空间和当前用户的写入权限。\n错误类型　"+ex.GetType().Name);}
  }
 }

 internal partial class Window : Form {
  WebView2 original=new WebView2(),panel=new WebView2();
  Panel header=new Panel(),work=new Panel(),main=new Panel(),side=new Panel(),divider=new Panel();
  Label state=new Label(),headline=new Label(),wait=new Label();
  Button toggle=new Button(),models=new Button(),folder=new Button();
  NotifyIcon tray=new NotifyIcon();
  Process service;
  CoreWebView2Environment environment;
  string dshUrl,panelUrl;
  int active=0,attention=0,chat=0;
  readonly Stopwatch elapsed=Stopwatch.StartNew();
  bool panelReady=false,wantsSettings=false,chatReported=false;
  float scale=1f;
  bool open=true,wide=false,quitting=false,testing=false,ready=false,failed=false;
  bool Dark;Color bg,fg,muted,ruler;
  public Window(){
   AutoScaleMode=AutoScaleMode.None;
   using(var g=CreateGraphics())scale=g.DpiX/96f;
   try{Dark=Convert.ToInt32(Microsoft.Win32.Registry.GetValue(@"HKEY_CURRENT_USER\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize","AppsUseLightTheme",1))==0;}catch{}
   bg=Dark?Color.FromArgb(25,28,34):Color.White;
   fg=Dark?Color.WhiteSmoke:Color.FromArgb(26,34,51);
   muted=Dark?Color.FromArgb(180,189,209):Color.FromArgb(89,100,120);
   ruler=Dark?Color.FromArgb(57,61,75):Color.FromArgb(225,230,239);
   BackColor=bg;ForeColor=fg;Font=new Font("Microsoft YaHei UI",9.5f);
   Text="Super Agent　·　DeepSeek Harness";Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath);
   StartPosition=FormStartPosition.CenterScreen;
   MinimumSize=new Size(Px(640),Px(490));
   var area=Screen.PrimaryScreen.WorkingArea;
   Size=new Size(Math.Min(area.Width,Px(1560)),Math.Min(area.Height,Px(1000)));
   if(area.Width<Px(1520))WindowState=FormWindowState.Maximized;
   open=area.Width>=Px(1140);
   try{
    string ui=Path.Combine(Desktop.Data,"panel-mode.txt");
    if(File.Exists(ui))open=File.ReadAllText(ui).Trim()=="open";
   }catch{}
   if(Desktop.QA){
    Opacity=0;ShowInTaskbar=false;StartPosition=FormStartPosition.Manual;Location=new Point(-2600,-2100);
    WindowState=FormWindowState.Normal;Size=new Size(Px(1450),Px(868));open=true;
   }
   header.Height=Px(43);header.Dock=DockStyle.Top;header.BackColor=bg;
   header.Paint+=delegate(object o,PaintEventArgs e){using(var pen=new Pen(ruler))e.Graphics.DrawLine(pen,0,header.Height-1,header.Width,header.Height-1);};
   work.Dock=DockStyle.Fill;main.BackColor=side.BackColor=bg;divider.BackColor=ruler;
   Controls.Add(work);Controls.Add(header);work.Controls.AddRange(new Control[]{main,divider,side});
   headline.Text="个人工作台";headline.Font=new Font("Microsoft YaHei UI",10.2f,FontStyle.Bold);headline.AutoSize=false;headline.TextAlign=ContentAlignment.MiddleLeft;
   state.AutoEllipsis=true;state.TextAlign=ContentAlignment.MiddleLeft;state.Font=new Font("Microsoft YaHei UI",9);state.ForeColor=muted;state.Text="正在启动…";
   Design(models,"模型设置",false);Design(folder,"个人数据",false);Design(toggle,"Super Agent",true);
   header.Controls.AddRange(new Control[]{headline,state,folder,models,toggle});SetupMonitoring();SetupDesk();
   toggle.Click+=delegate{ShowPanel(!open||wide,false);};
   folder.Click+=delegate{OpenFolder(Desktop.Data);};
   models.Click+=delegate{ShowPanel(true,false);if(panelReady)Post("settings",null);else wantsSettings=true;};
   wait.Text="正在启动 DeepSeek Harness…";wait.Font=new Font("Microsoft YaHei UI",11);wait.TextAlign=ContentAlignment.MiddleCenter;wait.Dock=DockStyle.Fill;wait.ForeColor=muted;
   main.Controls.Add(wait);main.Controls.Add(original);side.Controls.Add(panel);
   original.Dock=DockStyle.Fill;panel.Dock=DockStyle.Fill;original.DefaultBackgroundColor=panel.DefaultBackgroundColor=bg;
   original.Visible=false;
   work.Resize+=delegate{Arrange();};header.Resize+=delegate{Arrange();};
   Shown+=async delegate{Arrange();await Launch();};
   FormClosing+=ClosingWindow;FormClosed+=delegate{EndDock();tray.Visible=false;tray.Dispose();};
   tray.BalloonTipClicked+=delegate{Restore();ShowPanel(true,false);};
   Resize+=delegate{if(Visible&&WindowState!=FormWindowState.Minimized)tray.Visible=false;};
   tray.Text="Super Agent · 双击返回工作台";tray.Icon=Icon;tray.DoubleClick+=delegate{Restore();};
   var menu=new ContextMenuStrip();menu.Items.Add("打开工作台",null,delegate{Restore();});menu.Items.Add("桌面助手",null,delegate{OpenDesk();});menu.Items.Add("显示或关闭悬浮条",null,delegate{SendDesk("dock");});menu.Items.Add("我来接管",null,delegate{SendDesk("stop");});menu.Items.Add("标记问题",null,delegate{MarkNow();});menu.Items.Add("保存并退出",null,delegate{exitFromTray=true;Restore();Close();exitFromTray=false;});tray.ContextMenuStrip=menu;
  }
  int Px(int v){return (int)Math.Round(scale*v);}
  void Design(Button b,string text,bool primary){
   b.Text=text;b.FlatStyle=FlatStyle.Flat;b.FlatAppearance.BorderSize=0;b.Cursor=Cursors.Hand;b.UseVisualStyleBackColor=false;
   b.BackColor=primary?Color.FromArgb(49,103,238):bg;b.ForeColor=primary?Color.White:muted;
   b.Font=new Font(primary?"Segoe UI":"Microsoft YaHei UI",primary?9.6f:9.1f,primary?FontStyle.Bold:FontStyle.Regular);
   b.FlatAppearance.MouseOverBackColor=primary?Color.FromArgb(41,87,203):ruler;
  }
  void Arrange(){
   if(IsDisposed||work.Width<100||work.Height<60)return;
   int w=work.ClientSize.Width,h=work.ClientSize.Height;
   headline.SetBounds(Px(16),0,Px(94),header.Height-1);
   toggle.SetBounds(w-Px(149),Px(6),Px(136),Px(30));
   models.SetBounds(w-Px(237),Px(6),Px(82),Px(30));
   folder.SetBounds(w-Px(321),Px(6),Px(82),Px(30));
   issue.SetBounds(w-Px(406),Px(6),Px(82),Px(30));
   deskButton.SetBounds(w-Px(502),Px(6),Px(93),Px(30));deskButton.Visible=w>=Px(770);
   headline.Visible=w>=Px(895);
   int stateX=headline.Visible?Px(112):Px(12);
   state.SetBounds(stateX,0,Math.Max(10,w-Px(deskButton.Visible?509:413)-stateX),header.Height-1);
   int width=wide||w<Px(1060)?w:Math.Min(Px(590),Math.Max(Px(438),(int)(w*.35)));
   int left=open?w-width:w;
   work.SuspendLayout();
   main.Visible=left>0;
   main.SetBounds(0,0,Math.Max(1,left),h);side.Visible=open;
   side.SetBounds(left+1,0,Math.Max(1,width-1),h);
   divider.Visible=open&&left>0;divider.SetBounds(left,0,1,h);
   work.ResumeLayout();
   toggle.Text=(open?"收起":"打开")+"  Super Agent";
   if(toast.Length>0)state.Text=toast;
   else if(ready){state.Text=active+attention==0?"●  本机运行　 Ctrl + Shift + J":String.Format("原版 {0}    委派与排队 {1}    待处理 {2}",chat,Math.Max(0,active-chat),attention);}
  }
  void ShowPanel(bool value,bool full){
   open=value;wide=full;Arrange();Post("wide",wide);MemoryTargets();
   try{if(!Desktop.QA)File.WriteAllText(Path.Combine(Desktop.Data,"panel-mode.txt"),open?"open":"closed",Encoding.UTF8);}catch{Desktop.WindowIssue("PANEL_STATE");}
   if(open){panel.Focus();}else{original.Focus();}
  }
  protected override bool ProcessCmdKey(ref Message msg,Keys keyData){
   if(deskLive&&keyData==Keys.Escape){SendDesk("stop");return true;}
   if(keyData==(Keys.Control|Keys.Shift|Keys.M)){MarkNow();return true;}
   if(keyData==(Keys.Control|Keys.Shift|Keys.J)){ShowPanel(!open,false);return true;}
   return base.ProcessCmdKey(ref msg,keyData);
  }
  public void RequestShow(){Ui(()=>Restore());}
  void Restore(){tray.Visible=false;Show();if(WindowState==FormWindowState.Minimized)WindowState=FormWindowState.Normal;Activate();BringToFront();}
  void Ui(Action a){if(IsHandleCreated&&!IsDisposed)try{BeginInvoke(a);}catch(InvalidOperationException){}}
  void OpenFolder(string path){
   try{if(Directory.Exists(path)&&!Desktop.QA)Process.Start(new ProcessStartInfo("explorer.exe","\""+path+"\""){UseShellExecute=false});}
   catch{MessageBox.Show(this,"请手动打开目录\n"+path,Text);}
  }
  void Post(string op,object value){
   if(panel.CoreWebView2!=null)try{panel.CoreWebView2.PostWebMessageAsJson(Desktop.Json.Serialize(new{op=op,value=value}));}catch(InvalidOperationException){}
  }
  void Meter(string name){
   try{if(service!=null&&!service.HasExited)service.StandardInput.WriteLine(name+" "+elapsed.ElapsedMilliseconds);}catch{}
  }
  async Task Launch(){
   try{
    var options=new CoreWebView2EnvironmentOptions();
    options.Language="zh-CN";options.AdditionalBrowserArguments="--disable-background-networking --disable-sync --no-first-run";
    var web=CoreWebView2Environment.CreateAsync(null,Path.Combine(Desktop.Data,"webview"),options);
    var si=new ProcessStartInfo(Path.Combine(Desktop.Runtime,"node.exe")){
     WorkingDirectory=Desktop.Home,Arguments="--use-system-ca --no-warnings=ExperimentalWarning core/server.mjs \""+Desktop.Data+"\"",
     CreateNoWindow=true,WindowStyle=ProcessWindowStyle.Hidden,UseShellExecute=false,
     RedirectStandardInput=true,RedirectStandardOutput=true,RedirectStandardError=true,StandardOutputEncoding=Encoding.UTF8,StandardErrorEncoding=Encoding.UTF8};
    si.EnvironmentVariables["NODE_OPTIONS"]="";
    si.EnvironmentVariables["NODE_PATH"]="";
    service=new Process{StartInfo=si,EnableRaisingEvents=true};
    service.OutputDataReceived+=delegate(object o,DataReceivedEventArgs e){if(!String.IsNullOrEmpty(e.Data))Ui(()=>Message(e.Data));};
    service.ErrorDataReceived+=delegate(object o,DataReceivedEventArgs e){if(Desktop.QA&&!String.IsNullOrEmpty(e.Data))Desktop.Trace("Node "+e.Data.Substring(0,Math.Min(160,e.Data.Length)));};
    service.Exited+=delegate{Ui(()=>{if(!quitting&&!failed)Fail("工作台服务已停止，请重新打开程序。");});};
    if(!service.Start())throw new IOException("无法启动本机服务。");
    service.BeginOutputReadLine();service.BeginErrorReadLine();Meter("toolbar_ready");
    environment=await web;
    await panel.EnsureCoreWebView2Async(environment);
    Configure(panel,true);Navigate(panel,panelUrl);
    await original.EnsureCoreWebView2Async(environment);
    Configure(original,false);Navigate(original,dshUrl);
    if(Desktop.QA&&!testing){testing=true;await Verify();}
   }catch(Exception ex){Fail(Desktop.QA?ex.ToString():"启动工作台失败。请检查 WebView2 和本机权限。\n错误类型　"+ex.GetType().Name);}
  }
  bool Trusted(string url,string expected){
   Uri a,b;
   return Uri.TryCreate(url,UriKind.Absolute,out a)&&Uri.TryCreate(expected,UriKind.Absolute,out b)&&a.Host=="127.0.0.1"&&b.Host==a.Host&&a.Port==b.Port&&a.Scheme=="http"&&b.Scheme=="http";
  }
  void Configure(WebView2 view,bool isPanel){
   var c=view.CoreWebView2;
   c.Settings.AreDevToolsEnabled=false;c.Settings.IsStatusBarEnabled=false;c.Settings.AreHostObjectsAllowed=false;
   c.Settings.IsWebMessageEnabled=true;c.Settings.IsPasswordAutosaveEnabled=false;c.Settings.IsGeneralAutofillEnabled=false;
   c.Settings.IsZoomControlEnabled=true;c.Settings.AreBrowserAcceleratorKeysEnabled=false;
   c.AddWebResourceRequestedFilter("*",CoreWebView2WebResourceContext.All);
   c.WebResourceRequested+=delegate(object o,CoreWebView2WebResourceRequestedEventArgs e){
    string u=e.Request.Uri;
    if((u.StartsWith("https:",StringComparison.OrdinalIgnoreCase)||u.StartsWith("http:",StringComparison.OrdinalIgnoreCase))&&!Trusted(u,isPanel?panelUrl:dshUrl)){
     e.Response=environment.CreateWebResourceResponse(null,403,"Unavailable","Content-Type: text/plain");
    }
   };
   if(Desktop.QA)c.WebResourceResponseReceived+=delegate(object o,CoreWebView2WebResourceResponseReceivedEventArgs e){
    if(e.Response.StatusCode>=400){Uri u;if(Uri.TryCreate(e.Request.Uri,UriKind.Absolute,out u))Desktop.Trace("Asset "+e.Response.StatusCode+" "+Path.GetFileName(u.AbsolutePath));}
   };
   c.NavigationStarting+=delegate(object o,CoreWebView2NavigationStartingEventArgs e){if(e.Uri!="about:blank"&&!Trusted(e.Uri,isPanel?panelUrl:dshUrl))e.Cancel=true;};
   c.NavigationCompleted+=delegate(object o,CoreWebView2NavigationCompletedEventArgs e){
    Desktop.Trace((isPanel?"Panel":"Harness")+" navigation "+e.IsSuccess+" "+e.WebErrorStatus);
    if(!isPanel&&e.IsSuccess){original.Visible=true;wait.Visible=false;SendPreferences();scheduledAt=elapsed.ElapsedMilliseconds+3000;}
   };
   c.NewWindowRequested+=delegate(object o,CoreWebView2NewWindowRequestedEventArgs e){e.Handled=true;};
   c.PermissionRequested+=delegate(object o,CoreWebView2PermissionRequestedEventArgs e){
    if(e.PermissionKind!=CoreWebView2PermissionKind.ClipboardRead)e.State=CoreWebView2PermissionState.Deny;
   };
   c.ProcessFailed+=delegate{state.Text="页面进程异常，请重启工作台";Meter("web_error");Desktop.WindowIssue("WEBVIEW_PROCESS");Desktop.Trace("web process failed");};
   if(isPanel)c.WebMessageReceived+=delegate(object o,CoreWebView2WebMessageReceivedEventArgs e){
    if(Trusted(e.Source,panelUrl)){
     if(e.WebMessageAsJson=="12383")MarkNow();else OnPanel(e.WebMessageAsJson);
    }
   };
   if(!isPanel)c.WebMessageReceived+=delegate(object o,CoreWebView2WebMessageReceivedEventArgs e){
    if(!Trusted(e.Source,dshUrl))return;
    if(e.WebMessageAsJson=="12383")MarkNow();
    if(e.WebMessageAsJson=="12384")Meter("history_window");
    if(e.WebMessageAsJson=="12385"){Meter("history_trim");restingHistory=true;MemoryTargets();}
    if(e.WebMessageAsJson=="12388"){if(restingHistory)Meter("history_restore");restingHistory=false;MemoryTargets();}
    if(e.WebMessageAsJson=="12386")Meter("adapter_limited");
    if(e.WebMessageAsJson=="12387"){restingHistory=false;Meter("adapter_loaded");SendPreferences();MemoryTargets();}
    if(e.WebMessageAsJson=="12381")ShowPanel(!open,false);
    if(e.WebMessageAsJson=="12382"&&!chatReported){chatReported=true;Meter("chat_ready");}
   };
   c.AddScriptToExecuteOnDocumentCreatedAsync("window.addEventListener('keydown',function(e){if(e.ctrlKey&&e.shiftKey&&e.code==='KeyM'){e.preventDefault();e.stopImmediatePropagation();if(!e.repeat)window.chrome.webview.postMessage(12383);return}if(e.ctrlKey&&e.shiftKey&&e.code==='KeyJ'){e.preventDefault();"+(isPanel?"window.chrome.webview.postMessage({op:'collapse'});":"window.chrome.webview.postMessage(12381);")+"}},true);");
   if(!isPanel)c.AddScriptToExecuteOnDocumentCreatedAsync("if(window===top){let n=0;const check=setInterval(()=>{if(document.querySelector('[contenteditable=true],textarea')){clearInterval(check);window.chrome.webview.postMessage(12382)}else if(++n>360)clearInterval(check)},250)}");
  }
  void Navigate(WebView2 v,string url){
   if(!String.IsNullOrEmpty(url)&&Trusted(url,url)&&v.CoreWebView2!=null)v.CoreWebView2.Navigate(url);
  }
  string Str(Dictionary<string,object> p,string k){object v;return p.TryGetValue(k,out v)?Convert.ToString(v):"";}
  void Message(string json){
   if(quitting)return;
   try{
    var m=Desktop.Json.Deserialize<Dictionary<string,object>>(json);
    string op=Str(m,"event");MonitorEvent(op,m);
    if(op=="panel"){panelUrl=Str(m,"url");Navigate(panel,panelUrl);}
    if(op=="dsh"){
     dshUrl=Str(m,"url");Navigate(original,dshUrl);ready=true;Arrange();Desktop.Trace("native host ready");
    }
    if(op=="reminder"&&!quitting&&!Desktop.QA&&(WindowState==FormWindowState.Minimized||!Visible&&tray.Visible)){
     bool done=Convert.ToBoolean(m["done"]),needs=Convert.ToBoolean(m["attention"]);
     string hint=needs?(done?"已有批次完成，另有事项需要处理。":"有委派需要你处理。"):"有一批任务全部完成，可以查看结果。";
     try{tray.Visible=true;tray.ShowBalloonTip(6000,"Super Agent",hint,ToolTipIcon.Info);}
     catch{Desktop.WindowIssue("NOTIFICATION");}
    }
    if(op=="counts"){if(active==0&&Convert.ToInt32(m["active"])>0)scheduledAt=elapsed.ElapsedMilliseconds+1000;active=Convert.ToInt32(m["active"]);chat=m.ContainsKey("chat")?Convert.ToInt32(m["chat"]):0;attention=Convert.ToInt32(m["attention"]);if(active>0)restingHistory=false;MemoryTargets();Arrange();}
    if(op=="desktop")DeskEvent(m);
    if(op=="deskPeek"&&dockWanted&&dock!=null)dock.Reveal(Str(m,"text"));
    if(op=="openPanel"){ShowPanel(true,false);}
    if(op=="engineError"){ready=false;original.Visible=false;wait.Visible=true;wait.Text=Str(m,"message");state.Text="引擎未连接";ShowPanel(true,false);Post("settings",null);Desktop.Trace("engine error");}
    if(op=="fatal")Fail(Str(m,"message"));
   }catch(Exception ex){Desktop.Trace("host message error "+ex.GetType().Name);}
  }
  void OnPanel(string json){
   if(quitting)return;
   try{
    var m=Desktop.Json.Deserialize<Dictionary<string,object>>(json);
    var op=Str(m,"op");
    if(op=="ready"){panelReady=true;MemoryTargets();SendDeskKeys();if(wantsDesk){wantsDesk=false;Post("desktop",null);}Meter("panel_ready");if(wantsSettings){wantsSettings=false;Post("settings",null);}}
    if(op=="uiError")Meter("ui_failure");
    if(op=="handoff")DraftChat(Str(m,"text"));
    if(op=="wide")ShowPanel(true,!wide);
    if(op=="collapse")ShowPanel(false,false);
    if(op=="data")OpenFolder(Desktop.Data);
    if(op=="miniLicenses")OpenFolder(Path.Combine(Desktop.Home,"desktop-licenses"));
    if(op=="licenses")OpenFolder(Path.Combine(Desktop.Runtime,"licenses"));
    if(op=="reveal"){
     var path=Path.GetFullPath(Str(m,"file"));
     if((path.StartsWith(Path.Combine(Desktop.Data,"exports")+"\\",StringComparison.OrdinalIgnoreCase)||path.StartsWith(Path.Combine(Desktop.Data,"progress")+"\\",StringComparison.OrdinalIgnoreCase))&&File.Exists(path))OpenFolder(Path.GetDirectoryName(path));
    }
    if(op=="folder"&&!Desktop.QA){
     using(var picker=new FolderBrowserDialog()){
      picker.Description="选择本批次允许访问的本机项目目录";picker.ShowNewFolderButton=false;
      if(picker.ShowDialog(this)==DialogResult.OK)Post("folder",picker.SelectedPath);
     }
    }
   }catch(Exception ex){Desktop.Trace("panel command "+ex.GetType().Name);}
  }
  async Task VerifyChat(){
   if(!Desktop.QA||!File.Exists(Path.Combine(Desktop.CheckRoot,"test-chat.txt"))||File.Exists(Path.Combine(Desktop.Data,"settings","models.json")))return;
   var c=original.CoreWebView2;
   if((await c.ExecuteScriptAsync("document.body.innerText.includes('离线演示')"))!="true")throw new Exception("Offline test scope unavailable");
   original.Focus();
   await c.ExecuteScriptAsync("document.querySelector('[contenteditable=true]').focus()");
   await c.CallDevToolsProtocolMethodAsync("Input.insertText","{\"text\":\"自检样例，请给出工作台提示\"}");
   await Task.Delay(220);
   await c.CallDevToolsProtocolMethodAsync("Input.dispatchKeyEvent","{\"type\":\"rawKeyDown\",\"key\":\"Enter\",\"code\":\"Enter\",\"windowsVirtualKeyCode\":13}");
   await c.CallDevToolsProtocolMethodAsync("Input.dispatchKeyEvent","{\"type\":\"keyUp\",\"key\":\"Enter\",\"code\":\"Enter\",\"windowsVirtualKeyCode\":13}");
   for(int j=0;j<100;j++){
    await Task.Delay(250);
    if((await c.ExecuteScriptAsync("document.body.innerText.includes('当前没有连接公司模型')"))=="true"){
     Desktop.Trace("ORIGINAL_CHAT_OK");await Task.Delay(650);return;
    }
   }
   throw new Exception("Offline chat did not answer");
  }
  async Task Verify(){
   for(int i=0;i<310&&!quitting;i++){
    await Task.Delay(350);
    if(i%30==15)Desktop.Trace("UI "+ready+" "+original.Visible+" "+open+" "+panel.Visible+" "+work.Width);
    if(!ready||!original.Visible)continue;
    var a=await panel.CoreWebView2.ExecuteScriptAsync("Boolean(document.querySelector('#goal') && document.body.innerText.includes('Super Agent'))");
    var b=await original.CoreWebView2.ExecuteScriptAsync("Boolean(document.querySelector('[contenteditable=true],textarea')&&document.querySelector('[contenteditable=true],textarea').getBoundingClientRect().width>12&&(document.body.innerText.includes('新会话')||document.body.innerText.includes('默认工作区')||document.body.innerText.includes('工作区内修改')))");
    if(i%30==15){
     Desktop.Trace("DOM panel "+a+" main "+b);
     foreach(var surface in new[]{panel,original}){
      string state=await surface.CoreWebView2.ExecuteScriptAsync("JSON.stringify([document.readyState,document.querySelectorAll('[contenteditable=true],textarea').length,document.body?.innerText?.length||0])");
      Desktop.Trace("DOM "+state);
     }
    }
    if(a!="true"||b!="true")continue;
    Desktop.Trace("BOTH_READY");
    await original.CoreWebView2.ExecuteScriptAsync("(()=>{if(document.body.innerText.includes('预览版说明'))Array.from(document.querySelectorAll('button')).find(x=>x.innerText.trim()==='继续')?.click()})()");
    await Task.Delay(550);
    using(var fs=new FileStream(Path.Combine(Desktop.CheckRoot,"native-panel-"+Release.Version+".png"),FileMode.Create,FileAccess.Write))await panel.CoreWebView2.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,fs);
    using(var fs=new FileStream(Path.Combine(Desktop.CheckRoot,"native-main-"+Release.Version+".png"),FileMode.Create,FileAccess.Write))await original.CoreWebView2.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,fs);
    if(File.Exists(Path.Combine(Desktop.CheckRoot,"test-flow.txt"))){
     await VerifyPortable();Desktop.Trace("QA_SUCCESS");Close();return;
    }
    await VerifyChat();
    ShowPanel(true,true);await Task.Delay(120);ShowPanel(false,false);await Task.Delay(120);ShowPanel(true,false);
    var trigger=await panel.CoreWebView2.ExecuteScriptAsync("(()=>{if(document.querySelector('[data-go^=\\\"batch:\\\"]'))return 'restored';document.querySelector('[data-go=demo]')?.click();document.querySelector('#modalOK')?.click();return 'started'})()");
    Desktop.Trace("Demo "+trigger);
    if(trigger.Contains("started")){
     for(int j=0;j<50;j++){await Task.Delay(250);if((await panel.CoreWebView2.ExecuteScriptAsync("document.querySelectorAll('#taskRows .cell').length"))=="6")break;}
     if((await panel.CoreWebView2.ExecuteScriptAsync("document.querySelectorAll('#taskRows .cell').length"))!="6")throw new Exception("No local rows");
    }
    if(File.Exists(Path.Combine(Desktop.CheckRoot,"hold-open.txt"))){Desktop.Trace("MEASURE_READY");await Task.Delay(18000);}
    Desktop.Trace("QA_SUCCESS");Close();return;
   }
   if(!quitting)throw new Exception("The two WebView2 surfaces did not initialize");
  }
  void Fail(string message){
   if(failed||quitting)return;failed=true;Desktop.Fail(message);Close();
  }
  async void ClosingWindow(object sender,FormClosingEventArgs e){
   if(quitting)return;
   e.Cancel=true;
   if((active>0||dockWanted&&!exitFromTray)&&!Desktop.QA&&!failed&&e.CloseReason==CloseReason.UserClosing){
    var result=MessageBox.Show(this,(active>0?"还有 "+active+" 项会话、委派或桌面操作待处理。":"桌面悬浮条正在使用。")+"是否留在后台继续？\n\n是　最小化到通知区域并继续工作\n否　保存当前进度并完全退出\n取消　留在窗口","Super Agent",MessageBoxButtons.YesNoCancel,MessageBoxIcon.Question);
    if(result==DialogResult.Cancel)return;
    if(result==DialogResult.Yes){tray.Visible=true;Hide();return;}
   }
   Meter("window_shutdown");quitting=true;EndDock();Enabled=false;state.Text="正在保存进度…";tray.Visible=false;
   try{
    if(service!=null&&!service.HasExited){
     service.StandardInput.WriteLine("quit");service.StandardInput.Flush();
     bool ok=await Task.Run(()=>service.WaitForExit(12500));
     if(!ok&&!service.HasExited)service.Kill();
     Desktop.Trace("Service exited "+ok);
    }
   }catch(Exception ex){Desktop.Trace("exit issue "+ex.GetType().Name);}
   if(!IsDisposed)BeginInvoke(new Action(Close));
  }
 }
}
