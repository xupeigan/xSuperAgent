"""Process-private MiniSkydive adapter. Images live in RAM, are scoped to one client and never logged."""
from __future__ import annotations
import sys, os, json, re, io, secrets, time, base64, asyncio, threading, ctypes
from pathlib import Path
sys.stdin.reconfigure(encoding='utf-8')
sys.stdout.reconfigure(encoding='utf-8')
# Node owns the protocol pipe. Suppress non-protocol prints, including the ASR cache path.
output=sys.stdout
sys.stdout=io.StringIO()
base=Path(sys.executable).resolve().parent
sys.path[:0]=[str(Path(__file__).resolve().parent),str(base/'src'),str(base/'packages')]
role=sys.argv[1]
if role=='voice':
 voice=Path(sys.argv[2]).resolve()
 sys.path.insert(0,str(voice/'packages'))
from skydive_agent import __version__
from skydive_agent.config import ContextConfig
from skydive_agent.types import ScreenFrame, ReflectionDecision
from skydive_agent.context.memory import SharedKVCacheMemory32K
from skydive_agent.actions.parser import LineActionParser
import target
from target import need, Denied
from PIL import Image, ImageDraw,ImageFont

def emit(obj):
 output.write(json.dumps(obj,separators=(',',':'),ensure_ascii=True)+'\n')
 output.flush()

def parse(raw,mode):
 text=raw.strip()
 need(0<len(text)<=12000,'ACTION')
 if mode=='read':return {'kind':'answer','text':text}
 if mode=='guide':
  # Only a read-only pointer can be returned here, even if a model proposes an action.
  raw_text=text.removeprefix(chr(96)*3+'json').removesuffix(chr(96)*3).strip()
  try:obj=json.loads(raw_text)
  except ValueError:return {'kind':'answer','text':text}
  need(isinstance(obj,dict) and set(obj) in ({'text'},{'x','y','text'}) and isinstance(obj['text'],str) and obj['text'].strip(),'ACTION')
  result={'kind':'answer','text':obj['text'][:4000]}
  if 'x' in obj:
   need(all(type(obj[k]) is int and 0<=obj[k]<=1000 for k in ('x','y')),'ACTION')
   result['point']={'x':obj['x'],'y':obj['y']}
  return result
 text=re.sub(r'^```(?:text|json)?\s*\n','',text,flags=re.I).removesuffix('```').strip()
 # Keep the original MiniSkydive parser, but apply a narrower single-turn grammar at both ends.
 if text.startswith('{') and text.endswith('}'):
  try:
   obj=json.loads(text)
   if 'task_completed' in obj:
    dec=ReflectionDecision.model_validate(obj)
    if dec.task_completed and not dec.should_continue:return {'kind':'answer','text':str(obj.get('result') or '模型判断任务已经完成，请核对窗口。')[:1200]}
    raise Denied('ACTION')
   need(isinstance(obj,dict) and set(obj)<=set(('verb','x','y','text','direction')),'ACTION')
   verb=obj.get('verb')
   if verb=='scroll':
    need(obj.get('direction') in ('up','down'),'ACTION')
    text='scroll {} {} 0 {}'.format(obj.get('x'),obj.get('y'),120 if obj.get('direction')=='up' else -120)
   elif verb=='fill':
    need(isinstance(obj.get('text'),str),'ACTION')
    text='click {} {}\ntype {}'.format(obj.get('x'),obj.get('y'),obj['text'])
   elif verb in ('done','say'):
    need(isinstance(obj.get('text'),str) and obj['text'].strip(),'ACTION')
    return {'kind':'answer','text':obj['text'][:4000]}
   else:need(verb=='click','ACTION')
  except Denied:raise
  except Exception:raise Denied('ACTION')
 if text.startswith(('say ','done ')):
  need(len(text.split(' ',1)[1].strip())>0,'ACTION')
  if '\n' in text:return {'kind':'answer','text':text.split(' ',1)[1][:4000]}
 lines=[s.strip() for s in text.splitlines() if s.strip()]
 need(1<=len(lines)<=2,'ACTION')
 for i,line in enumerate(lines):
  if line.startswith('{'):
   need(len(lines)==1,'ACTION')
  elif i==1:need(re.fullmatch(r'type [^\r\n]+',line),'ACTION')
  else:need(re.fullmatch(r'(click \d{1,4} \d{1,4}|scroll \d{1,4} \d{1,4} 0 -?120|(?:say|done) .+)',line),'ACTION')
 parser=LineActionParser()
 try:commands=parser.feed(text+'\n')+parser.flush()
 except Exception:raise Denied('ACTION')
 need(len(commands)==len(lines),'ACTION')
 first=commands[0];a=first.args
 if first.verb in ('say','done') and len(commands)==1 and a.get('text'):
  return {'kind':'answer','text':a['text'][:4000]}
 need(first.verb in ('click','scroll') and all(type(a.get(k)) is int and 0<=a[k]<=1000 for k in ('x','y')),'ACTION')
 result={'kind':first.verb,'x':a['x'],'y':a['y']}
 if first.verb=='scroll':
  need(len(commands)==1 and a.get('dx')==0 and abs(a.get('dy',0))==120,'ACTION')
  result['direction']='up' if a['dy']>0 else 'down'
 elif len(commands)==2:
  phrase=commands[1].args.get('text')
  need(commands[1].verb=='type' and isinstance(phrase,str) and phrase.strip() and len(phrase)<=400 and not re.search(r'[\x00-\x1f\x7f]',phrase),'ACTION')
  result.update(kind='fill',text=phrase)
 return result

