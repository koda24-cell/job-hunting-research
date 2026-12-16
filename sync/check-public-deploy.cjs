// Read-only public deployment check: no login, cookies, keys, database, or personal data.
const fs=require('node:fs'),crypto=require('node:crypto');
const local=fs.readFileSync('site/app.js','utf8');
const parse=source=>JSON.parse(source.match(/const seed=(\[[^\n]+\]);/)[1]);
const expected=parse(local),hash=s=>crypto.createHash('sha256').update(s).digest('hex');
const sites=['https://career-board-jp.pages.dev/?view=jobs','https://koda24-cell.github.io/job-hunting-research/site/'];
async function get(url){const res=await fetch(url,{headers:{'cache-control':'no-cache'},signal:AbortSignal.timeout(20000)});if(!res.ok)throw Error('HTTP '+res.status+' '+url);return {body:await res.text(),status:res.status,etag:res.headers.get('etag'),cache:res.headers.get('cf-cache-status')||res.headers.get('x-cache'),url:res.url}}
(async()=>{let failed=false;for(const url of sites){try{
 const html=await get(url),match=html.body.match(/<script[^>]+src=["']([^"']*\/app\.js[^"']*)["']/i);
 if(!match)throw Error('app.js script reference not found');
 const actual=await get(new URL(match[1],html.url).href),rows=parse(actual.body);
 const ids=[722,726,728,729].map(id=>({id,name:rows.find(r=>r.id===id)?.name||null}));
 const equal=hash(actual.body)===hash(local),sameRows=JSON.stringify(rows)===JSON.stringify(expected);
 console.log(JSON.stringify({site:url,htmlHTTP:html.status,appURL:actual.url,appHTTP:actual.status,etag:actual.etag,cache:actual.cache,count:rows.length,ids,appSha256:hash(actual.body),expectedSha256:hash(local),sameRows,equal}));
 if(!equal||!sameRows)failed=true;
 }catch(e){failed=true;console.log(JSON.stringify({site:url,error:String(e.message||e)}))}}
 if(failed){console.log('::warning::Public deployment is stale or unreachable. No data or settings changed.');process.exitCode=1}else console.log('Both deployed app.js files match the repository bytes and all public rows.');
})().catch(e=>{console.error(e.message);process.exitCode=1});
