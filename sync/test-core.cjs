const assert=require('node:assert/strict');
const C=require('../site/sync-core.js').JobSyncCore;
const m={owner:'p|a',revision:4,hash:'h'},r={revision:4};
assert.equal(C.plan(null,'p|a','h',null,false),'initialize');
assert.equal(C.plan(null,'p|a','h',r,false),'pull');
assert.equal(C.plan(null,'p|a','h',r,true),'choose');
assert.equal(C.plan(m,'p|b','h',r,true),'choose');
assert.equal(C.plan(m,'p|a','h',r,true),'same');
assert.equal(C.plan(m,'p|a','changed',r,true),'push');
assert.equal(C.plan(m,'p|a','h',{revision:5},true),'pull');
assert.equal(C.plan(m,'p|a','changed',{revision:5},true),'conflict');
assert.equal(C.plan(m,'p|a','h',null,true),'choose');
assert.equal(C.canonical({a:1,b:[2,3]}),C.canonical({b:[2,3],a:1}));
const a={version:2,data:[{id:1,name:'synthetic'}],state:{1:{rating:'△'}},exportedAt:'old'};
assert.equal(C.validate(a),a);
assert.equal(C.canonical(C.comparable(a)),C.canonical(C.comparable({...a,exportedAt:'new'})));
assert.throws(()=>C.validate({...a,data:[...a.data,...a.data]}));
assert.throws(()=>C.validate({...a,state:{}}));
console.log('14 sync core assertions passed');

const valid={version:2,data:[{id:1,name:'安全な企業'}],state:{1:{memo:'<script>alert(1)</script>'}}};
assert.equal(C.validateImport(valid),valid);
assert.equal(C.validateImport({version:1,notes:{1:{memo:'old'}}}).version,1);
assert.throws(()=>C.validateImport(JSON.parse('{"version":1,"notes":{"__proto__":{}}}')));
assert.throws(()=>C.validate({...valid,state:{1:{},2:{}}}));
assert.throws(()=>C.validate({...valid,data:[{id:9007199254740992,name:'unsafe'}],state:{9007199254740992:{}}}));
assert.throws(()=>C.validate({...valid,state:{1:{memo:'x'.repeat(200001)}}}));
assert.throws(()=>C.validate({...valid,savedSearches:{}}));
assert.throws(()=>C.validate({...valid,decisionHistory:Array.from({length:51},()=>({}))}));
assert.throws(()=>C.validate({...valid,state:{1:JSON.parse('{"constructor":{"prototype":{}}}')}}));
assert.throws(()=>C.validate({...valid,state:{1:{a:Array.from({length:20},()=>('あ'.repeat(60000)))}}}));
console.log('24 sync/security assertions passed');

const shared={id:1,name:'original'},fresh={id:729,name:'new baseline'};
const neutral={rating:'未記入',decision:'未判断',progress:'未応募',memo:''};
const remoteAppend={data:[shared],state:{1:{rating:'△',memo:'keep'}},savedSearches:[],decisionHistory:[]};
const localAppend={...remoteAppend,data:[shared,fresh],state:{...remoteAppend.state,729:neutral}};
const baselineAppend={data:[fresh],state:{729:neutral}};
assert.equal(C.canAppendBaseline(localAppend,remoteAppend,baselineAppend),true);
assert.equal(C.canAppendBaseline({...localAppend,state:{...localAppend.state,1:{rating:'▲',memo:'keep'}}},remoteAppend,baselineAppend),false);
assert.equal(C.canAppendBaseline({...localAppend,state:{...localAppend.state,729:{...neutral,memo:'private'}}},remoteAppend,baselineAppend),false);
assert.equal(C.canAppendBaseline({...localAppend,data:[{...shared,name:'different'},fresh]},remoteAppend,baselineAppend),false);
assert.equal(C.canAppendBaseline({...localAppend,decisionHistory:[{id:1}]},remoteAppend,baselineAppend),false);
assert.equal(C.canAppendBaseline(localAppend,{...remoteAppend,savedSearches:[{name:'keep'}]},baselineAppend),false);
assert.equal(C.canAppendBaseline(localAppend,remoteAppend,{data:[],state:{}}),false);
for(const v of ['業務委託','派遣','パート・アルバイト'])assert.equal(C.employmentPolicy(v),'▲▲');
for(const v of ['正社員','契約社員'])assert.equal(C.employmentPolicy(v),'');
assert.equal(C.employmentPolicy('契約社員または業務委託'),'未分類');
assert.equal(C.lifeGrade('生活判定 D：給与非公開'),'D');
assert.equal(C.lifeGrade('生活C〜A：給与幅'),'C〜A');
assert.equal(C.lifeGrade('生活費22.5万円'),'');
console.log('16 additional safe baseline and research display assertions passed');