def encode(image):
 m=image.copy()
 m.thumbnail((1440,1100),Image.Resampling.LANCZOS)
 for quality in (88,76,60):
  buf=io.BytesIO();m.save(buf,'JPEG',quality=quality,subsampling=0)
  if buf.tell()<1_300_000:return ScreenFrame(buf.getvalue(),*m.size)
 raise Denied('LARGE')

def challenge():
 code=''.join(str(secrets.randbelow(10)) for _ in range(5))
 img=Image.new('RGB',(385,164),'#f5f9ff')
 draw=ImageDraw.Draw(img)
 font=ImageFont.load_default(size=65)
 draw.rectangle((12,12,372,151),outline='#2166c8',width=3)
 draw.text((190,75),' '.join(code),anchor='mm',font=font,fill='#10214a')
 return {'digits':code,'picture':encode(img).data_url()}

class Engine:
 def __init__(self):
  self.fixt=int(sys.argv[2]) if len(sys.argv)==3 else 0
  self.items={}
  self.clear()
 def clear(self):
  self.scope=None;self.image=None;self.frame=None;self.pending=None
  self.token=None;self.memory=None;self.awaiting=False;self.mode=''
 def photo(self,capture=True):
  if capture:
   full=target.capture(self.scope,self.fixt)
   self.box=target.box_pixels(full.size,self.region)
   self.image=full.crop(self.box)
  self.pending=None;self.awaiting=False
  self.token=secrets.token_hex(16)
  self.frame=encode(self.image)
  return dict(token=self.token,picture=self.frame.data_url(),width=self.frame.width,height=self.frame.height)
 def handle(self,p):
  op=p['op']
  if op=='hello':return {'version':__version__,'role':role}
  if op=='challenge':return challenge()
  if op=='reset':
   self.clear();self.items={};return True
  if op=='windows':
   self.clear()
   self.items=target.windows(self.fixt)
   return [{'id':k,'title':row[4][:118],'app':row[5][:80],'width':row[6],'height':row[7]} for k,row in self.items.items()]
  if op=='capture':
   self.clear()
   self.scope=self.items.get(p.get('id'))
   need(self.scope,'SELECT')
   self.region=p.get('region',[0,0,1000,1000])
   return self.photo()
  need(self.token and self.token==p.get('token') and self.image is not None,'STALE')
  if op=='spot':return target.spot(self.scope,self.box,self.image,p.get('point'),self.fixt)
  if op=='context':
   need(not self.pending and not self.awaiting,'STALE')
   if self.memory is None:
    self.mode=p['mode']
    need(self.mode in ['read','guide','assist'],'ACTION')
    self.memory=SharedKVCacheMemory32K(p['system'],ContextConfig(max_tokens=16384,reserve_output_tokens=1024,persistent_desktop_memory=False,restore_recent_memory=False,prefill_on_rollover=False))
   else:need(self.mode==p['mode'],'STALE')
   # Keep only textual receipts. The last image is an ephemeral user attachment.
   self.question=p['question']
   self.awaiting=True
   return self.memory.messages_with_ephemeral_user(self.question,frame=self.frame)
  if op=='plan':
   need(self.awaiting and not self.pending,'STALE')
   self.awaiting=False
   action=parse(p['raw'],self.mode)
   if action['kind']!='answer':
    self.pending=(secrets.token_hex(16),action,p['raw'][:1024],time.monotonic())
    return dict(action=action,approval=self.pending[0])
   return dict(action=action)
  if op=='locate':
   need(self.mode in ('','manual') and not self.pending and not self.awaiting,'STALE')
   return target.locate(self.scope,self.box,p.get('row'),self.fixt)
  if op=='point':
   need(self.mode in ('','manual') and not self.pending and not self.awaiting,'STALE')
   x,y,s=p.get('x'),p.get('y'),p.get('text')
   need(all(type(v) is int and 0<=v<=1000 for v in (x,y)),'ACTION')
   need(isinstance(s,str) and s.strip() and len(s)<=400 and not re.search(r'[\x00-\x1f\x7f]',s),'ACTION')
   self.mode='manual'
   action=dict(kind='fill',x=x,y=y,text=s)
   self.pending=(secrets.token_hex(16),action,'',time.monotonic())
   return dict(action=action,approval=self.pending[0])
  if op=='run':
   need(self.mode in ('assist','manual') and self.pending and self.pending[0]==p.get('approval'),'STALE')
   _,act,raw,stamp=self.pending
   self.pending=None
   need(time.monotonic()-stamp<90,'EXPIRED')
   receipt=target.apply(self.scope,self.box,self.image,act,self.fixt)
   if self.memory:
    self.memory.append_user(self.question,tag='approved')
    self.memory.append_assistant(raw,tag='approved')
   self.image=None;self.frame=None
   return receipt
  raise Denied('ACTION')

