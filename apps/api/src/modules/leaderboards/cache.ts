/**
 * A tiny in-memory cache: each entry lives `ttlMs`, and when it's full the least recently used entry
 * is dropped. A JavaScript Map remembers insertion order, so "move to the end on read" makes it LRU.
 * One per server process; fine for a single instance (swap for Redis if the API ever runs on several).
 */
export class TtlLru<V> {
  private map = new Map<string, { value: V; expires: number }>();
  constructor(
    private max = 500,
    private ttlMs = 60_000,
  ) {}

  get(key: string, now = Date.now()): V | undefined {
    const hit = this.map.get(key);
    if (!hit) return undefined;
    this.map.delete(key);
    if (hit.expires <= now) return undefined;
    this.map.set(key, hit);
    return hit.value;
  }

  set(key: string, value: V, now = Date.now()) {
    this.map.delete(key);
    this.map.set(key, { value, expires: now + this.ttlMs });
    while (this.map.size > this.max) this.map.delete(this.map.keys().next().value!);
  }

  clear() {
    this.map.clear();
  }
}