const public729=Array.from({length:729},(_,i)=>({id:i+1,name:'public '+(i+1),job:'latest'}));
const snapshot=rows=>({version:2,data:rows,state:Object.fromEntries(rows.map(r=>[r.id,{...neutral,memo:''}])),savedSearches:[],decisionHistory:[]});
for(const n of [622,700]){const old=snapshot(public729.slice(0,n));old.state[1].memo='keep';const p=C.mergeSnapshots(old,snapshot(public729),public729,neutral);assert.equal(p.payload.data.length,729);assert.equal(p.payload.state[1].memo,'keep')}
const left=snapshot(public729),right=snapshot([...public729.slice(0,631),{id:9000,name:'private extra'}]);
for(let i=1;i<=37;i++){left.state[i]={...neutral,rating:'△',memo:'local '+i};right.state[i]={...neutral,rating:'▲',memo:'cloud '+i}}
for(let i=0;i<180;i++)right.data[i]={...right.data[i],job:'old'};
const merged=C.mergeSnapshots(left,right,public729,neutral);
assert.equal(merged.stats.total,730);assert.equal(merged.stats.localOnly,98);assert.equal(merged.stats.remoteOnly,1);assert.equal(merged.stats.rowDiff,180);assert.equal(merged.stats.stateDiff,37);assert.equal(merged.stats.discardedRows,0);
assert.equal(merged.payload.state[1].rating,'△');assert(merged.payload.state[1].memo.includes('local 1')&&merged.payload.state[1].memo.includes('cloud 1'));
assert.equal(merged.payload.data[0].job,'latest');assert(merged.payload.data.some(r=>r.id===9000));
assert.equal(C.mergeSnapshots(left,right,public729,neutral,'remote').payload.state[1].rating,'▲');
const pair=C.backupPair(left,right);assert.deepEqual(JSON.parse(pair.local),left);assert.deepEqual(JSON.parse(pair.remote),right);
const collision=snapshot([{id:1,name:'private collision'}]);const col=C.mergeSnapshots(left,collision,public729,neutral);assert.equal(col.payload.data.length,730);assert(col.payload.data.some(r=>r.name==='private collision'&&r.id>729));
console.log('Safe merge synthetic 622/700/729, 37 judgment differences, 180 row differences, cloud-only row and exact backups passed');


const neutralCatalog=[{id:1,name:'public A'},{id:2,name:'public B'},{id:3,name:'public C'},{id:4,name:'public D'}];
const full=snapshot([...neutralCatalog,{id:9001,name:'private E'}]);full.state[2]={...neutral,memo:'private memo'};full.data[2]={id:3,name:'edited public C'};
const sparse=C.compactCatalog(full,neutralCatalog,neutral);
assert.deepEqual(sparse.catalogOmitted,[1,4]);
assert.deepEqual(sparse.data.map(r=>r.id),[2,3,9001]);
assert.deepEqual(C.expandCatalog(sparse,neutralCatalog,neutral),full);
assert.deepEqual(C.expandCatalog(full,neutralCatalog,neutral),full);
assert.throws(()=>C.expandCatalog({...sparse,catalogOmitted:[2]},neutralCatalog,neutral));
assert.equal(C.expandCatalog(sparse,neutralCatalog.map(r=>r.id===1?{...r,name:'updated A'}:r),neutral).data[0].name,'updated A');
console.log('Sparse catalog compatibility: neutral rows only, private/edited rows and state preserved, v2 legacy unchanged.');
