"""Reproducible-input Windows x64 portable build. All outputs go to a fresh build folder."""
from pathlib import Path
import os,sys,datetime,zlib,subprocess,hashlib,json,zipfile,shutil,re,collections,io
if not __debug__:raise SystemExit('Do not disable integrity assertions with -O.')
ROOT=Path(__file__).parent.resolve()
VERSION=json.loads((ROOT/'package.json').read_bytes())['version']
assert re.fullmatch(r'\d+\.\d+\.\d+',VERSION)
LAB=Path(os.environ['WB_DEV_HOME']).resolve()
DEPS=Path(os.environ['WB_DEPS']).resolve()
NODE=Path(os.environ['WB_NODE']).resolve()
SDK=LAB/'sdk'
CSC=Path(os.environ['WINDIR'])/'Microsoft.NET/Framework64/v4.0.30319/csc.exe'
def sha(path):
 h=hashlib.sha256()
 with path.open('rb')as f:
  for buf in iter(lambda:f.read(2**20),b''):h.update(buf)
 return h.hexdigest()
assert sha(NODE)=='86fc4785327db5f5c7558dc6156c543b433c313e813a222e088086222ab4afa6'
webview=SDK/'microsoft.web.webview2.1.0.4443.33.nupkg'
assert sha(webview)=='a570cb0767db31c525040c4f889aa32cedbd71ff92d5fc2e0e98b85f9530d44b'
assert (DEPS/'node_modules/@deepseek-ai/dsh/lib/bin.js').is_file()
versions=json.loads((ROOT/'package.json').read_bytes())['dependencies']
for name,pin in versions.items():
 if name.startswith('@deepseek-ai/'):
  assert pin==versions['@deepseek-ai/dsh'] and json.loads((DEPS/'node_modules'/name/'package.json').read_bytes())['version']==pin, 'DSH version mismatch: '+name
assert sha(ROOT/'pnpm-lock.yaml')==sha(DEPS/'pnpm-lock.yaml')
assert json.loads((ROOT/'package.json').read_bytes())['dependencies']==json.loads((DEPS/'package.json').read_bytes())['dependencies'],'Reinstall changed dependencies'
assert ("version='"+VERSION+"'") in (ROOT/'core/lib.mjs').read_text('utf8')
assert ('version="'+VERSION+'.0"') in (ROOT/'native/desktop.manifest').read_text('utf8')
stamp=datetime.datetime.now().strftime('%m%d-%H%M%S-%f')
dest=LAB/'builds'/(VERSION+'_'+stamp)
dest.mkdir(parents=True,exist_ok=False)
print('Stage',dest,flush=True)
def run(*cmd):
 p=subprocess.run(list(map(str,cmd)),cwd=dest,stdout=subprocess.PIPE,stderr=subprocess.STDOUT)
 if p.stdout: print(p.stdout.decode('utf8','replace')[:3000],flush=True)
 if p.returncode: raise SystemExit(p.returncode)
def compile(target,files,extras=(),window=True):
 flags=['/nologo','/optimize+','/platform:x64','/debug-','/codepage:65001','/utf8output','/target:'+('winexe' if window else 'exe'),'/out:'+str(dest/target),'/r:System.dll','/r:System.Core.dll','/r:System.Drawing.dll']
 if window:flags.extend(['/r:System.Windows.Forms.dll','/win32manifest:'+str(ROOT/'native/desktop.manifest'),'/win32icon:'+str(dest/'app.ico')])
 run(CSC,*flags,*extras,*files)
compile('IconMaker.exe',[ROOT/'native/Icon.cs'],window=False)
run(dest/'IconMaker.exe',dest/'app.ico')
with zipfile.ZipFile(webview)as z:
 for n in ['lib/net462/Microsoft.Web.WebView2.Core.dll','lib/net462/Microsoft.Web.WebView2.WinForms.dll','runtimes/win-x64/native/WebView2Loader.dll','LICENSE.txt','NOTICE.txt']:
  (dest/Path(n).name).write_bytes(z.read(n))
