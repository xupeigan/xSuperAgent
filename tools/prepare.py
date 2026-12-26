"""Create a clean Windows x64 build tree outside the checkout (standard library only)."""
from __future__ import annotations

import argparse
import concurrent.futures
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import platform
import re
import subprocess
import sys
import tarfile
import tempfile
import time
import urllib.request
import urllib.parse
import zipfile
import zlib

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
INDEX_SHA = '42bbef643c9179255a9c6b3eec7fac97573ca1436da0bcce14b1e3380dfcccf5'
NODE_SHA = '86fc4785327db5f5c7558dc6156c543b433c313e813a222e088086222ab4afa6'
HOSTS = {
    'nodejs.org', 'github.com', 'api.nuget.org', 'registry.npmjs.org',
    'files.pythonhosted.org', 'releases.astral.sh', 'raw.githubusercontent.com',
}


def require(condition, message):
    if not condition:
        raise ValueError(message)


def digest(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def child(root, key):
    safe = PurePosixPath(key)
    require(key and not safe.is_absolute() and safe.as_posix() == key and
            all(p not in ('.', '..') and not p.endswith((' ', '.')) and
                not re.search(r'[:\\*?"<>|\x00-\x1f]', p) and
                not re.fullmatch(r'(?i)(?:con|prn|aux|nul|com\d|lpt\d)(?:\..*)?', p)
                for p in safe.parts), 'Unsafe path in input manifest')
    return root / key


def write(path, data):
    path.parent.mkdir(exist_ok=True, parents=True)
    with path.open('xb') as f:
        f.write(data)


def verify(path, ref):
    require(path.is_file() and not path.is_symlink()
            and path.stat().st_size == ref['size'] and digest(path) == ref['sha256'],
            f'Input integrity error for {path.name}. Choose a new cache to retry.')


class StrictRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        target = urllib.parse.urlsplit(newurl)
        require(target.scheme == 'https' and (target.hostname in HOSTS or target.hostname in
                ('release-assets.githubusercontent.com', 'objects.githubusercontent.com',
                 'globalcdn.nuget.org')), 'Unexpected download host')
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def get(ref, cache, offline):
    key, address = ref['file'], ref['url']
    parsed = urllib.parse.urlsplit(address)
    require('/' not in key and parsed.scheme == 'https' and parsed.hostname in HOSTS and
            not parsed.username and not parsed.password and parsed.port in (None, 443),
            'Invalid source URL')
    location = child(cache, key)
    if location.exists() or offline:
        verify(location, ref)
        return
    for attempt in range(4):
        try:
            request = urllib.request.Request(address, headers={'User-Agent': 'xSuperAgent-build/0.7'})
            with urllib.request.build_opener(StrictRedirect()).open(request, timeout=110) as response:
                # Files become cache hits only after length and SHA-256 verification.
                with tempfile.NamedTemporaryFile(dir=cache, prefix='partial-', delete=False) as tmp:
                    written = 0
                    while chunk := response.read(1024 * 1024):
                        written += len(chunk)
                        require(written <= ref['size'], 'Unexpected download size for ' + key)
                        tmp.write(chunk)
                candidate = Path(tmp.name)
                verify(candidate, ref)
                candidate.rename(location)
                print('Verified', key, flush=True)
                return
        except (OSError, TimeoutError):
            if attempt == 3:
                raise RuntimeError('Could not download ' + key + ' from ' + parsed.hostname) from None
            time.sleep(2 ** attempt)


def npm_archive(source, folder):
    # Use only regular files below package/. No tar extraction, symlinks or shell scripts.
    folder.mkdir(parents=True, exist_ok=False)
    with tarfile.open(source, 'r|gz') as tgz:
        for item in tgz:
            if item.isdir():
                continue
            require(item.isreg() and item.name.startswith('package/'), 'Unsupported npm archive member')
            path = child(folder, item.name.removeprefix('package/'))
            write(path, tgz.extractfile(item).read())


def prepare_tools(home, cache):
    write(home / 'runtime/node.exe', (cache / 'node.exe').read_bytes())
    for sdk in ('Node-LICENSE.txt', 'microsoft.web.webview2.1.0.4443.33.nupkg'):
        write(home / 'sdk' / sdk, (cache / sdk).read_bytes())
    npm_archive(cache / 'pnpm-10.33.2.tgz', home / 'pnpm')
    npm_archive(cache / 'playwright-core-1.59.1.tgz', home / 'playwright-core')


def install(home, cache, offline):
    dep = home / 'deps'
    for item in ('pnpm-lock.yaml', 'package.json'):
        write(dep / item, (ROOT / item).read_bytes())
    node = home / 'runtime/node.exe'
    require(digest(node) == NODE_SHA, 'Unexpected Node runtime')
    args = [str(node), str(home / 'pnpm/bin/pnpm.cjs'), '--dir', str(dep),
            'install', '--frozen-lockfile', '--ignore-scripts', '--ignore-pnpmfile',
            '--config.node-linker=hoisted', '--config.manage-package-manager-versions=false',
            '--network-concurrency=6', '--fetch-retries=4', '--fetch-retry-mintimeout=2500',
            '--store-dir', str(cache / 'store')]
    if offline:
        args.append('--offline')
    env = {**os.environ, 'PATH': str(node.parent) + os.pathsep + os.environ['PATH'],
           'CI': 'true', 'NO_UPDATE_NOTIFIER': '1'}
    subprocess.run(args, cwd=home, check=True, env=env)
    require(digest(dep / 'pnpm-lock.yaml') == digest(ROOT / 'pnpm-lock.yaml'), 'Lockfile changed')


def prepare_model(home, cache, items):
    index_file = HERE / 'mini-index.lock.json'
    require(digest(index_file) == INDEX_SHA, 'Unrecognized resource index')
    index = json.loads(index_file.read_bytes())
    require(index['inputs'] == digest(HERE / 'inputs.lock.json'), 'The input list differs from the resource manifest.')
    needed = {name: (length, sha) for pack in index['packs'].values()
              for name, _, length, sha in pack['entries']}
    payload = {}

    def add(name, content):
        require(name in needed and name not in payload, 'Unexpected or duplicate resource: ' + name)
        require((len(content), hashlib.sha256(content).hexdigest()) == needed[name],
                'Resource differs from the pinned bytes: ' + name)
        payload[name] = content

    add('notices/Components.txt', (HERE / 'MiniSkydive-components.txt').read_bytes())
    add('notices/MiniSkydive-LICENSE.txt', (cache / 'MiniSkydive-LICENSE.txt').read_bytes())
    add('notices/SenseVoiceSmall-MODEL_LICENSE.md', (cache / 'MODEL_LICENSE.md').read_bytes())
    # Disable eager imports of upstream services and native executors in three subpackages.
    for mod in ('actions', 'context', 'audio'):
        add('src/skydive_agent/' + mod + '/__init__.py',
            b'# Super Agent integration. No implicit imports of executors, network services or hardware.\n')
    with tarfile.open(cache / 'python-20261215.tar.gz', 'r|gz') as tgz:
        for file in tgz:
            name = file.name.removeprefix('python/')
            if file.isreg() and name in needed and name not in payload:
                add(name, tgz.extractfile(file).read())
    for ref in items:
        fn = ref['file']
        wheel = fn.endswith('.whl')
        if not wheel and fn != 'MiniSkydive-Windows-x64.zip':
            continue
        with zipfile.ZipFile(cache / fn) as archive:
            for info in archive.infolist():
                name = ('packages/' + info.filename if wheel else
                        info.filename.removeprefix('MiniSkydive-Windows/'))
                if name in needed and name not in payload:
                    add(name, archive.read(info))
    require(set(payload) == set(needed), 'Missing inputs: ' + str(sorted(needed.keys() - payload.keys())[:4]))
    out = home / 'mini'
    write(out / 'MiniSkydive-components.txt', payload['notices/Components.txt'])
    for name, pack in index['packs'].items():
        output = out / ('mini-' + name + '.pack')
        with output.open('xb') as f:
            for path, n, size, _ in pack['entries']:
                start = f.tell()
                compressor = zlib.compressobj(level=4, wbits=-15)
                view = memoryview(payload.pop(path))
                for offset in range(0, size, 1048576):
                    f.write(compressor.compress(view[offset:offset+1048576]))
                f.write(compressor.flush())
                require(f.tell() - start == n, f'Compression differs at {path}. Use zlib 1.4.')
        require(digest(output) == pack['hash'], 'Packed bytes differ. Check zlib version.')
    write(out / 'mini-index.json', index_file.read_bytes())
    print('MiniSkydive verified', len(needed), 'resources and both packs', flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--home', type=Path, required=True, help='New build directory outside the checkout')
    parser.add_argument('--cache', type=Path, help='Shared directory for verified inputs and pnpm store')
    parser.add_argument('--pinned-compressor', action='store_true', help='Use the locked Python even when host zlib matches')
    parser.add_argument('--offline', action='store_true', help='Require a fully populated cache')
    args = parser.parse_args()
    require(os.name == 'nt' and platform.machine().lower() in ('amd64', 'x86_64'),
            'Windows x64 is required')
    require(sys.version_info >= (3, 11) and __debug__, 'Use Python 3.11+ x64 without -O')
    home = args.home.resolve()
    cache = (args.cache or (home.parent / 'xsa-inputs')).resolve()
    require(not home.exists() and not home.is_relative_to(ROOT) and not cache.is_relative_to(ROOT)
            and not home.is_relative_to(cache) and not cache.is_relative_to(home),
            'Choose a fresh --home and a separate cache outside the source tree')
    require(digest(HERE / 'mini-index.lock.json') == INDEX_SHA, 'Unexpected resource manifest')
    expected = json.loads((HERE / 'mini-index.lock.json').read_bytes())
    require(expected['inputs'] == digest(HERE / 'inputs.lock.json'), 'Unexpected download manifest')
    items = json.loads((HERE / 'inputs.lock.json').read_bytes())
    require(len(items) == len({x['file'].lower() for x in items}) == 28, 'Unexpected lockfile')
    cache.mkdir(parents=True, exist_ok=True)
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
        list(pool.map(lambda x: get(x, cache, args.offline), items))
    home.mkdir(parents=True, exist_ok=False)
    prepare_tools(home, cache)
    if zlib.ZLIB_RUNTIME_VERSION == '1.4' and not args.pinned_compressor:
        prepare_model(home, cache, items)
    else:
        # Use the same verified Python runtime as the speech worker if the host
        # compressor differs. The product digest is never weakened for a local SDK.
        interpreter = home / 'compressor'
        trusted = {name: sha for name, _, _, sha in expected['packs']['base']['entries']
                   if name.split('/')[0] in ('Lib', 'DLLs', 'python.exe', 'python312.dll',
                                             'python3.dll', 'vcruntime140.dll', 'vcruntime140_1.dll')}
        with tarfile.open(cache / 'python-20261215.tar.gz', 'r|gz') as tgz:
            for member in tgz:
                name = member.name.removeprefix('python/')
                if member.isreg() and name in trusted:
                    raw = tgz.extractfile(member).read()
                    require(hashlib.sha256(raw).hexdigest() == trusted.pop(name), 'Unexpected Python file')
                    write(child(interpreter, name), raw)
        require(not trusted, 'Incomplete Python runtime')
        command = ('import sys,runpy,json,pathlib;'
                   'f=runpy.run_path(sys.argv[1]);'
                   'f["prepare_model"](pathlib.Path(sys.argv[2]),pathlib.Path(sys.argv[3]),'
                   'json.loads((f["HERE"]/"inputs.lock.json").read_bytes()))')
        subprocess.run([str(interpreter / 'python.exe'), '-I', '-B', '-S', '-X', 'utf8', '-c', command,
                        str(HERE / 'prepare.py'), str(home), str(cache)], check=True, cwd=interpreter)
    install(home, cache, args.offline)
    print('Ready', home)


if __name__ == '__main__':
    main()
