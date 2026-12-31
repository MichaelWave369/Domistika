import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync,copyFileSync,mkdtempSync,realpathSync,rmSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {join,relative,isAbsolute} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
const root=fileURLToPath(new URL('../',import.meta.url)),pins={"public/tools/patternweft/app.js":{"name":"app.js","bytes":7007,"sha256":"cf45cb0d233d3d0d67da47e94cac452331fbc4b1c6b4822de36b6f4d84a33bc7"},"public/tools/patternweft/core.js":{"name":"core.js","bytes":6029,"sha256":"6f55c22f2a4f8a06092976ad71d50b8722217fb900ae732996d739fee6672d7d"},"public/tools/patternweft/index.html":{"name":"index.html","bytes":3790,"sha256":"0ac0ac75c04b4437f95adfdff787f7ded4ecbfb2ec95a533fc2157fc756b2297"},"public/tools/patternweft/LICENSE":{"name":"LICENSE","bytes":1078,"sha256":"120679376dbffc7d6796f5191d521af94a25598b9c3da1ddc90b3c4b6429c2a6"},"public/tools/patternweft/README.md":{"name":"README.md","bytes":2548,"sha256":"18c5d32c7f3d7ac177751e35e383a15c513b808da9e4373ad4229dafb43d52c1"},"public/tools/patternweft/style.css":{"name":"style.css","bytes":2630,"sha256":"47c625e9d71f683ecc347146d5ee3756665561b6a28f9145d8a667cea6d80da2"},"tests/fixtures/seedbank/patternweft/test-cjs.fixture":{"name":"test.cjs","bytes":6670,"sha256":"85c81764539b65f9ebffe6c56096f6ebc475af9df053775d4cecf7abef52a74c"},"public/tools/tileproof/app.js":{"name":"app.js","bytes":5777,"sha256":"4578584b5de0694f2292f4cdfd8ab4df3aa1a51796760668a2cff00b8ea3c79a"},"public/tools/tileproof/core.js":{"name":"core.js","bytes":6821,"sha256":"ea949617d7ef42a266ce6c274214c94aa5b62fc3105b3a0df1561c3dffa5c3fd"},"public/tools/tileproof/index.html":{"name":"index.html","bytes":3986,"sha256":"6a9529d71491778a3dfa7b6834c91465e7e310eac92b21776546cb2391c42939"},"public/tools/tileproof/LICENSE":{"name":"LICENSE","bytes":1072,"sha256":"80e84604ad37169eadbb79913e94ec200267f8c8b505fbe9c50a8ca00ef195b5"},"public/tools/tileproof/README.md":{"name":"README.md","bytes":2872,"sha256":"6817d4dd69f164d2c0f5b9abb8796755a14882bc77ea9c5f41503345f68aa2ce"},"public/tools/tileproof/style.css":{"name":"style.css","bytes":2624,"sha256":"fb00b40ae04e7683aa72e537589ec228e6e8065f52b3ddab8e5200eb6e4f182d"},"tests/fixtures/seedbank/tileproof/test-cjs.fixture":{"name":"test.cjs","bytes":6148,"sha256":"bb79684aca8cd40e454197b52857f8255802de5f621b48441a1ac2f5573f0955"}};
for(const [slug,expected] of [['patternweft',7],['tileproof',6]]){
 test(slug+' exact reviewed source and standalone no-coupling boundary',()=>{
  const home=join(root,'public/tools',slug);
  assert.deepEqual(readdirSync(home).sort(),['LICENSE','README.md','app.js','core.js','index.html','style.css'].sort());
  for(const [p,f] of Object.entries(pins).filter(([p])=>p.includes('/'+slug+'/'))){let b=readFileSync(join(root,p));assert.equal(b.length,f.bytes);assert.equal(createHash('sha256').update(b).digest('hex'),f.sha256);}
  assert.match(readFileSync(join(home,'index.html'),'utf8'),/connect-src 'none'/);
  assert.doesNotMatch(readFileSync(join(home,'app.js'),'utf8'),/\blocalStorage\b|\bpostMessage\s*\(|\bBroadcastChannel\b|\bfetch\s*\(|\bAudioContext\b|\bMediaRecorder\b|\bDomistika\./);
 });
 test(slug+' exact retained standalone tests',()=>{
  const base=realpathSync(tmpdir()),dir=mkdtempSync(join(base,'domistika-symbolic-'+slug+'-'));
  try{for(const [p,f] of Object.entries(pins).filter(([p])=>p.includes('/'+slug+'/')))copyFileSync(join(root,p),join(dir,f.name));
   const env={...process.env};delete env.NODE_TEST_CONTEXT;
   const r=spawnSync(process.execPath,['--test','--test-reporter=spec','test.cjs'],{cwd:dir,env,encoding:'utf8',timeout:30000,windowsHide:true});
   assert.equal(r.status,0,r.stdout+r.stderr);assert.ok(r.stdout.includes('tests '+expected),r.stdout);assert.ok(r.stdout.includes('pass '+expected),r.stdout);assert.ok(r.stdout.includes('fail 0'),r.stdout);console.log(r.stdout);
  }finally{const actual=realpathSync(dir),rel=relative(base,actual);assert.ok(rel&&!rel.startsWith('..')&&!isAbsolute(rel)&&rel.startsWith('domistika-symbolic-'+slug+'-'));rmSync(actual,{recursive:true,force:true});}
 });
}
test('shelf explicit static links, no editor coupling or active scripts',()=>{
 const page=readFileSync(join(root,'public/tools/index.html'),'utf8');
 for(const slug of ['patternweft','tileproof'])assert.ok(page.includes('href="'+slug+'/index.html" target="_blank" rel="noopener noreferrer"'));
 assert.match(page,/No connection to Domistika/);assert.doesNotMatch(page,/<script\b/);
});
