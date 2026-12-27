// PhiTrust WebMCP contract profile v1: metadata only, never invokes execute().
import { createHash } from 'node:crypto';

export const PROFILE = 'phitrust.webmcp.contract.v1';
const hints = ['readOnlyHint', 'destructiveHint', 'idempotentHint', 'openWorldHint', 'untrustedContentHint', 'consequentialHint'];
const types = new Set(['object','array','string','number','integer','boolean','null']);
const isObject = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const own = (x,k) => Object.hasOwn(x,k);
const nonempty = x => typeof x === 'string' && x.trim().length > 0;
const stableJson = x => JSON.stringify(x, (_,v) => isObject(v)
  ? Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])) : v);
const validType = x => typeof x === 'string' ? types.has(x) :
  Array.isArray(x) && x.length > 0 && new Set(x).size === x.length && x.every(t=>types.has(t));

/**
 * A stricter local metadata profile, not a full JSON Schema validator, MCP conformance
 * test, permission check, or safety certification. Accepts materialized descriptors.
 */
export function validateWebMcpContracts(tools) {
  const findings = [];
  const names = new Set();
  const add = (tool, path, code) => findings.push({tool,path,code});
  const inventory = [];

  function schemaNode(node, path, tool, {root=false, description=false}={}) {
    if (!isObject(node)) { add(tool,path,'SCHEMA_NOT_OBJECT'); return; }
    if (!validType(node.type)) add(tool,path+'.type','TYPE_MISSING_OR_INVALID');
    if (description && !nonempty(node.description)) add(tool,path+'.description','DESCRIPTION_MISSING');
    if (root && node.type !== 'object') add(tool,path+'.type','ROOT_TYPE_NOT_OBJECT');
    if (root && node.additionalProperties !== false) add(tool,path+'.additionalProperties','ROOT_NOT_CLOSED');
    if (root || own(node,'properties')) {
      if (!isObject(node.properties)) { add(tool,path+'.properties','PROPERTIES_NOT_OBJECT'); return; }
      if (!Array.isArray(node.required)) add(tool,path+'.required','REQUIRED_ARRAY_MISSING');
      else {
        const seen = new Set();
        for (const k of node.required) {
          if (typeof k !== 'string' || !own(node.properties,k)) add(tool,path+'.required','REQUIRED_PROPERTY_UNKNOWN');
          if (seen.has(k)) add(tool,path+'.required','REQUIRED_PROPERTY_DUPLICATE');
          seen.add(k);
        }
      }
      for (const [key,child] of Object.entries(node.properties)) {
        schemaNode(child,path+'.properties.'+key,tool,{description:true});
      }
    }
    if (own(node,'items')) schemaNode(node.items,path+'.items',tool);
  }

  if (!Array.isArray(tools) || tools.length === 0) {
    add(null,'tools','EMPTY_OR_INVALID_REGISTRY');
  } else for (const [index,tool] of tools.entries()) {
    const label = isObject(tool)&&nonempty(tool.name) ? tool.name : '#'+index;
    if (!isObject(tool)) { add(label,'tool','TOOL_NOT_OBJECT'); continue; }
    if (!nonempty(tool.name) || !/^[A-Za-z0-9_.-]+$/.test(tool.name)) add(label,'name','INVALID_NAME');
    if (names.has(tool.name)) add(label,'name','DUPLICATE_NAME');
    names.add(tool.name);
    if (!nonempty(tool.description)) add(label,'description','DESCRIPTION_MISSING');
    if (typeof tool.execute !== 'function') add(label,'execute','CALLBACK_MISSING');
    schemaNode(tool.inputSchema,'inputSchema',label,{root:true});
    const a=tool.annotations;
    if (!isObject(a)) add(label,'annotations','ANNOTATIONS_MISSING');
    else {
      for (const hint of hints) if (!own(a,hint)||typeof a[hint]!=='boolean') add(label,'annotations.'+hint,'BOOLEAN_HINT_MISSING');
      if (a.readOnlyHint === true && a.destructiveHint === true) add(label,'annotations','READ_ONLY_DESTRUCTIVE_CONFLICT');
    }
    inventory.push({name:tool.name,title:tool.title,description:tool.description,inputSchema:tool.inputSchema,annotations:a});
  }
  // A digest identifies the exact reviewed metadata, not the implementation or a release.
  const digest=createHash('sha256').update(stableJson(inventory)).digest('hex');
  return {profile:PROFILE,scope:'descriptor-metadata-only',status:findings.length?'FAIL':'PASS',
    toolCount:Array.isArray(tools)?tools.length:0,findings,metadataSha256:'sha256:'+digest};
}
