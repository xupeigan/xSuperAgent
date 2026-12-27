"""Super Agent window scopes. No desktop fallback, clipboard, shell or system-wide input."""
from __future__ import annotations
import ctypes as c
from ctypes import wintypes as w
import os, re, secrets, time
from PIL import Image, ImageChops, ImageStat

U=c.WinDLL('user32',use_last_error=True)
G=c.WinDLL('gdi32',use_last_error=True)
K=c.WinDLL('kernel32',use_last_error=True)
D=c.WinDLL('dwmapi',use_last_error=True)
PTR=c.c_void_p
L=c.c_ssize_t
UL=c.c_size_t
CALL=c.WINFUNCTYPE(w.BOOL,w.HWND,L)
def sig(api,name,result,*args):
 f=getattr(api,name);f.argtypes=args;f.restype=result;return f
try:sig(U,'SetProcessDpiAwarenessContext',w.BOOL,PTR)(PTR(-4))
except (AttributeError,OSError):pass
enum=sig(U,'EnumWindows',w.BOOL,CALL,L)
valid=sig(U,'IsWindow',w.BOOL,w.HWND)
enabled=sig(U,'IsWindowEnabled',w.BOOL,w.HWND)
visible=sig(U,'IsWindowVisible',w.BOOL,w.HWND)
iconic=sig(U,'IsIconic',w.BOOL,w.HWND)
title=sig(U,'GetWindowTextW',c.c_int,w.HWND,w.LPWSTR,c.c_int)
klass=sig(U,'GetClassNameW',c.c_int,w.HWND,w.LPWSTR,c.c_int)
client=sig(U,'GetClientRect',w.BOOL,w.HWND,c.POINTER(w.RECT))
process=sig(U,'GetWindowThreadProcessId',w.DWORD,w.HWND,c.POINTER(w.DWORD))
anc=sig(U,'GetAncestor',w.HWND,w.HWND,w.UINT)
styles=sig(U,'GetWindowLongW',w.LONG,w.HWND,c.c_int)
display=sig(U,'GetWindowDisplayAffinity',w.BOOL,w.HWND,c.POINTER(w.DWORD))
cloaked=sig(D,'DwmGetWindowAttribute',w.LONG,w.HWND,w.DWORD,PTR,w.DWORD)
openproc=sig(K,'OpenProcess',w.HANDLE,w.DWORD,w.BOOL,w.DWORD)
query=sig(K,'QueryFullProcessImageNameW',w.BOOL,w.HANDLE,w.DWORD,w.LPWSTR,c.POINTER(w.DWORD))
times=sig(K,'GetProcessTimes',w.BOOL,w.HANDLE,PTR,PTR,PTR,PTR)
close=sig(K,'CloseHandle',w.BOOL,w.HANDLE)
getdc=sig(U,'GetDC',w.HDC,w.HWND)
releasedc=sig(U,'ReleaseDC',c.c_int,w.HWND,w.HDC)
dupdc=sig(G,'CreateCompatibleDC',w.HDC,w.HDC)
dropdc=sig(G,'DeleteDC',w.BOOL,w.HDC)
dropobj=sig(G,'DeleteObject',w.BOOL,PTR)
bitmap=sig(G,'CreateDIBSection',PTR,w.HDC,PTR,w.UINT,c.POINTER(PTR),w.HANDLE,w.DWORD)
select=sig(G,'SelectObject',PTR,w.HDC,PTR)
render=sig(U,'PrintWindow',w.BOOL,w.HWND,w.HDC,w.UINT)
flush=sig(G,'GdiFlush',w.BOOL)
childat=sig(U,'ChildWindowFromPointEx',w.HWND,w.HWND,w.POINT,w.UINT)
towin=sig(U,'ScreenToClient',w.BOOL,w.HWND,c.POINTER(w.POINT))
toscreen=sig(U,'ClientToScreen',w.BOOL,w.HWND,c.POINTER(w.POINT))
send=sig(U,'SendMessageTimeoutW',L,w.HWND,w.UINT,UL,L,w.UINT,w.UINT,c.POINTER(UL))
KEYS={'cmd.exe','powershell.exe','pwsh.exe','windowsterminal.exe','conhost.exe','consent.exe','credentialuibroker.exe',
      'logonui.exe','winlogon.exe','keepass.exe','keepassxc.exe','1password.exe','bitwarden.exe','workspace.exe','superagent.exe','taskmgr.exe','regedit.exe','mstsc.exe','mmc.exe','wt.exe'}