# The post-action snapshot is a separate request, so Stop cancels any future capture.
def dispatch_after(e,p):
 need(e.mode in ('assist','manual') and e.token and p.get('token')==e.token and e.image is None and not e.pending,'STALE')
 return e.photo()

class Voice:
 def __init__(self):
  self.decoder=None
 def open(self):
  if self.decoder:return
  from skydive_agent.audio.asr import LocalSenseVoiceASR
  from skydive_agent.config import ASRConfig
  model=voice/'models/sensevoice'
  need((model/'model.int8.onnx').is_file() and (model/'tokens.txt').is_file(),'ASR')
  self.decoder=LocalSenseVoiceASR(ASRConfig(local_model_dir=str(model),api_key_cleared=True),auto_download=False)
  asyncio.run(self.decoder.prewarm())
 def decode(self,pcm):
  need(320<=len(pcm)<=32000*31,'NO_SPEECH')
  event=asyncio.run(self.decoder.transcribe(pcm,16000))
  text=event.text.strip()
  need(text,'NO_SPEECH')
  return {'text':text[:2000],'ms':int(event.elapsed_ms)}
 def handle(self,p):
  op=p['op']
  if op=='hello':return {'version':__version__,'role':role}
  self.open()
  if op=='warm':return True
  if op=='pcm':return self.decode(base64.b64decode(p['data'],validate=True))
  need(op=='sample','ACTION')
  from skydive_agent.audio.vad import EnergyVAD
  from skydive_agent.config import VADConfig
  vad=EnergyVAD(VADConfig(backend='energy',start_ms=60,hangover_ms=520,streaming_partial=False))
  pcm=base64.b64decode(p['data'],validate=True)+bytes(19200)
  for i in range(0,len(pcm),960):
   for e in vad.feed(pcm[i:i+960]):
    if e.kind=='speech_end':return self.decode(e.pcm)
  raise Denied('NO_SPEECH')

def watch_parent():
 # The worker must exit if the service disappears mid-utterance.
 k=ctypes.WinDLL('kernel32')
 k.OpenProcess.restype=ctypes.c_void_p
 proc=k.OpenProcess(0x00100000,0,os.getppid())
 if not proc:os._exit(2)
 if k.WaitForSingleObject(ctypes.c_void_p(proc),0xffffffff)==0:os._exit(3)

def main():
 threading.Thread(target=watch_parent,daemon=True).start()
 engine=Voice() if role=='voice' else Engine()
 for line in sys.stdin:
  seq=0
  try:
   need(len(line)<2_500_000,'LARGE')
   p=json.loads(line);seq=p['seq']
   result=dispatch_after(engine,p) if role=='desktop' and p.get('op')=='after' else engine.handle(p)
   emit({'seq':seq,'result':result})
  except Denied as e:emit({'seq':seq,'error':str(e)})
  except Exception:emit({'seq':seq,'error':'ASR' if role=='voice' else 'WORKER'})
  finally:
   sys.stdout.seek(0);sys.stdout.truncate(0)
   line=p=result=None
if __name__=='__main__':main()
