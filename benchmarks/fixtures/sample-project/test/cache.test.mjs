import assert from 'node:assert/strict';
import test from 'node:test';
import { AsyncCache } from '../src/cache.mjs';

test('caches a loaded value', async () => {
  const cache = new AsyncCache();
  let calls = 0;
  const load = async () => {
    calls += 1;
    return 'value';
  };

  assert.equal(await cache.getOrLoad('key', load), 'value');
  assert.equal(await cache.getOrLoad('key', load), 'value');
  assert.equal(calls, 1);
});

test('clear removes cached values', async () => {
  const cache = new AsyncCache();
  let value = 1;
  assert.equal(await cache.getOrLoad('key', async () => value), 1);
  cache.clear();
  value = 2;
  assert.equal(await cache.getOrLoad('key', async () => value), 2);
});