HIDDEN=re.compile(r'密码|密钥|口令|验证码|支付确认|credential|password|private key|one.time passcode|windows security',re.I)

class Denied(Exception):pass
def need(test,code='WINDOW_CHANGED'):
 if not test:raise Denied(code)
def text(f,h):
 buf=c.create_unicode_buffer(512)
 n=f(h,buf,len(buf))
 need(n<511)
 return buf.value.strip()
def pid(h):
 p=w.DWORD();need(process(h,c.byref(p)))
 return p.value
def info(h,fixture=0):
 need(valid(h) and h==anc(h,2) and visible(h) and not iconic(h) and enabled(h))
 if fixture:need(pid(h)==fixture,'FIXTURE_ONLY')
 hidden=w.DWORD();aff=w.DWORD()
 need(not (cloaked(h,14,c.byref(hidden),4)==0 and hidden.value))
 need(not (display(h,c.byref(aff)) and aff.value),'PROTECTED')
 name=text(title,h);cls=text(klass,h)
 need(name and cls and cls not in {'Progman','WorkerW','Shell_TrayWnd','#32768','ConsoleWindowClass','CASCADIA_HOSTING_WINDOW_CLASS'} and not HIDDEN.search(name),'PROTECTED')
 p=pid(h);handle=openproc(0x1000,False,p)
 need(handle and p!=os.getpid())
 try:
  size=w.DWORD(1024);x=c.create_unicode_buffer(size.value)
  a,b,d,e=[c.c_ulonglong() for _ in range(4)]
  need(query(handle,0,x,c.byref(size)) and times(handle,c.byref(a),c.byref(b),c.byref(d),c.byref(e)))
  exe=os.path.basename(x.value).lower()
  need(exe and exe not in KEYS,'PROTECTED')
 finally:close(handle)
 r=w.RECT();need(client(h,c.byref(r)))
 need(96<=r.right<=8192 and 48<=r.bottom<=8192 and r.right*r.bottom<=16000000,'WINDOW_SIZE')
 return (h,p,a.value,cls,name,exe,r.right,r.bottom)

def windows(fixture=0):
 items={}
 def visit(h,_):
  try:
   # Never retain a raw HWND or Window title in diagnostics. Tokens live in this worker.
   if fixture and pid(h)!=fixture:return True
   row=info(h,fixture)
   items[secrets.token_hex(12)]=row
  except Exception:pass
  return len(items)<120
 enum(CALL(visit),0)
 return items

def capture(scope,fixture=0):
 h=scope[0];width,height=scope[-2:]
 need(info(h,fixture)==scope)
 source=getdc(h);need(source,'CAPTURE')
 dc=image=previous=None
 try:
  dc=dupdc(source);need(dc,'CAPTURE')
  class Header(c.Structure):
   _fields_=[('size',w.DWORD),('width',w.LONG),('height',w.LONG),('planes',w.WORD),('bits',w.WORD),('rest',w.DWORD*6)]
  hdr=Header(40,width,-height,1,32)
  data=PTR()
  image=bitmap(source,c.byref(hdr),0,c.byref(data),None,0)
  need(image and data.value,'CAPTURE')
  previous=select(dc,image);need(previous and previous!=PTR(-1).value,'CAPTURE')
  # PW_CLIENTONLY | PW_RENDERFULLCONTENT. Never copy the containing screen or another window.
  need(render(h,dc,3),'CAPTURE')
  flush()
  view=Image.frombytes('RGB',(width,height),c.string_at(data,width*height*4),'raw','BGRX')
 finally:
  if previous and previous!=PTR(-1).value:select(dc,previous)
  if image:dropobj(image)
  if dc:dropdc(dc)
  releasedc(h,source)
 need(info(h,fixture)==scope)
 limits=view.convert('L').getextrema()
 need(limits[1]-limits[0]>6,'BLANK')
 return view

