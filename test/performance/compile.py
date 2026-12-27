import subprocess,os,shutil,secrets
from pathlib import Path
root=Path(os.environ['WB_SOURCE'])
bench=Path(os.environ['MEM_LAB'])
orig=Path(os.environ['MEM_ORIGINAL'])
out=orig.parent/('probe-'+secrets.token_hex(3))
shutil.copytree(orig,out,ignore=shutil.ignore_patterns('Workspace.exe'))
for section in ['core','web','adapters']: shutil.copytree(root/section,out/section,dirs_exist_ok=True)
mods = root/'native'
version=Path(os.environ['MEM_STAGE'])/'WindowVersion.cs'
probe=(mods/'Checks.cs').read_text('utf-8-sig')
extra=''
args=[]
if (bench/'History.cs').is_file():
    extra='if(File.ReadAllText(Path.Combine(qa,"scenario.txt")).StartsWith("history")){await HistoryTest(qa); return;}\n   '
    args=[str(bench/'History.cs')]
for a,b in [('await InsertSample("PACKED_ASSIGN',extra+'Desktop.Trace("IDLE_BEGIN");await Task.Delay(18000);Desktop.Trace("IDLE_END");\n   await InsertSample("PACKED_ASSIGN'), ('j<=3','j<=8'),('第 3 份独立材料已收到','第 8 份独立材料已收到'),('third foreground session",430','eighth foreground session",2500'),('NATIVE_FOREGROUND_3_','NATIVE_FOREGROUND_8_'),('Desktop.Trace("NATIVE_HANDOFF_OK");','Desktop.Trace("NATIVE_HANDOFF_OK");\n   Desktop.Trace("REST_BEGIN");await Task.Delay(267000);Desktop.Trace("REST_END");')]:
    assert probe.count(a)==1, a
    probe=probe.replace(a,b)
needle='   await ExpectUi(original,"document.body.innerText.includes(\'第 8 份独立材料已收到\')'
assert needle in probe,needle
probe=probe.replace(needle,r'''   if(File.ReadAllText(Path.Combine(qa,"scenario.txt")).StartsWith("mixed")){
    var web=original.CoreWebView2;
    string expand="Array.from(document.querySelectorAll('*')).find(x=>!x.children.length&&x.textContent.trim().startsWith('展开其余')&&x.getBoundingClientRect().width>0)";
    await web.ExecuteScriptAsync(expand+"?.click()");
    await Task.Delay(450);
    Desktop.Trace("MIX_BEGIN");
    for(int k=1;k<=6;k++){
     string item="Array.from(document.querySelectorAll('*')).find(x=>!x.children.length&&x.textContent.trim().startsWith('MEM-TEST-"+k+"')&&x.getBoundingClientRect().width>0)";
     if(await web.ExecuteScriptAsync("Boolean("+item+")")!="true"){
      await web.ExecuteScriptAsync(expand+"?.click()");
      await Task.Delay(400);
     }
     await ExpectUi(original,item,"history in mixed "+k,30);
     await web.ExecuteScriptAsync("(()=>{window._mbegin=performance.now();"+item+".click()})()");
     string mark="END-"+k+"-900-OK";
     int attempts=0;
     while(attempts++<180){
      string result=await web.ExecuteScriptAsync("(()=>{const s=document.body.innerText;return s.includes('"+mark+"')?[Math.round(performance.now()-window._mbegin),s.length,(s.match(/END-"+k+"-\\d+-OK/g)||[]).length]:false})()");
      if(result!="false"&&result!="null"){Desktop.Trace("MIX_READ "+k+" "+result);break;}
      await Task.Delay(45);
     }
     if(attempts>180)throw new InvalidOperationException("History unavailable while busy");
     await Task.Delay(1300);
    }
    ShowPanel(true,false);
    await Task.Delay(1200);
    await ExpectUi(panel,"UI.current?.counts.running===2&&UI.current.total===24","still busy",20);
    await ExpectUi(original,"document.body.innerText.includes('END-6-900-OK')","both open",20);
    Desktop.Trace("MIX_BOTH");
    await Task.Delay(26000);
    ShowPanel(false,false);
    await Task.Delay(500);
    string lastChat="Array.from(document.querySelectorAll('*')).find(x=>!x.children.length&&x.textContent.trim().startsWith('PACKED_CHAT_8')&&x.getBoundingClientRect().width>0)";
    await web.ExecuteScriptAsync(expand+"?.click()");
    await ExpectUi(original,lastChat,"return to chat 8",35);
    await web.ExecuteScriptAsync(lastChat+".click()");
    await Task.Delay(600);
    ShowPanel(true,false);
    Desktop.Trace("MIX_RETURN");
   }
'''+needle).replace('Task.Delay(267000)','Task.Delay(55000)')
(out/'Checks.cs').write_text(probe,encoding='utf8')
csc=Path(os.environ['WINDIR'])/'Microsoft.NET/Framework64/v4.0.30319/csc.exe'
cmd=[str(csc),'/nologo','/optimize+','/platform:x64','/debug-','/codepage:65001','/utf8output','/target:winexe','/out:'+str(out/'Workspace.exe'),'/r:System.dll','/r:System.Core.dll','/r:System.Drawing.dll','/r:System.Windows.Forms.dll','/win32manifest:'+str(mods/'desktop.manifest'),'/win32icon:'+str(out/'app.ico'),'/r:System.Web.Extensions.dll','/r:Microsoft.Web.WebView2.Core.dll','/r:Microsoft.Web.WebView2.WinForms.dll',str(version),str(mods/'Window.cs'),str(out/'Checks.cs'),str(mods/'Handoff.cs'),str(mods/'Memory.cs'),str(mods/'DesktopDock.cs'),str(mods/'DesktopHost.cs'),str(mods/'Integration.cs')]+args
subprocess.run(cmd,cwd=out,creationflags=subprocess.CREATE_NO_WINDOW,check=True)
(bench/'mix-bench.txt').write_text(str(out/'Workspace.exe'),encoding='utf8')
print('Test entry',out.name)
