const { test, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const source = ts.transpileModule(fs.readFileSync('app/api/contact/route.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
function handler(fetch = () => { throw new Error('Unexpected provider request'); }, env = {}) {
  const exports = {};
  vm.runInNewContext(source, { exports, Response, TextDecoder, Uint8Array, URL, AbortSignal,
    fetch, process: { env: { CONTACT_EMAIL_ENABLED: 'true', RESEND_API_KEY: 'test-secret',
      CONTACT_FROM_EMAIL: 'Portfolio <contact@example.com>', ...env } } });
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
    assert.equal(url, 'https://api.resend.com/emails');
    assert.equal(init.headers.Authorization, 'Bearer test-secret');
    const email = JSON.parse(init.body);
    assert.deepEqual(email.to, ['anuragpaul2006@gmail.com']);
    assert.equal(email.reply_to, valid.email);
    assert.match(email.text, /Visitor/);
    assert.match(email.text, /Hello from/);
    assert.equal(email.html, undefined);
    return Response.json({ id: 'receipt' });
  });
  const response = await post(request({ ...valid, to: 'attacker@example.com' }));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true });
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(calls, 1);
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
  for (const env of [{ CONTACT_EMAIL_ENABLED: 'false' }, { RESEND_API_KEY: '' }, { CONTACT_FROM_EMAIL: '' }]) {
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
