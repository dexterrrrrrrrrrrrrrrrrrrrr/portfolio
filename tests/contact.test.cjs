const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const source = ts.transpileModule(fs.readFileSync('app/api/contact/route.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
function handler(fetch = () => { throw new Error('Unexpected provider request'); }, env = {}, logs = [], counter = async () => Response.json({ result: [1, 0] })) {
  const exports = {};
  vm.runInNewContext(source, { exports, Response, TextDecoder, Uint8Array, URL, AbortSignal, crypto: require("node:crypto").webcrypto,
    console: { error: (...args) => logs.push(args) },
    fetch: (url, init) => new URL(url).hostname.endsWith(".upstash.io") ? counter(url, init) : fetch(url, init), process: { env: { CONTACT_EMAIL_ENABLED: 'true', BREVO_API_KEY: 'test-secret',
      CONTACT_FROM_EMAIL: 'contact@example.com', UPSTASH_REDIS_REST_URL: 'https://counter.upstash.io', UPSTASH_REDIS_REST_TOKEN: 'counter-secret', ...env } } });
  return exports.POST;
}
const valid = { name: 'Visitor', email: 'visitor@example.com', message: 'Hello from the contact form.' };
function request(body = valid, options = {}) {
  return new Request('https://portfolio.example/api/contact', {
    method: 'POST', headers: { origin: 'https://portfolio.example', 'content-type': 'application/json', ...options },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}
test('accepts email only after provider receipt; fixes recipient and Reply-To', async () => {
  let calls = 0;
  const post = handler(async (url, init) => {
    calls++;
    assert.equal(url, 'https://api.brevo.com/v3/smtp/email');
    assert.equal(init.headers['api-key'], 'test-secret');
    const email = JSON.parse(init.body);
    assert.deepEqual(email.to, [{ email: 'anuragpaul2006@gmail.com' }]);
    assert.equal(email.replyTo.email, valid.email);
    assert.match(email.textContent, /Visitor/);
    assert.match(email.textContent, /Hello from/);
    assert.equal(email.sender.email, 'contact@example.com');
    assert.equal(email.replyTo.name, valid.name);
    assert.match(email.htmlContent, /&lt;script&gt;/);
    assert.doesNotMatch(email.htmlContent, /<script>/);
    return Response.json({ messageId: 'receipt' });
  });
  const response = await post(request({ ...valid, message: valid.message + '<script>', to: 'attacker@example.com' }));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true });
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(calls, 1);
});
test('diagnostics expose only fixed error categories, never provider text or submitted data', async () => {
  const logs = [];
  const post = handler(async () => Response.json({ message: 'SMTP account is not yet activated test-secret visitor@example.com' }, { status: 403 }), {}, logs);
  assert.equal((await post(request())).status, 502);
  assert.equal(logs.length, 1);
  assert.equal(logs[0][1].reason, 'account_not_activated');
  assert.equal(logs[0][1].status, 403);
  assert.doesNotMatch(JSON.stringify(logs), /test-secret|visitor@example.com|Hello from/);
});
test('uses the production Vercel Marketplace counter credentials', async () => {
  let reservations = 0;
  const post = handler(async () => Response.json({ messageId: 'receipt' }), {
    UPSTASH_REDIS_REST_URL: '', UPSTASH_REDIS_REST_TOKEN: '',
    KV_REST_API_URL: 'https://marketplace.upstash.io', KV_REST_API_TOKEN: 'marketplace-secret',
  }, [], async (url, init) => {
    reservations++;
    assert.equal(String(url), 'https://marketplace.upstash.io/');
    assert.equal(init.headers.Authorization, 'Bearer marketplace-secret');
    return Response.json({ result: [1, 0] });
  });
  assert.equal((await post(request())).status, 200);
  assert.equal(reservations, 1);
});
test('rejects invalid input without contacting provider', async () => {
  for (const input of [null, [], {}, { ...valid, name: '  ' }, { ...valid, name: 'Injected\r\nHeader' },
    { ...valid, email: 'bad' }, { ...valid, email: 'x@example.com\r\nBcc:a@b.com' },
    { ...valid, message: ' ' }, { ...valid, message: 'x'.repeat(5001) }, { ...valid, website: 'bot' }]) {
    assert.equal((await handler()(request(input))).status, 400);
  }
  assert.equal((await handler()(request('{broken'))).status, 400);
  assert.equal((await handler()(request('x'.repeat(17000)))).status, 413);
});
test('rejects cross-origin and wrong content type', async () => {
  assert.equal((await handler()(request(valid, { origin: 'https://attacker.example' }))).status, 403);
  assert.equal((await handler()(request(valid, { 'content-type': 'text/plain' }))).status, 415);
});
test('fails closed when disabled or missing credentials', async () => {
  for (const env of [{ CONTACT_EMAIL_ENABLED: 'false' }, { BREVO_API_KEY: '' }, { CONTACT_FROM_EMAIL: '' }]) {
    assert.equal((await handler(undefined, env)(request())).status, 503);
  }
});
test('quota errors stop sending, do not retry, and reveal no provider secrets', async () => {
  let calls = 0;
  const post = handler(async () => { calls++; return Response.json({ message: 'test-secret' }, { status: 429 }); });
  const response = await post(request());
  assert.equal(response.status, 429);
  assert.match(await response.text(), /sending limit/);
  assert.equal(calls, 1);
});
test('provider errors, bad receipts and network failures do not report success', async () => {
  for (const provider of [async () => Response.json({ message: 'test-secret' }, { status: 403 }),
    async () => Response.json({}), async () => { throw new Error('test-secret'); }]) {
    const response = await handler(provider)(request());
    assert.equal(response.status, 502);
    assert.doesNotMatch(await response.text(), /test-secret/);
  }
});
test('blocks the 301st reservation across independent handlers and aliases', async () => {
  let reserved = 0;
  let providerCalls = 0;
  const members = new Set();
  const counter = async (url, init) => {
    assert.equal(init.headers.Authorization, 'Bearer counter-secret');
    assert.equal(init.cache, 'no-store');
    const [command, script, keyCount, key, member] = JSON.parse(init.body);
    assert.equal(command, 'EVAL');
    assert.match(script, /count >= 300/);
    assert.equal(keyCount, 1);
    assert.equal(key, 'portfolio:contact:send-reservations:v1');
    assert.equal(members.has(member), false);
    members.add(member);
    return Response.json({ result: reserved < 300 ? (++reserved, [1, 0]) : [0, 120] });
  };
  const provider = async () => { providerCalls++; return Response.json({ messageId: 'receipt' }); };
  const responses = await Promise.all(Array.from({ length: 325 }, (_, index) => {
    const origin = index % 2 ? 'https://portfolio.example' : 'https://alias.example';
    return handler(provider, {}, [], counter)(new Request(origin + '/api/contact', {
      method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify(valid),
    }));
  }));
  assert.equal(providerCalls, 300);
  assert.equal(responses.filter(r => r.status === 200).length, 300);
  const blocked = responses.filter(r => r.status === 429);
  assert.equal(blocked.length, 25);
  assert.equal(blocked[0].headers.get('retry-after'), '120');
});
test('missing, failed or malformed counter fails closed without sending', async () => {
  const unavailable = [async () => { throw new Error('counter-secret'); },
    async () => Response.json({ error: 'counter-secret' }, { status: 500 }),
    async () => Response.json({ result: null }), async () => Response.json({ result: [2, 0] }),
    async () => Response.json({ result: [1, 0], error: 'counter-secret' })];
  for (const counter of unavailable) {
    const response = await handler(undefined, {}, [], counter)(request());
    assert.equal(response.status, 503);
    assert.doesNotMatch(await response.text(), /counter-secret/);
  }
  for (const env of [{ UPSTASH_REDIS_REST_URL: '' }, { UPSTASH_REDIS_REST_TOKEN: '' }]) {
    assert.equal((await handler(undefined, env)(request())).status, 503);
  }
});
