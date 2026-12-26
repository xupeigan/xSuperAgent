"""Compare an already-prepared local DeepSeek dependency tree with the private adapter.
Default mode reads only. --exercise runs real candidate code in a separate test profile.
"""
import argparse,datetime,json,os,shutil,subprocess,sys,tempfile
from pathlib import Path

source=Path(__file__).resolve().parents[1]
ap=argparse.ArgumentParser(description=__doc__)
ap.add_argument('deps',type=Path,help='Folder containing node_modules (sibling to a test package.json)')
ap.add_argument('--exercise',action='store_true',help='Explicitly run trusted candidate code and local simulations')
ap.add_argument('--package',action='store_true',help='After --exercise, also build and run a throwaway portable with the candidate lockfile')
ap.add_argument('--history',type=int,default=80,help='70 to 300 synthetic turns including a restart')
args=ap.parse_args()
target=args.deps.resolve()
if args.package and not args.exercise:ap.error('Use --exercise together with --package.')
if args.package and not (target/'pnpm-lock.yaml').is_file():ap.error('The trial build needs a matching pnpm-lock.yaml.')
if not (target/'node_modules').is_dir():ap.error('Missing node_modules under the candidate folder.')
if not 70<=args.history<=300:ap.error('Use 70-300 synthetic turns to cover the idle trim path.')
node=Path(os.environ['WB_NODE']).resolve()
lab=Path(os.environ['WB_DEV_HOME']).resolve()
if not node.is_file() or not lab.is_dir():ap.error('See BUILD.md for WB_NODE and WB_DEV_HOME.')
if args.exercise and not Path(os.environ.get('PLAYWRIGHT_MJS','')).is_file():ap.error('Specify PLAYWRIGHT_MJS as documented in BUILD.md.')
out=Path(tempfile.mkdtemp(prefix='upgrade-'+datetime.datetime.now().strftime('%Y%m%d-'),dir=lab))
print('Report',out,flush=True)
env=dict(os.environ,WB_DEPS=str(target),WB_DEV_HOME=str(out),WB_NODE=str(node),PYTHONUTF8='1')
for key in ['PH_VERIFY_ROOT','PH_BOOT_KIND','PH_BOOT_MS','DSH_PATH','DSH_HOME','PLAYWRIGHT_BROWSERS_PATH']:
    env.pop(key,None)
env['PATH']=str(node.parent)+os.pathsep+env['PATH']
flags=getattr(subprocess,'CREATE_NO_WINDOW',0)
step=0
def run(argv,folder=source):
    global step
    step+=1
    log=out/f'step-{step:02}.log'
    print('Check',step,Path(argv[2] if argv[1].startswith('-') else argv[1]).name,flush=True)
    with log.open('xb') as stream:
        status=subprocess.call(argv,cwd=folder,env=env,creationflags=flags,stdout=stream,stderr=subprocess.STDOUT)
    if status:
        print(log.read_text('utf8',errors='replace')[-1800:],flush=True)
        print('Failure details',log,flush=True)
    return status
report=out/'适配检查.md'
status=run([str(node),'test/upstream.mjs',str(target),'--compare','--report',str(report)])
if status or not args.exercise:sys.exit(status)
# A source-only snapshot ensures a root-level node_modules cannot mask the requested candidate.
copy=out/'workbench'
for folder in ['core','web','native','test','adapters','tools']:
    shutil.copytree(source/folder,copy/folder,ignore=shutil.ignore_patterns('__pycache__','node_modules'))
for file in ['package.json','pnpm-lock.yaml','build.py','LICENSE','NOTICE']:
    shutil.copy2(source/file,copy/file)
if args.package:
    # Only the dependency versions and lock file may differ in this source copy.
    config=json.loads((source/'package.json').read_bytes())
    candidate=json.loads((target/'package.json').read_bytes())
    for name in config['dependencies']:
        if name.startswith('@deepseek-ai/'):
            config['dependencies'][name]=candidate['dependencies'][name]
    if config['dependencies']!=candidate['dependencies']:ap.error('Compare other dependency changes separately.')
    (copy/'package.json').write_text(json.dumps(config,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
    shutil.copy2(target/'pnpm-lock.yaml',copy/'pnpm-lock.yaml')
env['WB_SOURCE']=str(copy)
env.setdefault('WB_MINI_HOME',str(lab/'mini'))
env.setdefault('WB_MINI_CACHE',str(lab/'mini-cache'))
tests=['ports','adapter','health','quota','dsh-ui','protocol-ui','room-ui','pipeline','native-web','mini-ui']
status=run([sys.executable,'-B','test/suite.py','--only',*tests,'--history',str(args.history)],copy)
result=next((out/'regression').glob('*/result.json'),None)
checks=json.loads(result.read_bytes())['results'] if result else []
ok=len(checks)==len(tests)+3 and all(r['exit']==0 for r in checks) and status==0
packed=[]
if args.package and ok:
    shutil.copytree(lab/'sdk',out/'sdk')
    def attempt(label,cmd):
        code=run(cmd,copy)
        packed.append((label,code))
        return code==0
    if attempt('核对正式锁定版本',[str(node),'test/upstream.mjs',str(target)]) and attempt('Windows x64 构建',[sys.executable,'-B','build.py']):
        stage=Path((out/('stage-'+config['version']+'.txt')).read_text('utf8').strip())
        if not stage.is_relative_to(out/'builds'):raise RuntimeError('Unexpected build path')
        if attempt('程序资源与源码核对',[sys.executable,'-B','test/release.py',str(stage)]):
            attempt('独立 EXE 与原版窗口',[str(node),'--no-warnings=ExperimentalWarning','test/portable.mjs',str(stage/'SuperAgent.exe')])
    ok=ok and len(packed)==4 and all(code==0 for _,code in packed)
with report.open('a',encoding='utf8') as file:
    file.write('\n## 独立样本运行\n\n')
    file.write('本节在静态检查完成后执行候选代码。'+str(args.history)+' 轮模拟对话，独立的临时用户目录和本地接口。\n\n')
    for r in checks:
        file.write('- '+r['name']+'　'+('通过' if r['exit']==0 else '需复核')+'　'+str(r.get('seconds','—'))+' 秒\n')
    if packed:
        file.write('\n## 候选包实测\n\n')
        for label,code in packed:
            file.write('- '+label+'　'+('通过' if code==0 else '需复核')+'\n')
    file.write('\n'+('已通过这组运行检查。' if ok else '有检查未通过或缺少结果，请核查对应日志。')+'本次演练没有变更已发布程序。正式发布还应进行完整回归及升级验证，并核实本次未覆盖的公司网关和权限。\n')
print('Report',report)
sys.exit(0 if ok else 1)
