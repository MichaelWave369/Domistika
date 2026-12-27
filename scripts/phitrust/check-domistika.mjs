import { createDomistikaSiteTools } from '../../src/DomistikaSiteToolsV0929.js';
import { validateWebMcpContracts } from './validate-webmcp.mjs';
const inert=new Proxy({schema:'domistika.sdk.v1'},{get(target,key){
  if(key==='schema')return target.schema;
  throw new Error('Unexpected runtime access during contract audit: '+String(key));
}});
const receipt=validateWebMcpContracts(createDomistikaSiteTools(inert));
console.log(JSON.stringify(receipt,null,2));
if(receipt.status!=='PASS')process.exitCode=1;
