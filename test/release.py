"""Offline checks for the matching EXE, metadata and UI/runtime source files."""
import argparse, io, hashlib, json, os, re, zipfile, zlib
from pathlib import Path, PurePosixPath

if not __debug__:raise SystemExit('Integrity checks require Python without -O')
root=Path(__file__).resolve().parents[1]
p=argparse.ArgumentParser()
p.add_argument('delivery',type=Path,help='Directory containing SuperAgent.exe and release.json')
args=p.parse_args()
d=args.delivery.resolve()
meta=json.loads((d/'release.json').read_bytes())
sha=lambda b:hashlib.sha256(b).hexdigest()
exe=(d/'SuperAgent.exe').read_bytes()
assert meta['version']==json.loads((root/'package.json').read_bytes())['version']
assert meta['lock']==sha((root/'pnpm-lock.yaml').read_bytes())
assert len(exe)==meta['bytes'] and sha(exe)==meta['sha256']
i=exe.index(b'Workspace.exe',exe.index(b'PK\x03\x04'))-30
j=exe.rfind(b'PK\x05\x06')+22
assert 0<i<j<=len(exe) and sha(exe[i:j])==meta['payload']
markers=[b'only-a-local-fixture-',b'WB-CARD-24',b'PACKED_CHAT_',b'PACKED_ASSIGN',b'LOCAL-ECHO-']
for token in [str(root),os.getenv('USERPROFILE',''),os.getenv('WB_DEV_HOME','')]:
    if len(token)<6:continue
    for spelling in (token,token.replace('\\','\\\\'),token.replace('\\','/')):
        markers.extend([spelling.encode('utf8'),spelling.encode('utf-16-le')])
probe=re.compile(b'|'.join(re.escape(x) for x in set(markers)))
bad=re.compile(r'(?i)(?:\.(?:dmp|log|bak|tmp|env|key|pem|pfx|p12|sqlite|db|jsonl|sqlite-wal|sqlite-shm)|(?:^|/)(?:\.env[^/]*|\.netrc|\.npmrc|models\.json|window-errors\.log))$')
with zipfile.ZipFile(io.BytesIO(exe[i:j])) as z:
    names=z.namelist()
    assert len(names)==len({x.lower()for x in names})==meta['count']
    assert not any(PurePosixPath(x).is_absolute()or '..' in PurePosixPath(x).parts or '\\' in x or ':' in x or bad.search(x) for x in names)
    assert not any(x.startswith(('test/','builds/','dev-sdk/','PersonalHarness/'))for x in names)
    assert not any(n.startswith(('node_modules/@deepseek-ai/dsh-cua-windows/native/',
                                'node_modules/@deepseek-ai/libreoffice-kit-win32-x64/')) for n in names)
    for notice in ('LICENSE', 'NOTICE'):
        assert z.read('licenses/xSuperAgent-'+notice+'.txt')==(root/notice).read_bytes()
    assert sum(e.file_size for e in z.infolist())==meta['expanded']
    assert sha(z.read('node.exe'))==meta['node']
    assert z.read('licenses/components.txt')==(d/'components.txt').read_bytes()
    assert 'VoiceInput.exe' in names and 'Practice.exe' in names and sha(z.read('mini/mini-index.json'))==meta['miniIndex']=='42bbef643c9179255a9c6b3eec7fac97573ca1436da0bcce14b1e3380dfcccf5'
    descriptor=json.loads(z.read('mini/mini-index.json'))
    assert descriptor['inputs']==sha((root/'tools/inputs.lock.json').read_bytes())
    assert z.read('mini/mini-index.json')==(root/'tools/mini-index.lock.json').read_bytes()
    assert descriptor['version']=='0.2.1' and set(descriptor['packs'])=={'base','voice'}
    for group,block in descriptor['packs'].items():
        raw=z.read('mini/mini-'+group+'.pack')
        assert sha(raw)==block['hash'] and len(raw)==block['bytes']
        pos=total=0
        paths=set()
        for name,n,k,expected in block['entries']:
            assert not PurePosixPath(name).is_absolute() and '..' not in PurePosixPath(name).parts and name.casefold() not in paths
            paths.add(name.casefold())
            if name.startswith('packages/_sounddevice_data/') and name.endswith(('.dll','.dylib')):
                assert name.endswith('/libportaudio64bit.dll'),name
            stream=zlib.decompressobj(-15)
            item=stream.decompress(raw[pos:pos+n],k+1)
            assert stream.eof and not stream.unused_data and len(item)==k and sha(item)==expected
            if name.endswith(('.py','.md','.txt','.json','.ini')):assert not probe.search(item),name
            if name.startswith('src/skydive_agent/'):assert not re.search(r'(?:executor|server|shell|gateway|capture)',name)
            total+=k;pos+=n
        assert pos==len(raw) and total==block['expanded']
        if group=='base':assert {'notices/miniskydive-license.txt','src/skydive_agent/actions/parser.py','src/skydive_agent/context/memory.py','src/skydive_agent/audio/asr.py'}<=paths
        if group=='voice':assert {'models/sensevoice/model.int8.onnx','notices/sensevoicesmall-model_license.md'}<=paths
        raw=None
    for src in [root/'package.json']+[x for sub in ('core','web','adapters/deepseek','adapters/miniskydive')for x in (root/sub).glob('*') if x.is_file()]:
        assert z.read(src.relative_to(root).as_posix())==src.read_bytes(),src.name
    hits=[]
    for name in names:
        if not name.endswith('.pack') and probe.search(z.read(name)):hits.append(name)
    assert not hits,hits
print('PASS',meta['version'],meta['sha256'],meta['count'],'entries. Payload, runtime, source, license index, known lab markers and file names checked.')