def box_pixels(size,region):
 need(isinstance(region,list) and len(region)==4 and all(type(v) is int and 0<=v<=1000 for v in region),'REGION')
 x1,y1,x2,y2=region;w1,h1=size
 box=(round(x1*w1/1000),round(y1*h1/1000),round(x2*w1/1000),round(y2*h1/1000))
 need(box[2]-box[0]>=48 and box[3]-box[1]>=32,'REGION')
 return box

def send_to(child,msg,a=0,b=0):
 result=UL()
 need(send(child,msg,a,b,0x0002|0x0020,450,c.byref(result)),'NO_ACK')
 return result.value

def target_at(scope,x,y):
 # ChildWindowFromPointEx descends only through this window. No hardware input is injected.
 root=scope[0];screen=w.POINT(x,y);need(toscreen(root,c.byref(screen)))
 h=root
 for _ in range(18):
  point=w.POINT(screen.x,screen.y);need(towin(h,c.byref(point)))
  found=childat(h,point,7)
  if not found or found==h:break
  need(anc(found,2)==root and pid(found)==scope[1] and enabled(found))
  h=found
 point=w.POINT(screen.x,screen.y)
 need(towin(h,c.byref(point)) and enabled(h) and visible(h) and anc(h,2)==root and pid(h)==scope[1])
 need(0<=point.x<32768 and 0<=point.y<32768)
 return h,point,screen

def changed(before,after,x,y):
 need(before.size==after.size)
 def delta(a,b):return ImageStat.Stat(ImageChops.difference(a,b)).mean[0]
 a=before.convert('L');b=after.convert('L')
 rect=(max(0,x-34),max(0,y-22),min(a.width,x+35),min(a.height,y+23))
 # Reject a shifted control even when a large blank background hides a local difference.
 return delta(a.resize((140,90)),b.resize((140,90)))>2.5 or delta(a.crop(rect),b.crop(rect))>3.0

def spot(scope,box,previous,point,fixture=0):
 # Return a short-lived screen position, never an input event or desktop capture.
 need(isinstance(point,dict) and all(type(point.get(k)) is int and 0<=point[k]<=1000 for k in ('x','y')),'ACTION')
 x=round((previous.width-1)*point['x']/1000);y=round((previous.height-1)*point['y']/1000)
 fresh=capture(scope,fixture).crop(box)
 need(not changed(previous,fresh,x,y),'STALE')
 h=scope[0];pt=w.POINT(x+box[0],y+box[1])
 need(info(h,fixture)==scope and toscreen(h,c.byref(pt)))
 return {'x':pt.x,'y':pt.y,'window':int(h)}

