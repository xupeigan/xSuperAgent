"""Pack audited source files, notices and a verified build into Windows release archives."""
from pathlib import Path, PurePosixPath
import argparse
import hashlib
import json
import re
import subprocess
import sys
import zipfile
import zlib

ROOT = Path(__file__).resolve().parents[1]
VERSION = json.loads((ROOT / 'package.json').read_bytes())['version']
TAG = 'xSuperAgent-' + VERSION
TEXT = re.compile(r'(?i)(?:^|/)(?:[^/]*licen[sc]e|notice|copying|copyright|third.party.notices|[^/]*-OFL)[^/]*$')


def sha(data):
    return hashlib.sha256(data).hexdigest()


def collect(entries):
    chunks = []
    for name, raw in sorted(entries):
        if TEXT.search(name) and Path(name).suffix.casefold() in ('', '.txt', '.md', '.license', '.rst'):
            chunks.append(name.encode() + b'\n' + b'='*60 + b'\n' + raw + b'\n')
    assert chunks, 'Missing notices'
    return b'\n'.join(chunks)


def notices(stage):
    payload = (stage / 'payload.zip').read_bytes()
    assert sha(payload) == json.loads((stage / 'release.json').read_bytes())['payload']
    result = {}
    with zipfile.ZipFile(stage / 'payload.zip') as z:
        result['Node-LICENSE.txt'] = z.read('licenses/Node-LICENSE.txt')
        result['CPython-LICENSE.txt'] = z.read('desktop-licenses/CPython-LICENSE.txt')
        result['npm-notices.txt'] = collect(
            (name, z.read(name)) for name in z.namelist() if name.startswith('node_modules/') and TEXT.search(name))
        python = []
        index = json.loads(z.read('mini/mini-index.json'))
        for group, pack in index['packs'].items():
            raw = z.read('mini/mini-' + group + '.pack')
            assert sha(raw) == pack['hash']
            offset = 0
            for name, size, expected, digest in pack['entries']:
                if name.startswith('packages/') and TEXT.search(name):
                    doc = zlib.decompress(raw[offset:offset + size], -15)
                    assert len(doc) == expected and sha(doc) == digest
                    python.append((name, doc))
                offset += size
            assert offset == len(raw)
        result['python-package-notices.txt'] = collect(python)
    return {'licenses/' + key: data for key, data in result.items()}


def tracked():
    # Start with named files in the index. Never walk the checkout for release inputs.
    output = subprocess.check_output(['git', 'ls-files', '-z'], cwd=ROOT)
    for filename in output.decode('utf8').split('\0'):
        if not filename:
            continue
        posix = PurePosixPath(filename)
        if posix.parts[0] not in ('docs', 'licenses', 'examples'):
            continue
        path = ROOT / filename
        assert not path.is_symlink() and path.is_file() and path.resolve().is_relative_to(ROOT)
        assert path.suffix in ('.md', '.html', '.png', '.txt', '.xlsx', '.cjs', '.json'), filename
        yield filename, path.read_bytes()


def manifest(files):
    return ''.join(sha(b) + '  ' + n + '\n' for n, b in sorted(files.items())).encode('utf8')


def pack(folder, out, items):
    assert 'SHA256SUMS.txt' not in items
    items['SHA256SUMS.txt'] = manifest(items)
    archive = out / (folder + '.zip')
    with zipfile.ZipFile(archive, 'x', compression=zipfile.ZIP_DEFLATED, compresslevel=6) as z:
        for key, content in sorted(items.items()):
            assert not PurePosixPath(key).is_absolute() and '..' not in PurePosixPath(key).parts
            assert not re.search(r'[:\\*?"<>|\x00-\x1f]', key)
            if key.endswith(('.exe', '.png', '.xlsx', '.tar.gz', '.tar.xz')):
                z.writestr(folder + '/' + key, content, compress_type=zipfile.ZIP_STORED)
            else:
                z.writestr(folder + '/' + key, content)
    with zipfile.ZipFile(archive) as z:
        assert len(z.namelist()) == len(set(n.lower() for n in z.namelist())) == len(items)
        for key, content in items.items():
            assert z.read(folder + '/' + key) == content
    with archive.open('rb') as stream:
        digest = hashlib.file_digest(stream, 'sha256').hexdigest()
    print(digest, archive.name, len(items), flush=True)
    return digest + '  ' + archive.name + '\n'