def meta(file,extra=''):
 v='using System.Reflection;\n[assembly: AssemblyTitle("Super Agent")]\n[assembly: AssemblyProduct("Super Agent")]\n[assembly: AssemblyVersion("'+VERSION+'.0")]\n[assembly: AssemblyFileVersion("'+VERSION+'.0")]\nnamespace PersonalHarness{internal static class Release{public const string Version="'+VERSION+'";'+extra+'}}\n'
 (dest/file).write_text(v,'utf8')
 return dest/file
compile('Workspace.exe',[meta('WindowVersion.cs'),ROOT/'native/Window.cs',ROOT/'native/Checks.cs',ROOT/'native/Handoff.cs',ROOT/'native/Memory.cs',ROOT/'native/DesktopDock.cs',ROOT/'native/DesktopHost.cs',ROOT/'native/Integration.cs'],['/r:System.Web.Extensions.dll','/r:Microsoft.Web.WebView2.Core.dll','/r:Microsoft.Web.WebView2.WinForms.dll'])
compile('VoiceInput.exe',[meta('VoiceVersion.cs'),ROOT/'native/VoiceInput.cs'],window=False)
compile('Practice.exe',[ROOT/'native/Practice.cs'],['/r:System.Windows.Forms.dll','/win32manifest:'+str(ROOT/'native/desktop.manifest'),'/win32icon:'+str(dest/'app.ico')],window=False)
if '--compile-only' in sys.argv:
 print('native compile OK')
 raise SystemExit
# Python on some Windows build machines still uses MAX_PATH. Prefix the resolved
# input root only. Archive names always stay short relative POSIX paths.
def extended(path):
 if os.name!='nt' or str(path).startswith('\\\\?\\'):return path
 s=str(path)
 return Path('\\\\?\\UNC\\'+s[2:] if s.startswith('\\\\') else '\\\\?\\'+s)
nm=extended(DEPS/'node_modules')
entries={}
def include(rel,path):
 assert not (rel.startswith('/')or '..'in Path(rel).parts or ':'in rel or '\\'in rel)
 assert rel.lower() not in entries,rel
 assert not path.is_symlink()and path.is_file(),path
 entries[rel.lower()]=(rel,path)
for rel in ['Workspace.exe','Practice.exe','VoiceInput.exe','Microsoft.Web.WebView2.Core.dll','Microsoft.Web.WebView2.WinForms.dll','WebView2Loader.dll','app.ico']:
 include(rel,dest/rel)
include('node.exe',NODE)
include('package.json',ROOT/'package.json')
for license_file in ('LICENSE','NOTICE'):
 include('licenses/xSuperAgent-'+license_file+'.txt',ROOT/license_file)
MINI=Path(os.environ.get('WB_MINI_HOME',LAB/'mini')).resolve()
INDEX='mini-index.json'
assert sha(MINI/INDEX)=='42bbef643c9179255a9c6b3eec7fac97573ca1436da0bcce14b1e3380dfcccf5','Unexpected MiniSkydive dependency manifest'
index=json.loads((MINI/INDEX).read_bytes())
assert index['format']==1 and index['version']=='0.2.1'
for name in [INDEX,'MiniSkydive-components.txt','mini-base.pack','mini-voice.pack']:
 if name.endswith('.pack'):assert sha(MINI/name)==index['packs'][name[5:-5]]['hash']
 include('mini/'+name,MINI/name)
# Leave the top-level license notices accessible before the on-demand caches are opened.
for group,name,outfile in [('base','notices/MiniSkydive-LICENSE.txt','MiniSkydive-LICENSE.txt'),('base','LICENSE.txt','CPython-LICENSE.txt'),('voice','notices/SenseVoiceSmall-MODEL_LICENSE.md','SenseVoiceSmall-MODEL_LICENSE.md')]:
 with (MINI/('mini-'+group+'.pack')).open('rb') as src:
  for rel,n,size,digest in index['packs'][group]['entries']:
   if name!=rel:
    src.seek(n,1)
    continue
   raw=zlib.decompress(src.read(n),wbits=-15)
   assert len(raw)==size and hashlib.sha256(raw).hexdigest()==digest
   (dest/outfile).write_bytes(raw)
   include('desktop-licenses/'+outfile,dest/outfile)
   break
  else:raise RuntimeError(name)
