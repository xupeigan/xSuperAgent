"""Repeatable regression tests for a new Windows build using local synthetic data."""
import argparse, json, os, sys, time, hashlib, datetime, re, subprocess
from pathlib import Path

root=Path(__file__).resolve().parents[1]
lab=Path(os.environ['WB_DEV_HOME']).resolve()
node=Path(os.environ['WB_NODE']).resolve()
version=json.loads((root/'package.json').read_bytes())['version']
p=argparse.ArgumentParser()
p.add_argument('--web',action='store_true',help='Run UI tests with Chrome and PLAYWRIGHT_MJS')
p.add_argument('--history',type=int,metavar='TURNS',help='Add a long original-session test and reopen it after a restart')
p.add_argument('--project',action='store_true',help='Include a disposable, new Git project using git.exe in PATH')
p.add_argument('--sample',type=Path,metavar='XLSX',help='Exercise the matching synthetic two-sheet example using Chrome')
p.add_argument('--portable',type=Path,metavar='EXE',help='Run end-to-end checks using the supplied verified portable EXE')
p.add_argument('--only',nargs='+',help='Run a subset of the known cases')
args=p.parse_args()
stamp=datetime.datetime.now().strftime('%Y%m%d-%H%M%S-%f')
out=lab/'regression'/(version+'-'+stamp)
out.mkdir(parents=True,exist_ok=False)
print('Results',out,flush=True)
os.environ.setdefault('WB_MINI_HOME',str(lab/'mini'))
os.environ.setdefault('WB_MINI_CACHE',str(lab/'mini-cache'))
if 'WB_PRACTICE' not in os.environ and (lab/('stage-'+version+'.txt')).is_file():
    stage=Path((lab/('stage-'+version+'.txt')).read_text('utf8').strip()).resolve()
    if stage.is_relative_to(lab/'builds'):
        os.environ['WB_PRACTICE']=str(stage/'Practice.exe')
        os.environ['WB_VOICE_INPUT']=str(stage/'VoiceInput.exe')
base=['upstream','interfaces','ports','session-tree','documents','adapter','health','quota','guardrails','acceptance','crash','checkpoints','rollup','fair','large','pipeline','reconnect','mini-worker','mini-hub','mini-practice']
ui=['sky-ui','unified-ui','dsh-ui','protocol-ui','room-ui','browser','native-web','desk','brief-ui','plan-ui','triage-ui','followups-ui','offline-ui','mini-ui']
names=base+(ui if args.web else [])
if args.only:
    if not set(args.only)<=set(ui+base+['startup']):
        p.error('Unknown test case')
    names=args.only
if args.project:names.append('project-ui')
if args.sample:
    if not args.sample.is_file():p.error('Select the supplied two-sheet examples/sample.xlsx example')
    os.environ['WB_SAMPLE_XLSX']=str(args.sample.resolve())
    names.append('sample-ui')
if args.history:
    if not 1<=args.history<=300:p.error('Specify 1-300 turns')
    names=names+['timing','perf','reopen']
if args.portable:names=names+['portable']
if any(n in names for n in ui+['timing','perf','sample-ui','project-ui']) and not Path(os.environ.get('PLAYWRIGHT_MJS','')).is_file():
    p.error('Set PLAYWRIGHT_MJS to the Playwright Core entry point on the test machine.')
sha=lambda path:hashlib.sha256(path.read_bytes()).hexdigest()
cases=[]
tested={f.relative_to(root).as_posix():sha(f) for sub in ('core','web','native','test','adapters/deepseek','adapters/miniskydive') for f in sorted((root/sub).glob('*')) if f.is_file()}
meta={'version':version,'started':stamp,'node':sha(node),'files':tested,'results':cases}
if args.portable:meta['exe']=sha(args.portable)
for name in names:
    argv=[str(node),'--no-warnings=ExperimentalWarning',str(root/'test'/(name+'.mjs'))]
    if name=='perf':argv.append(str(args.history))
    if name=='reopen':
        found=re.search(r'"case":"(大历史 [a-zA-Z0-9_-]{6})"',(out/'perf.log').read_text('utf8'))
        if not found or cases[-1]['exit']!=0:
            cases.append({'name':name,'exit':-1,'skipped':'no history'});continue
        argv.append(found.group(1))
    if name=='portable':argv.append(str(args.portable.resolve()))
    start=time.monotonic()
    with (out/(name+'.log')).open('xb') as log:
        code=subprocess.call(argv,cwd=root,stdout=log,stderr=subprocess.STDOUT,creationflags=subprocess.CREATE_NO_WINDOW)
    elapsed=round(time.monotonic()-start,2)
    cases.append({'name':name,'exit':code,'seconds':elapsed})
    print(name,'PASS' if code==0 else 'FAIL',elapsed,flush=True)
    (out/'result.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2),'utf8')
if any(c['exit'] for c in cases):sys.exit(1)
print('ALL PASS',len(cases),flush=True)
