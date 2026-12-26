// Single engine binding. Upstream SDK types and UI code stay inside adapters/deepseek.
import {readFileSync,existsSync} from 'node:fs'
import {join} from 'node:path'
import {modulesRoot} from './lib.mjs'
import {Harness} from '../adapters/deepseek/host.mjs'
const metadata=JSON.parse(readFileSync(new URL('../package.json',import.meta.url),'utf8'))
const descriptor=join(modulesRoot,'node_modules','@deepseek-ai','dsh','package.json')
export const engineName='DeepSeek Harness '+(existsSync(descriptor)?JSON.parse(readFileSync(descriptor,'utf8')).version:metadata.dependencies['@deepseek-ai/dsh'])
export const makeEngine=options=>new Harness(options)
