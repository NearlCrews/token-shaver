export class AsyncCache {
  #values = new Map();

  async getOrLoad(key, load) {
    if (this.#values.has(key)) {
      return this.#values.get(key);
    }
    const value = await load();
    this.#values.set(key, value);
    return value;
  }

  clear() {
    this.#values.clear();
  }
}
