import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createDomistikaSiteTools} from '../src/DomistikaSiteToolsV0929.js';
import {validateWebMcpContracts} from '../scripts/phitrust/validate-webmcp.mjs';

function descriptors(){
  const inert=new Proxy({schema:'domistika.sdk.v1'},{get(target,key){
    if(key==='schema')return target.schema;
    throw new Error('Unexpected runtime access: '+String(key));
  }});
  return createDomistikaSiteTools(inert);
}

test('shared PhiTrust profile passes all 13 real descriptors without runtime access',()=>{
  const tools=descriptors();
  const report=validateWebMcpContracts(tools);
  assert.equal(tools.length,13);
  assert.equal(report.status,'PASS',JSON.stringify(report.findings));
  assert.equal(report.findings.length,0);
  assert.deepEqual(report,validateWebMcpContracts(descriptors()));
});

test('profile detects missing nested metadata, missing required arrays and stale effect hints',()=>{
  const tools=descriptors();
  const stroke=tools.find(t=>t.name==='domistika_draw_stroke');
  const malformed={...stroke,inputSchema: structuredClone(stroke.inputSchema),annotations:{...stroke.annotations,readOnlyHint:true}};
  delete malformed.inputSchema.properties.points.items.properties.p.description;
  delete malformed.inputSchema.required;
  const receipt=validateWebMcpContracts([malformed]);
  assert.equal(receipt.status,'FAIL');
  for(const code of ['DESCRIPTION_MISSING','REQUIRED_ARRAY_MISSING','READ_ONLY_DESTRUCTIVE_CONFLICT']){
    assert.ok(receipt.findings.some(f=>f.code===code),code);
  }
});

test('tool-specific metadata declares possible destructive paths and bridge effects',()=>{
  const tools=descriptors();
  const reads=new Set(['domistika_get_capabilities','domistika_search_commands','domistika_get_state']);
  const open=new Set(['domistika_transfer_to_auralith','domistika_execute_command']);
  for(const t of tools){
    assert.equal(t.annotations.readOnlyHint,reads.has(t.name),t.name);
    assert.equal(t.annotations.destructiveHint,!reads.has(t.name),t.name);
    assert.equal(t.annotations.idempotentHint,reads.has(t.name),t.name);
    assert.equal(t.annotations.openWorldHint,open.has(t.name),t.name);
  }
  const byName=Object.fromEntries(tools.map(t=>[t.name,t]));
  for(const key of ['draw_stroke','draw_recipe_artifact','direct_art','apply_gradient','place_spiro','transfer_to_auralith','execute_command']){
    assert.equal(byName['domistika_'+key].annotations.consequentialHint,true,key);
  }
  assert.match(byName.domistika_transfer_to_auralith.description,/new browser tab/);
  const source=fs.readFileSync(new URL('../src/v093/auralithBridge.js',import.meta.url),'utf8');
  assert.match(source,/localStorage\.setItem\(BRIDGE_KEY/);
  assert.match(source,/window\.open\(AURALITH_URL/);
  const sdk=fs.readFileSync(new URL('../src/DomistikaSDKV0921.js',import.meta.url),'utf8');
  assert.match(sdk,/registerSdkCommand\('bridge\.auralith\.transfer'/);
});