def main():
    if not __debug__:
        raise SystemExit('Run without -O to enable integrity checks')
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('stage', type=Path, help='Verified stage produced by build.py')
    parser.add_argument('output', type=Path, help='New directory outside the working tree')
    parser.add_argument('--local', action='store_true', help='Use source filenames instead of links to an unpublished tag')
    parser.add_argument('--sources', type=Path, help='Prepared archives listed in source-archives.json')
    args = parser.parse_args()
    stage, out = args.stage.resolve(), args.output.resolve()
    assert not out.is_relative_to(ROOT) and not out.exists(), 'Choose a fresh output directory'
    subprocess.run([sys.executable, '-B', 'test/release.py', str(stage)], cwd=ROOT, check=True)
    out.mkdir(parents=True)
    names = ['LICENSE', 'NOTICE', 'THIRD_PARTY_NOTICES.md', 'BUILD.md', 'pnpm-lock.yaml',
             'tools/inputs.lock.json', 'tools/MiniSkydive-components.txt', 'tools/source-archives.json']
    assets = {name: (ROOT / name).read_bytes() for name in names}
    assets.update(dict(tracked()))
    assets.update(notices(stage))
    # Source links in distributed guides should open the matching tag, even outside a clone.
    source = 'https://github.com/xupeigan/xSuperAgent/'
    arch = 'docs/architecture.md'
    for name in ('CHANGELOG.md', 'SECURITY.md'):
        assets[name] = (ROOT / name).read_bytes()

    def source_link(match):
        path = match[1].decode('utf8')
        if path in assets:
            return match[0]
        assert (ROOT / path).resolve().is_relative_to(ROOT) and (ROOT / path).exists(), path
        view = 'tree' if (ROOT / path).is_dir() else 'blob'
        return f']({source}{view}/v{VERSION}/{path})'.encode('utf8')

    if args.local:
        # An offline preview has no matching public tag yet.
        def preview_link(match):
            path = match[2].decode('utf8')
            assert (ROOT / path).resolve().is_relative_to(ROOT) and (ROOT / path).exists()
            return match[0] if path in assets else b'`' + match[1] + b'`'
        assets[arch] = re.sub(rb'\[([^\]]+)\]\(\.\./([A-Za-z0-9_./-]+)\)', preview_link, assets[arch])
    else:
        assets[arch] = re.sub(rb'\]\(\.\./([A-Za-z0-9_./-]+)\)', source_link, assets[arch])
    for name in ('SuperAgent.exe', 'release.json', 'components.txt'):
        assets[name] = (stage / name).read_bytes()
    assert all(key in assets for key in ('docs/index.html', 'docs/USAGE.md', 'docs/diagnostics.html',
               'examples/sample.xlsx', 'licenses/SenseVoiceSmall-MODEL-LICENSE.md'))
    assert sum(n.endswith('.png') for n in assets) == 14
    assets['START-HERE.txt'] = (ROOT / 'tools/START-HERE.txt').read_bytes()
    sums = pack(TAG + '-windows-x64', out, assets)
    if args.sources:
        files = {'THIRD_PARTY_NOTICES.md': assets['THIRD_PARTY_NOTICES.md'],
                 'tools/source-archives.json': assets['tools/source-archives.json']}
        for entry in json.loads(files['tools/source-archives.json']):
            name = entry['file']
            assert PurePosixPath(name).name == name
            data = (args.sources / name).read_bytes()
            assert len(data) == entry['size'] and sha(data) == entry['sha256'], name
            files[name] = data
        files.update({name: data for name, data in assets.items() if name.startswith('licenses/')})
        # Local cross-references remain usable alongside the supplemental source archive.
        files.update({name: assets[name] for name in names})
        files[arch] = assets[arch]
        sums += pack(TAG + '-third-party-sources', out, files)
    (out / 'SHA256SUMS.txt').write_bytes(sums.encode('utf8'))


if __name__ == '__main__':
    main()
