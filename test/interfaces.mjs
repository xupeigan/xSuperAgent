// Negative test. A copied candidate is missing the client/session contract. No upstream
// file is modified, and the deliberately non-runnable JS must never be evaluated.
import {mkdtempSync,readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {spawnSync} from 'node:child_process'
import assert from 'node:assert/strict'
const lab=mkdtempSync(join(process.env.WB_DEV_HOME,'接口预检 ')),pkgs=join(lab,'node_modules','@deepseek-ai')
const version='1.0.0-candidate'
for(const name of ['dsh','dsh-tools','dsh-llm-pi-ai','dsh-api-session-controller']){
 const p=join(pkgs,name)
 mkdirSync(join(p,'lib'),{recursive:true})
 writeFileSync(join(p,'package.json'),JSON.stringify({version}))
 writeFileSync(join(p,'lib','client.js'),'throw Error("NOT_LOADED")')
}
const dest=join(lab,'report.md')
const inspect=(...args)=>spawnSync(process.execPath,[join(import.meta.dirname,'upstream.mjs'),lab,...args],{encoding:'utf8',windowsHide:true})
const strict=inspect()
assert.equal(strict.status,1)
assert.match(strict.stdout,/REVIEW @deepseek-ai\/dsh /)
const newer=inspect('--compare','--report',dest)
assert.equal(newer.status,1)
assert.match(newer.stdout,/OK @deepseek-ai\/dsh /)
assert.ok(!newer.stderr.includes('NOT_LOADED'))
const report=readFileSync(dest,'utf8')
assert.match(report,/需适配/)
assert.match(report,/dsh-api-session-controller.*bufferOlder.*client.js/)
assert.match(report,/dsh-client-ui-sidebar.*sidebar.session.action/)
assert.match(report,/llm-pi-ai\/request-headers/)
assert.match(report,/版本差异/)
console.log('PASS missing upstream capabilities correctly rejected in both modes, report identifies adapter areas')
