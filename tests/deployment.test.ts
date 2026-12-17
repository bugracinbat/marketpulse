import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';

function start(env: NodeJS.ProcessEnv) {
  return spawnSync(process.execPath, ['server/index.ts'], {
    env: { ...process.env, DATABASE_URL: '', REDIS_URL: '', AUTH_MODE: 'demo',
      HOST: '127.0.0.1', PORT: '4174', ALLOW_INSECURE_DEMO_BIND: '', ...env },
    encoding: 'utf8', timeout: 5000,
  });
}
test('deployment rejects unsafe demo binding and invalid listener configuration', () => {
  for (const [env, message] of [
    [{ HOST: '0.0.0.0' }, /Non-loopback demo binding/],
    [{ HOST: 'invalid' }, /HOST must be/],
    [{ PORT: '65536' }, /PORT must be/],
  ] as const) {
    const result = start(env);
    assert.equal(result.status, 1);
    assert.match(result.stderr, message);
  }
});
test('protected external listeners require an explicit public origin', () => {
  const result = start({
    HOST: '0.0.0.0', AUTH_MODE: 'required', AUTH_ORIGIN: '',
    AUTH_SESSION_SECRET: 's'.repeat(32), AUTH_VIEWER_KEY: 'v'.repeat(24),
    AUTH_BIDDER_KEY: 'b'.repeat(24), AUTH_OPERATOR_KEY: 'o'.repeat(24),
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /requires AUTH_ORIGIN/);
});
