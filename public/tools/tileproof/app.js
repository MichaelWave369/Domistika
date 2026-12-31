'use strict';
(()=>{const C=TileProof,$=id=>document.getElementById(id),fields=['tile-id','n','e','s','w'];let p=C.empty(),revision=0,tileDirty=false,gridDirty=false,editing=null,prepared=null;
function el(tag,s,cls){const e=document.createElement(tag);e.textContent=s??'';if(cls)e.className=cls;return e}
function status(s){$('status').textContent=s}
function run(fn){try{const v=fn();if(v&&typeof v.catch==='function')v.catch(e=>status(e.message))}catch(e){status(e.message)}}
function clean(){if(tileDirty||gridDirty)throw Error('Apply or discard both drafts first')}
function invalidate(){revision++;prepared=null;$('json').value='';$('download').disabled=true}
function resetTile(){tileDirty=false;editing=null;$('tile-id').value='';$('tile-id').disabled=false;for(const id of ['n','e','s','w'])$(id).value='A';$('save-tile').textContent='Add tile'}
function resetGrid(){gridDirty=false;$('grid').value=C.formatGrid(p.grid)}
function render(){const tiles=$('tiles'),grid=$('grid-view'),checks=$('checks'),sym=$('symmetry');tiles.replaceChildren();grid.replaceChildren();checks.replaceChildren();sym.replaceChildren();const r=C.evaluate(p);$('summary').textContent=r.rows+' × '+r.columns+' grid / '+r.checks.length+' internal checks / '+r.mismatch.length+' mismatches / '+r.symmetry.filter(x=>x.result==='EQUAL').length+' equal transforms';
 for(const t of p.tiles){const card=el('div',undefined,'card');card.append(el('strong',t.id),el('p','N '+t.n+' / E '+t.e+' / S '+t.s+' / W '+t.w));const edit=el('button','Edit tile'),del=el('button','Remove tile');edit.addEventListener('click',()=>run(()=>{clean();editing=t.id;$('tile-id').value=t.id;$('tile-id').disabled=true;for(const k of ['n','e','s','w'])$(k).value=t[k];tileDirty=true;$('save-tile').textContent='Update tile';invalidate()}));del.addEventListener('click',()=>run(()=>{clean();if(confirm('Remove this unreferenced tile?'))commit(C.removeTile(p,t.id))}));card.append(edit,del);tiles.append(card)}
 for(let y=0;y<r.rows;y++){const row=el('div',undefined,'grid-row cols-'+r.columns);for(let x=0;x<r.columns;x++){const c=p.grid[y][x],a=r.oriented[y][x],box=el('div',undefined,'tile');box.append(el('strong',(y+1)+','+(x+1)+' '+c.id+'@'+c.rotation),el('p','N '+a[0]),el('p','W '+a[3]+' / E '+a[1]),el('p','S '+a[2]));row.append(box)}grid.append(row)}
 if(!r.cells)grid.append(el('p','No committed grid.'));for(const x of r.checks)checks.append(el('p','('+x.from.join(',')+') → ('+x.to.join(',')+') '+x.edge+': '+x.a+' / '+x.b+' '+(x.match?'MATCH':'MISMATCH')));if(!r.checks.length)checks.append(el('p','No internal neighboring edges to compare.'));for(const x of r.symmetry)sym.append(el('p',x.kind+': '+x.result));if(!p.tiles.length)tiles.append(el('p','No tile declarations.'))}
function commit(next){p=C.normalize(next);resetTile();resetGrid();invalidate();render();status('Committed symbolic declarations. Equality only, not design or physical certification.')}
for(const id of fields)$(id).addEventListener('input',()=>{tileDirty=true;invalidate();status('Tile draft pending.')});
$('grid').addEventListener('input',()=>{gridDirty=true;invalidate();status('Grid draft pending.')});
$('save-tile').addEventListener('click',()=>run(()=>{if(gridDirty)throw Error('Resolve grid draft first');const t={id:$('tile-id').value,n:$('n').value,e:$('e').value,s:$('s').value,w:$('w').value};if(editing===null&&p.tiles.some(x=>x.id===t.id))throw Error('Duplicate tile alias; use Edit tile');if(editing!==null&&editing!==t.id)throw Error('Stale tile alias');commit(C.setTile(p,t))}));
$('apply-grid').addEventListener('click',()=>run(()=>{if(tileDirty)throw Error('Resolve tile draft first');commit(C.setGrid(p,$('grid').value))}));
$('discard-tile').addEventListener('click',()=>{resetTile();invalidate();status('Tile draft discarded.')});
$('discard-grid').addEventListener('click',()=>{resetGrid();invalidate();status('Grid draft discarded.')});
$('sample').addEventListener('click',()=>run(()=>{if(confirm('Replace book and drafts with invented symbolic grid?'))commit(C.sample())}));
$('clear').addEventListener('click',()=>run(()=>{if(confirm('Replace book and drafts with empty book? Export first.'))commit(C.empty())}));
function download(data,type,name){const u=URL.createObjectURL(new Blob([data],{type})),a=el('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),5000)}
$('csv').addEventListener('click',()=>run(()=>{clean();download(C.csv(p),'text/csv','tile-proof.csv')}));
$('backup').addEventListener('click',()=>run(async()=>{clean();const r=revision,raw=await C.backup(p);if(r!==revision)throw Error('Book changed during backup');prepared=raw;$('json').value=raw;$('download').disabled=false;$('file-status').textContent='Prepared exact backup. No authority.'}));
$('download').addEventListener('click',()=>run(()=>{clean();if(!prepared)throw Error('Prepare current backup first');download(prepared,'application/json','tile-proof.json')}));
$('file').addEventListener('change',()=>{revision++;$('file-status').textContent='Backup selected, not applied.'});
$('import').addEventListener('click',()=>run(async()=>{const f=$('file').files[0];if(!f||f.size>C.MAX_BYTES)throw Error('Choose backup up to 64 KiB');const r=revision;let next;try{next=await C.restore(C.decode(new Uint8Array(await f.arrayBuffer())))}catch(e){$('file-status').textContent='Refused; book unchanged: '+e.message;return}if(r!==revision||$('file').files[0]!==f)throw Error('Book or selection changed during verification');if(!confirm('Validated bytes. Replace current book and drafts?'))return;if(r!==revision||$('file').files[0]!==f)throw Error('Book changed; import refused');commit(next);$('file-status').textContent='Book restored. Discrete arithmetic only.';}));
resetTile();resetGrid();render();
})();