def apply(scope,box,previous,act,fixture=0):
 op=act['kind']
 need(op in {'click','fill','scroll'},'ACTION')
 need(all(type(act[k])is int and 0<=act[k]<=1000 for k in ('x','y')),'ACTION')
 x=round((previous.width-1)*act['x']/1000);y=round((previous.height-1)*act['y']/1000)
 fresh=capture(scope,fixture).crop(box)
 need(not changed(previous,fresh,x,y),'STALE')
 h,p,screen=target_at(scope,x+box[0],y+box[1])
 name=text(klass,h).lower()
 need(info(scope[0],fixture)==scope and anc(h,2)==scope[0] and pid(h)==scope[1])
 pt=(p.x&65535)|((p.y&65535)<<16)
 edit=name=='edit' or name.startswith(('richedit','windowsforms10.edit.','tedit','tmemo'))
 if edit:need(not styles(h,-16)&0x20 and not send_to(h,0xd2),'PROTECTED')
 if op=='click':
  send_to(h,0x201,1,pt)
  # Only send the release to the same still-existing child.
  need(valid(h) and anc(h,2)==scope[0] and pid(h)==scope[1],'NO_ACK')
  send_to(h,0x202,0,pt)
  return {'effect':'sent','confirmedText':False}
 if op=='scroll':
  need(act.get('direction') in ['up','down'],'ACTION')
  step=120 if act['direction']=='up' else -120
  send_to(h,0x20a,(step&65535)<<16,(screen.x&65535)|((screen.y&65535)<<16))
  return {'effect':'sent','confirmedText':False}
 # Refuse unknown controls. Never fall back to the foreground window or the clipboard.
 need(edit and not styles(h,-16)&0x800,'INPUT_UNSUPPORTED')
 s=act.get('text')
 need(isinstance(s,str) and 0<len(s)<=400 and not re.search(r'[\x00-\x1f\x7f]',s),'ACTION')
 need(send_to(h,0x0e)==0,'NONEMPTY')
 need(info(scope[0],fixture)==scope and pid(h)==scope[1] and anc(h,2)==scope[0])
 data=c.create_unicode_buffer(s)
 send_to(h,0xc2,1,c.addressof(data)) # EM_REPLACESEL with undo enabled
 buf=c.create_unicode_buffer(1024)
 send_to(h,0xd,1024,c.addressof(buf))
 need(buf.value==s,'UNCERTAIN')
 return {'effect':'readBack','confirmedText':True}

def locate(scope,box,row,fixture=0):
 # Read control geometry only when the user requests a local suggestion.
 # Multiple fields in a single row, nested special controls and uncertain matches require manual selection.
 if type(row) is not int or not 1<=row<=99:return None
 need(info(scope[0],fixture)==scope)
 area=box
 fields=[]
 rect=sig(U,'GetWindowRect',w.BOOL,w.HWND,c.POINTER(w.RECT))
 each=sig(U,'EnumChildWindows',w.BOOL,w.HWND,CALL,L)
 def visit(h,_):
  try:
   if not visible(h) or pid(h)!=scope[1] or anc(h,2)!=scope[0]:return True
   name=text(klass,h).lower()
   if not (name=='edit' or name.startswith(('richedit','windowsforms10.edit.','tedit','tmemo'))):return True
   r=w.RECT()
   if not rect(h,c.byref(r)):return True
   p=w.POINT(r.left,r.top);q=w.POINT(r.right,r.bottom)
   if not towin(scope[0],c.byref(p)) or not towin(scope[0],c.byref(q)):return True
   if p.x>=area[0] and p.y>=area[1] and q.x<=area[2] and q.y<=area[3] and q.x-p.x>18 and q.y-p.y>10:
    fields.append((p.y,q.y,p.x,q.x,h))
  except Exception:pass
  return len(fields)<=100
 each(scope[0],CALL(visit),0)
 if len(fields)>100:return None
 lines=[]
 for a,b,l,r,h in sorted(fields):
  if lines and a<lines[-1][0][1]:lines[-1].append((a,b,l,r,h))
  else:lines.append([(a,b,l,r,h)])
 if row>len(lines) or len(lines[row-1])!=1:return None
 a,b,l,r,h=lines[row-1][0]
 if not enabled(h) or styles(h,-16)&(0x800|0x20) or send_to(h,0xd2) or send_to(h,0xe):return None
 x=(l+r)//2;y=(a+b)//2
 if target_at(scope,x,y)[0]!=h:return None
 need(info(scope[0],fixture)==scope)
 return {'x':round(1000*(x-area[0])/(area[2]-area[0]-1)),'y':round(1000*(y-area[1])/(area[3]-area[1]-1))}
