"""Create new synthetic history on the pinned engine. Reopen each fresh profile in place using a trusted local candidate."""
import argparse,json,os,shutil,subprocess,sys,tempfile
from pathlib import Path

src=Path(__file__).resolve().parents[1]
cli=argparse.ArgumentParser(description=__doc__)
cli.add_argument('deps',type=Path,nargs='+',help='One or more trusted, already installed candidate folders')
cli.add_argument('--history',type=int,default=80)
cli.add_argument('--exercise',action='store_true',required=True,help='Run the candidates with the current user permissions')
args=cli.parse_args()
if not 70<=args.history<=300:cli.error('70-300 turns required')
node=Path(os.environ['WB_NODE']).resolve()
pinned=Path(os.environ['WB_DEPS']).resolve()
out=Path(tempfile.mkdtemp(prefix='transfer-',dir=Path(os.environ['WB_DEV_HOME']).resolve()))
print('Report',out,flush=True)
if not node.is_file() or not Path(os.environ['PLAYWRIGHT_MJS']).is_file():cli.error('See BUILD.md')
work=out/'workbench'
for folder in ['core','web','adapters','test','native']:
    shutil.copytree(src/folder,work/folder,ignore=shutil.ignore_patterns('__pycache__','node_modules'))
shutil.copy2(src/'package.json',work/'package.json')
def version(deps):
    return json.loads((deps/'node_modules/@deepseek-ai/dsh/package.json').read_bytes())['version']
def run(where,deps,test,*params):
    env=dict(os.environ,WB_SOURCE=str(work),WB_DEPS=str(deps),WB_DEV_HOME=str(where),
             PATH=str(node.parent)+os.pathsep+os.environ['PATH'],NODE_OPTIONS='',NODE_PATH='')
    for key in ['PH_VERIFY_ROOT','PH_BOOT_KIND','PH_BOOT_MS','DSH_PATH','DSH_HOME','PLAYWRIGHT_BROWSERS_PATH']:
        env.pop(key,None)
    log=where/(test+'.log')
    print(version(deps),test,flush=True)
    with log.open('xb') as stream:
        code=subprocess.call([str(node),'--no-warnings=ExperimentalWarning',str(work/'test'/(test+'.mjs')),*map(str,params)],
            cwd=work,env=env,creationflags=subprocess.CREATE_NO_WINDOW,stdout=stream,stderr=subprocess.STDOUT)
    if code:raise SystemExit('Review '+str(log)+'\n'+log.read_text('utf8',errors='replace')[-1300:])

base=out/'old'
base.mkdir()
run(base,pinned,'upstream',pinned)
targets=[]
for i,p in enumerate(args.deps):
    deps=p.resolve()
    d=out/('new-'+str(i+1))
    d.mkdir()
    run(d,deps,'upstream',deps,'--compare')
    targets.append((d,deps))
report={'from':version(pinned),'turns':args.history,'tasks':24,'freshBrowserProfile':True,'candidates':[]}
for d,deps in targets:
    # Session indexes include the absolute workspace path. Simulate replacing the
    # program in place, once per candidate, with independent synthetic profiles.
    run(d,pinned,'perf',args.history)
    rows=list(d.glob('大历史 ??????/performance.json'))
    if len(rows)!=1:raise SystemExit('Expected one freshly generated history')
    nxt=rows[0].parent
    first=json.loads(rows[0].read_bytes())
    if first['background']['done']!=24 or first['turns']['n']!=args.history:raise SystemExit('Incomplete fixture')
    run(d,deps,'reopen',nxt.name,'--fresh-browser')
    result=json.loads(next(nxt.glob('reopen-*.json')).read_bytes())
    details=result['windowing']
    if not (result.get('followup') and details['reloaded']>=args.history and details['draftKept'] and details['olderKept']):
        raise SystemExit('Inspect the reopened session.')
    row=dict(to=version(deps),openMs=result['openMs'],followup=True,windowing=details)
    report['candidates'].append(row)
    print('PASS',json.dumps(row,ensure_ascii=False),flush=True)
(out/'transfer.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),'utf8')
