"""Rebuild only the native QA driver. Measure synthetic Windows sessions in a new isolated lab."""
from pathlib import Path
import os,sys,json,subprocess,tempfile,argparse,shutil,re
base=Path(__file__).resolve().parents[1]
pkg=base/'test'/'performance'
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('stage',type=Path,help='Trusted build.py output, with release.json and WindowVersion.cs')
parser.add_argument('--case',choices=['mixed','latest','compare','all'],default='mixed')
args=parser.parse_args()
stage=args.stage.resolve()
lab=Path(os.environ['WB_DEV_HOME']).resolve()
exe=stage/'SuperAgent.exe'
node=Path(os.environ['WB_NODE']).resolve()
if not __debug__ or os.name!='nt' or not node.is_file() or not (stage/'WindowVersion.cs').is_file():
    parser.error('Use a Windows dev build in the environment documented in BUILD.md.')
if not Path(os.environ.get('PLAYWRIGHT_MJS','')).is_file():parser.error('Set PLAYWRIGHT_MJS first')
home=Path(tempfile.mkdtemp(prefix='measure-',dir=lab))
print('Report',home,flush=True)
release=json.loads((stage/'release.json').read_bytes())
env=dict(os.environ,WB_SOURCE=str(base),WB_DEV_HOME=str(home),MEM_LAB=str(home),MEM_STAGE=str(stage),
         MEM_PY=sys.executable,MEASURE_VERSION=release['version'],MEM_HOLD_MS='55000',MEM_MODEL_TIMEOUT='290',
         PYTHONUTF8='1',PATH=str(node.parent)+os.pathsep+os.environ['PATH'],NODE_PATH='',NODE_OPTIONS='')
for key in ['PH_VERIFY_ROOT','PH_BOOT_KIND','PH_BOOT_MS','DSH_HOME','DSH_PATH','MEM_SEED','MEM_ORIGINAL']:
    env.pop(key,None)
def step(name,*argv):
    output=home/(name+'.log')
    print(name,flush=True)
    with output.open('xb') as log:
        status=subprocess.call([str(x) for x in argv],env=env,cwd=base,stdout=log,stderr=subprocess.STDOUT,creationflags=subprocess.CREATE_NO_WINDOW)
    if status:raise SystemExit('Review '+str(output)+'\n'+output.read_text('utf8',errors='replace')[-1700:])

py=[sys.executable,'-B']
js=[node,'--no-warnings=ExperimentalWarning']
step('verify',*py,base/'test/release.py',stage)
step('packaged',*js,base/'test/portable.mjs',exe)
profiles=list(home.glob('整体验收 ??????/portable.json'))
if len(profiles)!=1:raise SystemExit('Expected one new portable acceptance profile')
orig=profiles[0].parent/'SuperAgentRuntime'/('rt-'+release['layer'][:16])/(release['version']+'-'+release['payload'][:12])
assert (orig/'Workspace.exe').is_file() and (orig.parent/'node.exe').is_file()
env['MEM_ORIGINAL']=str(orig)
step('seed',*js,base/'test/perf.mjs',96)
history=list(home.glob('大历史 ??????/performance.json'))
if len(history)!=1 or json.loads(history[0].read_bytes())['turns']['n']!=96:raise SystemExit('No new history')
env['MEM_SEED']=str(history[0].parent)
for name in ['watch.py','seed.mjs','launch.mjs','History.cs']:
    shutil.copy2(pkg/name,home/name)
step('compile-qa',*py,pkg/'compile.py')
matrix={'mixed':['mixed-chinese'],'latest':['history-r25-track'],
        'compare':['history-r25-scroll-stay','history-r25-scroll-stay-stockview']}
runs=sum(matrix.values(),[]) if args.case=='all' else matrix[args.case]
for scenario in runs:step(scenario,*js,home/'launch.mjs',scenario)
step('statistics',*py,pkg/'describe.py','--publish','--short')
result=json.loads((home/'汇总.json').read_bytes())
assert len(result['runs'])==len(runs)
for name,row in result['runs'].items():
    assert row['complete'] and row['phases']['readyToClose']['samples']>5
    if 'scroll-stay' in name:
        assert row['idleEnd']==([900] if 'stockview' in name else [25])
        if 'stockview' not in name:
            assert len(row['windowActivity'])==6 and row['memoryTarget'][:2]==['True','False']
    print(name,'MiB',row['phases']['readyToClose']['privateWS'],flush=True)
print('PASS. Aggregate metrics',home/'汇总.json')
