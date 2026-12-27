// No provider, prior profile or company service is required.
import { spawnSync } from 'node:child_process'
import { mkdtempSync, existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const deps = resolve(process.env.WB_DEPS || root)
if (process.platform !== 'win32' || process.arch !== 'x64') throw Error('Requires Windows x64.')
if (!existsSync(join(deps, 'node_modules', 'fflate', 'package.json'))) {
  throw Error('Prepare dependencies with tools/prepare.py and dot-source tools/activate.ps1 first.')
}
const lab = mkdtempSync(join(process.env.WB_DEV_HOME || tmpdir(), 'xsa-smoke-'))
const env = { ...process.env, WB_DEV_HOME:lab, WB_SOURCE:root, WB_DEPS:deps }
const cases = ['upstream', 'adapter', 'session-tree', 'documents', 'guardrails', 'checkpoints', 'rollup', 'fair', 'quota', 'health']
console.log('Temporary test data:', lab)
for (const suite of cases) {
  const result = spawnSync(process.execPath,
    ['--no-warnings=ExperimentalWarning', join(root, 'test', suite+'.mjs')],
    { cwd:root, stdio:'inherit', env, windowsHide:true, timeout:120000 })
  if (result.error) throw result.error
  if (result.status !== 0) throw Error('Failed: '+suite)
}
console.log('Passed', cases.length, 'local smoke tests.')
