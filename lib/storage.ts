/**
 * localStorage 封装：不可用（隐私模式、配额异常、SSR）时退回内存 Map。
 */

const mem = new Map<string, string>();

export function readStore(key: string, fallback: string): string {
  if (typeof window === "undefined") {
    return mem.has(key) ? mem.get(key)! : fallback;
  }
  try {
    const v = window.localStorage.getItem(key);
    return v === null ? fallback : v;
  } catch {
    return mem.has(key) ? mem.get(key)! : fallback;
  }
}

export function writeStore(key: string, value: string): void {
  mem.set(key, value);
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // 配额/禁用时仅保留内存值
  }
}
