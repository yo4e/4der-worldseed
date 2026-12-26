// Optional, ephemeral loopback bridge. No browser notes, credentials or requests on disk.
import { createServer } from 'node:http';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { once } from 'node:events';
import { readFileSync, readdirSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { blank, observe, propose, materialize } from './lib/world.mjs';

const host = '127.0.0.1';
const root = fileURLToPath(new URL('.', import.meta.url));
const limit = 128 * 1024;
const types = new Map(Object.entries({
  '.html':'text/html; charset=utf-8', '.css':'text/css; charset=utf-8',
  '.mjs':'text/javascript; charset=utf-8', '.js':'text/javascript; charset=utf-8',
  '.ll':'text/plain; charset=utf-8', '.svg':'image/svg+xml', '.png':'image/png',
  '.webp':'image/webp', '.jpg':'image/jpeg', '.jpeg':'image/jpeg', '.woff2':'font/woff2'
}));

// Snapshot the app at launch. Request paths can select a key but are never
// used to read from disk. Skip symlinks, dotfiles and unrelated file types.
function publicFiles() {
  const files = new Map();
  const load = name => {
    const type = types.get(extname(name));
    if (type) files.set('/'+name, {type, body:readFileSync(join(root,name))});
  };
  function scan(dir) {
    for (const entry of readdirSync(join(root,dir), {withFileTypes:true})) {
      if (!/^[a-zA-Z0-9_-][a-zA-Z0-9_.-]*$/.test(entry.name)) continue;
      if (!dir) {
        if (entry.isFile() && entry.name === 'index.html') load(entry.name);
        if (entry.isDirectory() && ['ui','lib','vendor','assets'].includes(entry.name)) scan(entry.name);
      } else if (entry.isDirectory()) {
        scan(dir+'/'+entry.name);
      } else if (entry.isFile() && extname(entry.name) !== '.html') {
        load(dir+'/'+entry.name);
      }
    }
  }
  scan('');
  if (files.has('/index.html')) files.set('/',files.get('/index.html'));
  return files;
}

async function readPatch(req) {
  const chunks = [];
  let size = 0;
  if (Number(req.headers['content-length']) > limit) return undefined;
  for await (const chunk of req.iterator({destroyOnReturn:false})) {
    size += chunk.length;
    if (size > limit) return undefined;
    chunks.push(chunk);
  }
  return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks)));
}

export async function startPartner({staticOnly=false,port=0}={}) {
  const files = publicFiles();
  const token = randomBytes(32).toString('base64url');
  const expected = Buffer.from('Bearer '+token);
  let book = blank();
  const server = createServer({headersTimeout:5000, requestTimeout:10000}, async (req,res) => {
    res.setHeader('Cache-Control','no-store');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Cross-Origin-Resource-Policy','same-origin');
    res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
    const json = (code,value) => {
      res.writeHead(code,{'Content-Type':'application/json; charset=utf-8'});
      res.end(JSON.stringify(value));
    };
    const fail = (code,error) => {
      if (!req.complete) res.setHeader('Connection','close');
      json(code,{error});
    };
    const authority = host+':'+req.socket.localPort;
    if (req.headers.host !== authority ||
        (req.headers.origin !== undefined && req.headers.origin !== 'http://'+authority)) {
      return fail(403,'この接続元は利用できません');
    }
    const path = req.url.split('?',1)[0];
    if (staticOnly || (path !== '/state' && path !== '/apply')) {
      const file = files.get(path);
      if (!file) return fail(404,'ページがありません');
      if (req.method !== 'GET' && req.method !== 'HEAD') return fail(405,'GET または HEAD を使ってください');
      res.writeHead(200, {'Content-Type':file.type, 'Content-Length':file.body.length});
      return res.end(req.method === 'HEAD' ? undefined : file.body);
    }
    const auth = Buffer.from(req.headers.authorization ?? '');
    if (auth.length !== expected.length || !timingSafeEqual(auth,expected)) {
      return fail(401,'接続用 URL を確認してください');
    }
    if (req.url !== path) return fail(400,'API にクエリは使えません');
    if (path === '/state') {
      if (req.method !== 'GET') return fail(405,'GET を使ってください');
      return json(200,observe(book));
    }
    if (req.method !== 'POST') return fail(405,'POST を使ってください');
    if (req.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json') {
      return fail(415,'application/json を指定してください');
    }
    let patch;
    try {
      patch = await readPatch(req);
    } catch {
      return fail(400,'UTF-8 の JSON を確認してください');
    }
    if (patch === undefined) return fail(413,'送信できる上限は 128 KiB です');
    if (!Number.isSafeInteger(patch?.base) || patch.base < 0) return fail(400,'base に現在の版番号を指定してください');
    // No await between revision check and commit, including when requests race.
    if (patch.base !== book.revision) return fail(409,'版が変わりました。最新の島を確認してください');
    try {
      const proposal = propose(book,patch);
      materialize(proposal);
      book = proposal;
    } catch {
      return fail(400,'島の変更を適用できません。設定値と Little L の編集対象を確認してください');
    }
    return json(200,observe(book));
  });
  server.listen(port,host);
  await once(server,'listening');
  const url = 'http://'+host+':'+server.address().port+(staticOnly?'/':'/#partner='+token);
  const close = () => new Promise(resolve => {
    server.close(resolve);
    server.closeAllConnections();
  });
  return {url,close};
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try {
    const staticOnly=process.argv.includes('--static');
    const { url } = await startPartner({staticOnly,port:staticOnly?9634:0});
    console.log(staticOnly?'このコンピューターのブラウザで開いてください。':'このコンピューターのブラウザで開いてください。接続用 URL は共有しないでください。');
    console.log(url);
    console.log('Ctrl+C で終了します。');
  } catch {
    console.error('ローカル接続を開始できませんでした。');
    process.exitCode = 1;
  }
}