include('desktop-licenses/MiniSkydive-components.txt',MINI/'MiniSkydive-components.txt')
for folder in ['core','web','adapters/deepseek','adapters/miniskydive']:
 for src in sorted((ROOT/folder).glob('*')):
  assert src.suffix in ['.js','.mjs','.html','.css','.svg','.json'] or (folder=='adapters/miniskydive' and src.suffix=='.py')
  include(src.relative_to(ROOT).as_posix(),src)
for short,src in [
 ('Node-LICENSE.txt',SDK/'Node-LICENSE.txt'),('DSH-LICENSE.txt',nm/'@deepseek-ai/dsh/LICENSE'),
 ('WebView2-LICENSE.txt',dest/'LICENSE.txt'),('WebView2-NOTICE.txt',dest/'NOTICE.txt')]:
 include('licenses/'+short,src)
notices=[]
# The optional office engine and upstream UI-CUA helper are disabled in this
# distribution. Desktop confirmation uses our MiniSkydive adapter and Windows host.
skip={'@deepseek-ai/libreoffice-kit-win32-x64', '@deepseek-ai/dsh-cua-windows/native'}
def transient(name):
 lower=name.lower()
 return lower.endswith(('.log','.log.1','.bak','.tmp','.db','.sqlite','.sqlite-shm','.sqlite-wal','.jsonl','.dmp','.heapsnapshot','.pyc','.key','.p12','.pfx','.pem')) or lower.startswith(('.env.', 'npm-debug.', 'yarn-debug.')) or lower in {'.env','.npmrc','.netrc'} or re.search(r'\.log\.\d+(?:\.gz)?$',lower)
def fail_walk(error):
 raise error
for cur,dnames,fnames in os.walk(nm,followlinks=False,onerror=fail_walk):
 d=Path(cur);prefix=d.relative_to(nm).as_posix()
 if prefix in skip or prefix in ['.pnpm','.bin','.cache','.pnpm-store']:
  dnames[:]=[];continue
 dnames[:]=sorted(x for x in dnames if x not in {'.git','.github','.husky','.vite','.vscode','.cache','.bin','__pycache__'} and not (d/x).is_symlink())
 if 'package.json' in fnames:
  try:
   pkg=json.loads((d/'package.json').read_bytes())
   if pkg.get('name')and pkg.get('version'):
    notices.append((str(pkg.get('name')),str(pkg['version']),str(pkg.get('license','See package files')),prefix))
  except Exception:pass
 for f in sorted(fnames):
  p=d/f
  if transient(f):continue
  if p.is_symlink()or p.suffix.lower() in {'.pdb','.map','.ts','.mts','.cts','.tsx','.obj','.vcxproj','.c','.cc','.cpp','.h','.hpp','.lib','.ilk','.exp'}:continue
  if f in ['.modules.yaml','.pnpm-workspace-state-v1.json','.DS_Store','.npmrc','.env','.env.local','.eslintignore','.prettierignore']:continue
  if f.lower().startswith(('readme','changelog','contributing','history.','read_me','code_of_conduct')) and p.suffix.lower()=='.md':continue
  if prefix.split('/')[0]=='node-pty'and ('win10-arm64' in prefix or 'win32-arm64' in prefix or 'win32-ia32' in prefix or 'darwin-' in prefix or 'linux-' in prefix):continue
  include('node_modules/'+p.relative_to(nm).as_posix(),p)
(dest/'components.txt').write_text('Embedded dependencies. Package-specific licenses and notices are retained within node_modules.\n\n'+'\n'.join('    '.join(r)for r in sorted(notices))+'\n','utf8')
include('licenses/components.txt',dest/'components.txt')
included=[k for k in entries]
assert not any('/test/probe.mjs'in k or transient(Path(k).name) for k in included)
print('Files',len(entries),'packages',len(notices),'max path',max(map(len,included)),flush=True)
archive=dest/'payload.zip'
manifest={}
# Optional developer acceleration. Reuse only a verified payload, only for dependency entries.
reuse=None
if '--reuse' in sys.argv:
 prior=Path(sys.argv[sys.argv.index('--reuse')+1]).resolve()
 assert prior.is_relative_to(LAB/'builds')
 old=json.loads((prior/'release.json').read_bytes())
 assert old['payload']==sha(prior/'payload.zip')
 oldhash=json.loads((prior/'bundle-files.json').read_bytes())
 reuse=zipfile.ZipFile(io.BytesIO((prior/'payload.zip').read_bytes()))
 assert set(n for n in reuse.namelist() if n.startswith('node_modules/') and not transient(Path(n).name))==set(n for n,_ in entries.values()if n.startswith('node_modules/'))
