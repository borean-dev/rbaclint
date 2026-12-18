import {createInterface} from 'node:readline'
import {fileURLToPath} from 'node:url'
import {audit} from './engine/index.ts'

const inputSchema = {type:'object',required:['yaml'],properties:{yaml:{type:'string',description:'Multi-document Kubernetes RBAC YAML (up to 512 KiB)'}},additionalProperties:false}
const tools = [
  {name:'audit_k8s_rbac',description:'Check Kubernetes roles, bindings and service accounts for privilege escalation. Returns JSON with findings, paths and replacement YAML.',inputSchema},
  {name:'rewrite_rbac_least_privilege',description:'Generate a deny-by-default namespaced YAML replacement for review, without applying changes.',inputSchema}
]
const protocols = ['2025-11-25','2025-06-18','2025-03-26','2024-11-05']
type Message = {jsonrpc?:string; id?:string|number|null; method?:string; params?:{protocolVersion?:string; name?:string; arguments?:{yaml?:string}}}
export async function serveMcp() {
for await (const line of createInterface({input:process.stdin,crlfDelay:Infinity})) {
  if (!line.trim()) continue
  let request:Message
  try { request = JSON.parse(line) } catch {
    console.log(JSON.stringify({jsonrpc:'2.0',id:null,error:{code:-32700,message:'Parse error'}})); continue
  }
  const reply = (payload:object) => console.log(JSON.stringify({jsonrpc:'2.0',id:request?.id ?? null,...payload}))
  if (request?.jsonrpc !== '2.0' || typeof request.method !== 'string') { reply({error:{code:-32600,message:'Invalid request'}}); continue }
  if (request.id === undefined) continue
  const {params,method} = request
  if (method === 'initialize') {
    const proposed = params?.protocolVersion
    reply({result:{protocolVersion:proposed && protocols.includes(proposed) ? proposed : protocols[0],capabilities:{tools:{}},serverInfo:{name:'rbaclint',version:'1.0.0'}}})
  } else if (method === 'ping') reply({result:{}})
  else if (method === 'tools/list') reply({result:{tools}})
  else if (method === 'tools/call') {
    const yaml = params?.arguments?.yaml
    if (!tools.some(t => t.name === params?.name) || typeof yaml !== 'string') { reply({error:{code:-32602,message:'Expected a known tool and yaml string'}}); continue }
    try {
      const report = audit(yaml)
      const text = params?.name === tools[0].name ? JSON.stringify(report) : report.patch
      reply({result:{content:[{type:'text',text}]}})
    } catch (e) { reply({result:{isError:true,content:[{type:'text',text:e instanceof Error ? e.message : 'Invalid YAML'}]}}) }
  } else reply({error:{code:-32601,message:'Method not found'}})
}
}
if (fileURLToPath(import.meta.url) === process.argv[1]) await serveMcp()
