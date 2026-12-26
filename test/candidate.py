"""Prepare a separate pnpm input for a new DSH version. No install or code execution."""
import argparse, json, os, re, shutil
from pathlib import Path

src=Path(__file__).resolve().parents[1]
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('version',help='An exact upstream release, e.g. 0.3.0-rc.5')
parser.add_argument('directory',type=Path,help='A NEW directory outside the source and user data folders')
args=parser.parse_args()
if not re.fullmatch(r'\d{1,6}\.\d{1,6}\.\d{1,6}(?:-[0-9A-Za-z.-]{1,60})?',args.version):
    parser.error('Specify an exact version, without ranges, tags or URLs.')
dest=args.directory.resolve()
roots=[src]
if os.environ.get('LOCALAPPDATA'):
    roots.extend(Path(os.environ['LOCALAPPDATA']).resolve()/x for x in ('PersonalHarness','SuperAgentRuntime'))
if any(dest.is_relative_to(path) for path in roots) or dest.exists():
    parser.error('Use a NEW folder outside the sources, runtime cache and personal profile.')
cfg=json.loads((src/'package.json').read_bytes())
keys=['@deepseek-ai/'+name for name in ('dsh','dsh-tools','dsh-llm-pi-ai')]
if set(keys)!={k for k in cfg['dependencies'] if k.startswith('@deepseek-ai/')}:
    parser.error('Review the changed set of direct engine dependencies.')
for key in keys:
    print(key,cfg['dependencies'][key],'->',args.version)
    cfg['dependencies'][key]=args.version
dest.mkdir(parents=True,exist_ok=False)
with (dest/'package.json').open('x',encoding='utf8') as f:
    json.dump(cfg,f,ensure_ascii=False,indent=2)
    f.write('\n')
shutil.copyfile(src/'pnpm-lock.yaml',dest/'pnpm-lock.yaml')
print('Prepared',dest)
print('The copied lock is a starting point. Refresh it in this candidate directory with pnpm before running test/upgrade.py.')