with zipfile.ZipFile(archive,'x',compression=zipfile.ZIP_DEFLATED,compresslevel=5)as z:
 for i,(rel,src)in enumerate(entries.values()):
  if reuse and rel.startswith('node_modules/'):
   data=reuse.read(rel)
   assert len(data)==src.stat().st_size and hashlib.sha256(data).hexdigest()==oldhash[rel]
  else:data=src.read_bytes()
  if src.is_relative_to(ROOT) and (re.search(rb'(?i)[a-z]:[\\/]+Users[\\/]+[^\\/\r\n]+[\\/]',data) or b'ghp_'in data):raise RuntimeError(rel)
  z.writestr(rel,data,compress_type=zipfile.ZIP_STORED if rel.endswith('.pack') else zipfile.ZIP_DEFLATED)
  manifest[rel]=hashlib.sha256(data).hexdigest()
with zipfile.ZipFile(archive)as z:
 assert z.testzip()is None and len(z.namelist())==len(entries)
 size=sum(x.file_size for x in z.infolist())
toc=sha(archive)
(dest/'bundle-files.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2),'utf8')
info='public const string Digest="'+toc+'";public const long Size='+str(size)+'L;public const int Count='+str(len(entries))+';'
def shared(path):return path=='node.exe'or path.startswith(('node_modules/','licenses/'))
layer={k:v for k,v in manifest.items() if shared(k)}
layer_hash=hashlib.sha256(json.dumps(layer,sort_keys=True).encode('utf8')).hexdigest()
with zipfile.ZipFile(archive)as z:layer_bytes=sum(x.file_size for x in z.infolist()if shared(x.filename))
important=['node.exe','node_modules/@deepseek-ai/dsh/lib/bin.js','node_modules/@deepseek-ai/dsh/package.json','node_modules/@vscode/ripgrep-win32-x64/bin/rg.exe','node_modules/marked/lib/marked.umd.js','node_modules/dompurify/dist/purify.min.js']
def array(key,files):
 return 'public static readonly string[] '+key+'=new string[]{'+','.join(json.dumps(v) for k in files for v in [k,manifest[k]])+'};'
info+='public const string Layer="'+layer_hash+'";public const long LayerBytes='+str(layer_bytes)+'L;'
mini_layer={k:v for k,v in manifest.items() if k.startswith('mini/')}
mini_hash=hashlib.sha256(json.dumps(mini_layer,sort_keys=True).encode('utf8')).hexdigest()
mini_bytes=sum((MINI/Path(k).name).stat().st_size for k in mini_layer)
info+='public const string Mini="'+mini_hash+'";public const long MiniBytes='+str(mini_bytes)+'L;'
info+='public const long BaseSize='+str(index['packs']['base']['bytes'])+'L;public const long VoiceSize='+str(index['packs']['voice']['bytes'])+'L;'
info+=array('MiniFiles',[k for k in mini_layer if not k.endswith('.pack')])
info+=array('WindowFiles',[k for k in manifest if not shared(k) and k not in mini_layer])+array('EngineFiles',important)
compile('SuperAgent.exe',[meta('Bundle.cs',info),ROOT/'native/Bootstrap.cs',ROOT/'native/RuntimeCache.cs'],['/r:System.IO.Compression.dll','/r:System.IO.Compression.FileSystem.dll','/resource:'+str(archive)+',payload.zip'])
exe=dest/'SuperAgent.exe'
with (dest/'release.json').open('x',encoding='utf8')as f:
 json.dump(dict(version=VERSION,bytes=exe.stat().st_size,expanded=size,sha256=sha(exe),payload=toc,count=len(entries),layer=layer_hash,layerBytes=layer_bytes,node=sha(NODE),webview2=sha(webview),miniLayer=mini_hash,miniBytes=mini_bytes,miniIndex=sha(MINI/INDEX),lock=sha(ROOT/'pnpm-lock.yaml')),f,indent=2)
print((dest/'release.json').read_text('utf8'),flush=True)
(LAB/('stage-'+VERSION+'.txt')).write_text(str(dest),'utf8')
