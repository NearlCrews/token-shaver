import { AsyncCache } from './cache.mjs';

const cache = new AsyncCache();

export async function loadUser(userId, fetchUser) {
  return cache.getOrLoad('user:' + userId, () => fetchUser(userId));
}

export function clearUsers() {
  cache.clear();
}
