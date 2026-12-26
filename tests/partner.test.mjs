import assert from 'node:assert/strict';
import { test } from 'node:test';
import { request } from 'node:http';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { startPartner } from '../partner.mjs';
import { blank, observe } from '../lib/world.mjs';

// Every test uses its own loopback server and credentials. No URL in diagnostics.
async function session(t) {
  const app = await startPartner();
  t.after(app.close);
  const url = new URL(app.url);
  const token = url.hash.slice('#partner='.length);
  assert.ok(url.hostname==='127.0.0.1' && token.length===43 && url.search==='');
  function call(path, {patch,auth=true,headers={},method,raw}={}) {
    return new Promise((resolve,reject)=>{
      const body = raw ?? JSON.stringify(patch);
      const req = request({
        hostname:'127.0.0.1',port:url.port,path,agent:false,
        method:method ?? (body===undefined ? 'GET' : 'POST'),
        headers:{
          ...(auth ? {Authorization:'Bearer '+token} : {}),
          ...(body===undefined ? {} : {'Content-Type':'application/json'}),
          ...headers
        }
      }, res=>{
        const chunks = [];
        res.on('data', c=>chunks.push(c));
        res.on('end',()=>{
          const text = Buffer.concat(chunks).toString('utf8');
          if (text.includes(token)) return reject(Error('credential in response'));
          resolve({status:res.statusCode,headers:res.headers,text,json:()=>JSON.parse(text)});
        });
        res.on('error',reject);
      });
      req.on('error',reject);
      req.end(body);
    });
  }
  async function cli(mode, input='') {
    const file = fileURLToPath(new URL('../partner-client.mjs',import.meta.url));
    const p = spawn(process.execPath,[file,mode],{env:{WORLDSEED_URL:app.url}});
    let out='', err='';
    p.stdout.on('data',b=>{out+=b});
    p.stderr.on('data',b=>{err+=b});
    p.stdin.end(input);
    const [code] = await once(p,'close');
    assert.ok(!out.includes(token) && !err.includes(token));
    return {code,out,err};
  }
  return {origin:url.origin, call, cli};
}

test('Partner · public files match the app, local code and repository metadata stay private',async t=>{
  const {call} = await session(t);
  for (const path of ['/','/index.html','/ui/render.mjs','/lib/world.mjs',
    '/vendor/petite/birch-form.mjs','/assets/seed.svg']) {
    const file = await call(path,{auth:false});
    assert.equal(file.status,200);
    const name = path==='/' ? 'index.html' : path.slice(1);
    assert.equal(file.text,readFileSync(new URL('../'+name,import.meta.url),'utf8'));
    assert.equal(file.headers['referrer-policy'],'no-referrer');
  }
  for (const path of ['/.git/config','/partner.mjs','/tests/partner.test.mjs','/lib/../partner.mjs',
    '/ui/%2e%2e/partner.mjs','/lib/.env','/vendor/','/PARTNER.md']) {
    assert.equal((await call(path,{auth:false})).status,404);
  }
});

test('Partner · local origin, authorization, method, media type and size are checked before applying',async t=>{
  const {origin,call} = await session(t);
  const patch = {base:0,set:{season:'winter'}};
  assert.equal((await call('/state',{auth:false})).status,401);
  assert.equal((await call('/apply',{patch,auth:false})).status,401);
  assert.equal((await call('/apply',{patch,headers:{Authorization:'Bearer unknown'}})).status,401);
  assert.equal((await call('/state',{headers:{Host:'example.invalid'}})).status,403);
  assert.equal((await call('/apply',{patch,headers:{Origin:'https://example.invalid'}})).status,403);
  assert.equal((await call('/apply',{patch,headers:{Origin:'null'}})).status,403);
  assert.equal((await call('/apply')).status,405);
  assert.equal((await call('/apply',{patch,headers:{'Content-Type':'text/plain'}})).status,415);
  assert.equal((await call('/apply',{raw:'{'})).status,400);
  assert.equal((await call('/apply',{raw:' '.repeat(128*1024+1)})).status,413);
  const state = await call('/state',{headers:{Origin:origin}});
  assert.equal(state.headers['cache-control'],'no-store');
  assert.equal(state.headers['access-control-allow-origin'],undefined);
  assert.deepEqual(state.json(),observe(blank()));
});

