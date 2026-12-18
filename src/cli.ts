#!/usr/bin/env node
import {readFileSync} from 'node:fs'
import {serveMcp} from './mcp.ts'
import {audit,format,formats,fails,levels,type Severity} from './engine/index.ts'

const [command,...args] = process.argv.slice(2)
const usage = `rbaclint check <file.yaml|-> [--format ${formats.join('|')}] [--fail-on critical|high|medium|low|none]
rbaclint mcp`
if (command === 'mcp') await serveMcp()
else if (command === '--help' || command === '-h') console.log(usage)
else try {
  if (command !== 'check' || !args.length) throw new Error(usage)
  const file = args.shift()!
  let mode = 'text', threshold = 'high'
  while (args.length) {
    const option = args.shift(), value = args.shift()
    if (option === '--format' && value) mode = value
    else if (option === '--fail-on' && value) threshold = value.toLowerCase()
    else throw new Error(usage)
  }
  if (![...levels,'none'].includes(threshold) || !formats.includes(mode)) throw new Error(usage)
  const report = audit(readFileSync(file === '-' ? 0 : file,'utf8'))
  console.log(format(report,mode,file === '-' ? 'stdin.yaml' : file))
  if (fails(report,threshold as Severity|'none')) process.exitCode = 1
} catch (e) {
  console.error('RBACLint: '+(e instanceof Error ? e.message : String(e)))
  process.exitCode = 2
}
