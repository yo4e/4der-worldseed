// CLI for the loopback service. Never take the connection URL in argv.
import { request } from 'node:http';

const mode = process.argv[2] ?? 'state';
const endpoint = process.env.WORLDSEED_URL?.match(/^http:\/\/127\.0\.0\.1:([1-9][0-9]{0,4})\/#partner=([A-Za-z0-9_-]{43})$/);
async function read(stream, maxSize) {
  const chunks = [];
  let length = 0;
  for await (const chunk of stream) {
    length += chunk.length;
    if (length > maxSize) throw Error('size');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

function send(port, token, body) {
  return new Promise((resolve,reject) => {
    const headers = {Authorization:'Bearer '+token};
    if (body) {
      headers['Content-Type'] = 'application/json';
      headers['Content-Length'] = body.length;
    }
    const req = request({
      hostname:'127.0.0.1', port, agent:false, path:'/'+mode,
      method:body ? 'POST' : 'GET', headers
    }, res => {
      // A state can contain previously accepted operations and four workshops.
      read(res, 256*1024).then(bytes=>resolve({status:res.statusCode,bytes}),reject);
    });
    req.on('error', reject);
    req.setTimeout(15000, () => req.destroy(Error('timeout')));
    req.end(body);
  });
}

if (process.argv.length > 3 || !['state','apply'].includes(mode)) {
  console.error('node partner-client.mjs [state|apply]');
  process.exitCode = 1;
} else if (!endpoint || Number(endpoint[1]) > 65535) {
  console.error('WORLDSEED_URL に起動時のローカル接続用 URL を設定してください。');
  process.exitCode = 1;
} else {
  try {
    const body = mode === 'apply' ? await read(process.stdin,128*1024) : undefined;
    const {status,bytes} = await send(Number(endpoint[1]),endpoint[2],body);
    if (status === 200) {
      const data = JSON.parse(bytes.toString('utf8'));
      const state = JSON.stringify({format:data.format, revision:data.revision, recipe:data.recipe,
        ops:data.ops, crafts:data.crafts});
      if (state.includes(endpoint[2])) throw Error('invalid state');
      console.log(state);
    } else {
      const message = status === 409 ? '版が変わりました。state で最新の島を確認してください。' :
        status === 401 ? '接続用 URL を確認してください。' : '送信した変更を確認してください。';
      console.error('HTTP '+status+'  '+message);
      process.exitCode = status === 409 ? 2 : 1;
    }
  } catch {
    console.error('接続または送信に失敗しました。サーバーの起動と JSON のサイズを確認してください。');
    process.exitCode = 1;
  }
}