test('Partner · failed materialization rolls back the entire change and no notes cross the boundary',async t=>{
  const {origin,call} = await session(t);
  const bad = {base:0,set:{season:'autumn'},ops:[{op:'remove',path:'missing/building'}]};
  const res = await call('/apply',{patch:bad});
  assert.equal(res.status,400);
  assert.equal(res.text.includes('missing/building'),false);
  const books = {base:0,set:{hour:15},notes:[{text:'local only'}]};
  assert.equal((await call('/apply',{patch:books})).status,400);
  assert.deepEqual((await call('/state')).json(),observe(blank()));
  const patch = {base:0,set:{form:'cape',season:'spring',landmark:'beacon'},
    ops:[{op:'add',path:'',code:'edit village/west/door tint #ed654c'}]};
  const changed = await call('/apply',{patch,headers:{Origin:origin}});
  assert.equal(changed.status,200);
  const state = changed.json();
  assert.deepEqual(state,{...observe(blank(patch.set)),revision:1,ops:patch.ops});
  assert.deepEqual((await call('/state')).json(),state);
  assert.equal((await call('/apply',{patch})).status,409);
  assert.deepEqual((await call('/state')).json(),state);
  const cleared = await call('/apply',{patch:{base:1,clearOps:true}});
  assert.deepEqual(cleared.json(),{...observe(blank(patch.set)),revision:2});
});

test('Partner · concurrent edits based on the same version permit one commit',async t=>{
  const {call} = await session(t);
  const results = await Promise.all([8,13,21].map(hour=>call('/apply',{patch:{base:0,set:{hour}}})));
  assert.deepEqual(results.map(r=>r.status).sort(),[200,409,409]);
  const state=(await call('/state')).json();
  assert.equal(state.revision,1);
  assert.deepEqual(state,results.find(r=>r.status===200).json());
});

test('Partner · the CLI reads stdin, reports conflicts and keeps separate sessions isolated',async t=>{
  const {cli,call} = await session(t);
  const other = await session(t);
  const info = await cli('state');
  assert.equal(info.code,0);
  assert.deepEqual(JSON.parse(info.out),observe(blank()));
  const change = JSON.stringify({base:0,set:{hour:8}});
  const ok = await cli('apply',change);
  assert.equal(ok.code,0);
  assert.equal(JSON.parse(ok.out).recipe.hour,8);
  assert.deepEqual(JSON.parse(ok.out),(await call('/state')).json());
  const stale = await cli('apply',change);
  assert.equal(stale.code,2);
  assert.ok(stale.err.includes('409'));
  assert.deepEqual((await other.call('/state')).json(),observe(blank()));
});

test('Partner · crafts update one site at a time, including deletion and rollback',async t=>{
  const {cli,call} = await session(t);
  const garden='orb sunfruit #e66a22 .5 .5 .5';
  const hill='orb moonstone #5688da .7 1 .7';
  const send=async patch=>call('/apply',{patch});
  const first=await cli('apply',JSON.stringify({base:0,crafts:{garden}}));
  assert.equal(first.code,0);
  assert.deepEqual(JSON.parse(first.out).crafts,{garden});
  const add=await send({base:1,crafts:{hill}});
  assert.equal(add.status,200);
  assert.deepEqual(add.json().crafts,{garden,hill});
  assert.deepEqual(JSON.parse((await cli('state')).out),add.json());
  for (const crafts of [
    {garden:null, hill:'unknown shape'},
    {village:'花'.repeat(2667)},
    {port:42}, {other:hill}
  ]) {
    const invalid=await send({base:2,set:{hour:16},crafts});
    assert.equal(invalid.status,400);
    assert.deepEqual((await call('/state')).json(),add.json());
  }
  const del=await send({base:2,crafts:{hill:null}});
  assert.equal(del.status,200);
  assert.deepEqual(del.json().crafts,{garden});
  assert.equal(del.json().revision,3);
});

test('static entry point serves the app with no Partner session or API', async t => {
  const app=await startPartner({staticOnly:true});
  t.after(app.close);
  assert.equal(new URL(app.url).hash,'');
  assert.equal((await fetch(app.url)).status,200);
  assert.equal((await fetch(app.url+'ui/app.mjs')).status,200);
  for(const path of ['state','apply','tests/world.test.mjs','.git/config','partner.mjs']){
    assert.equal((await fetch(app.url+path)).status,404);
  }
});

test('Partner · hold onto a drawn island across external edits and reject malformed strokes',async t=>{
  const {cli,call}=await session(t);
  const ink=[[27,-34],[4,-32],[-15,-22],[-24,-10],[-27,1],[-23,15],[-12,26],[5,32],[24,34]];
  const out=await cli('apply',JSON.stringify({base:0,set:{form:'sketch',ink}}));
  assert.equal(out.code,0);
  assert.deepEqual(JSON.parse(out.out).recipe.ink,ink);
  const patch={base:1,set:{form:'sketch',ink:[[5,5],[5,5]]}};
  assert.equal((await call('/apply',{patch})).status,400);
  const next=await call('/apply',{patch:{base:1,set:{season:'winter'}}});
  assert.equal(next.status,200);
  assert.deepEqual(next.json().recipe.ink,ink);
  const scene=await call('/apply',{patch:{base:2,set:{form:'ridge'}}});
  assert.equal(scene.status,200);
  assert.ok(!Object.hasOwn(scene.json().recipe,'ink'));
});
