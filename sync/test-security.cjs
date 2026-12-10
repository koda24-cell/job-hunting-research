const assert=require('node:assert/strict'),fs=require('node:fs');
const read=p=>fs.readFileSync(p,'utf8');
const html=read('site/index.html'),reset=read('site/reset-password.html'),app=read('site/app.js'),sync=read('site/sync.js'),resetJs=read('site/reset-password.js');
for(const h of [html,reset]){
 assert.match(h,/Content-Security-Policy/);
 assert.match(h,/default-src 'none'/);
 assert.match(h,/object-src 'none'/);
 assert.match(h,/form-action 'none'/);
 assert.doesNotMatch(h,/<script(?:\s[^>]*)?>\s*[^<\s]/i);
 assert.match(h,/name="referrer" content="no-referrer"/);
}
const scriptIndex=name=>html.indexOf('src="./'+name+'.js');
for(const name of ['profile-storage','sync-core','app','sync'])assert(scriptIndex(name)>=0);
assert(scriptIndex('sync-core')<scriptIndex('app'));
assert(scriptIndex('app')<scriptIndex('sync'));
assert(!fs.existsSync('site/private-initial-data.json'));
const states=JSON.parse(app.match(/const initialState=(\{[\s\S]*?\});/)[1]);
const rows=JSON.parse(app.match(/const seed=(\[[\s\S]*?\]);/)[1]);
assert(rows.length>=222);
// Research updates may append new public rows; activateProfile supplies a neutral state for every row.
assert.equal(new Set(rows.map(r=>r.id)).size,rows.length);
assert(Object.keys(states).every(id=>rows.some(r=>String(r.id)===id)));
assert.match(app,/state:Object\.fromEntries\(seed\.map\(r=>\[r\.id,cleanState\(\{\}\)\]\)\)/);
assert(Object.values(states).every(s=>s.rating==='未記入'&&s.decision==='未判断'&&s.progress==='未応募'&&!s.memo&&!s.appliedDate));
assert(rows.every(x=>x.employment!=='応募済み'));
assert.match(app,/JobSyncCore\.validateImport/);
assert.match(app,/profileRecoveryKey/);
assert.match(app,/profileLocked/);
assert.match(app,/importEpoch!==profileEpoch/);
assert.match(sync,/job_sync_save_scoped/);
assert.match(sync,/p_owner:expected.id/);
assert.match(sync,/job_sync_access/);
assert.match(sync,/\.eq\('user_id',expected.id\)/);
assert(scriptIndex('profile-storage')<scriptIndex('app'));
assert.match(html,/<dialog id="careerIntro"/);
assert.match(html,/id="atlasGuest" class="atlas-guest" disabled/);
assert.match(sync,/introGuest\.disabled=switching\|\|!!owner/);
assert.match(html,/id="atlasHome"/);
assert.match(sync,/if\(atlasView!=='jobs'\)\{intro\.classList\.add\('atlas-first-opening'\);intro\.showModal\(\);\}/);
assert.match(html,/class="atlas-ripple-layer" aria-hidden="true"/);
assert.match(sync,/for\(let i=0;i<8;i\+\+\)/);
assert.match(sync,/atlasMotion\?\.matches/);
assert.match(sync,/if\(owner&&!switching&&!atlasMoving&&atlasView===null&&intro\.open\)enterAtlasJobs\(\)/);
assert.match(html,/<dialog id="atlasCurtain"/);
assert.match(html,/@keyframes atlas-cover\{from\{transform:translate3d/);
assert.doesNotMatch(html,/@keyframes atlas-(?:cover|uncover)[^\n]*clip-path/);
assert.match(sync,/atlasCurtain\.dataset\.phase=\x27hold\x27/);
assert.match(sync,/prefers-reduced-motion: reduce/);
assert.match(sync,/if\(atlasMoving\|\|switching\)return/);
assert.match(sync,/window\.history\.replaceState\(window\.history\.state,'',url\.href\)/);
assert.match(resetJs,/params.get\('type'\)==='invite'/);
assert.match(sync,/job_sync_archive/);
for(const code of [app,sync,resetJs])assert.doesNotMatch(code,/\b(?:eval\s*\(|new Function\s*\(|document\.write\s*\(|insertAdjacentHTML\s*\(|innerHTML\s*=)/);
const config=JSON.parse(read('site/sync-config.json'));
assert.deepEqual(Object.keys(config).sort(),['publishableKey','url']);
assert.match(config.publishableKey,/^sb_publishable_/);
assert.match(config.url,/^https:\/\/[a-z0-9-]+\.supabase\.co$/);
console.log('Static site security checks passed');

for(const code of [sync,resetJs]){
 assert(code.includes('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/dist/umd/supabase.js'));
 assert(code.includes("integrity='sha384-52qrr4g2otI6DO3GY9aVkrMvpcIQmZsUFXzMF3SqV/x7cWDxfdXmNBaNj1lio1MV'"));
 assert(code.includes("crossOrigin='anonymous'"));
}
for(const h of [html,reset])assert(h.includes('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/dist/umd/supabase.js'));
console.log('Runtime SDK SRI pin verified in both loaders');
