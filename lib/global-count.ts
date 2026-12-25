/**
 * 全球计数：Supabase PostgREST RPC + 同源 /cdn-cgi/trace 国家码。
 * 逻辑从原 index.html 迁移：30s 批量上报（上限 800）、popcat 式 bot 判定、失败指数退避。
 */

import {
  ACC_KEY,
  BOT_KEY,
  LOC_KEY,
  TICK,
  clampPops,
  nextBotState,
  nextRetryDelay,
  normalizeCountry,
  parseTraceLoc,
  takeBatch,
} from "./logic";
import { readStore, writeStore } from "./storage";

export interface LeaderboardEntry {
  country: string;
  pops: number;
  rank?: number;
}

export interface LeaderboardData {
  total?: number;
  top?: LeaderboardEntry[];
  me?: (LeaderboardEntry & { rank: number }) | null;
}

export interface GlobalDeps {
  url: string;
  key: string;
  fetchImpl?: typeof fetch;
  onTotal?: (total: number) => void;
}

export interface GlobalCounter {
  enabled: boolean;
  click(): void;
  reset(): void;
  getLoc(): Promise<string>;
  leaderboard(): Promise<LeaderboardData>;
  destroy(): void;
}

function rpcCall<T>(fetchImpl: typeof fetch, base: string, key: string, name: string, body: unknown): Promise<T> {
  return fetchImpl(`${base}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: {
      apikey: key,
      Authorization: "Bearer " + key,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body ?? {}),
  }).then((r) => {
    if (!r.ok) throw new Error("rpc " + r.status);
    return r.json() as Promise<T>;
  });
}

export function createGlobalCounter(deps: GlobalDeps): GlobalCounter {
  const url = deps.url.trim().replace(/\/+$/, "");
  const key = deps.key.trim();
  const enabled = !!(url && key);
  const fetchImpl = deps.fetchImpl ?? fetch.bind(globalThis);

  let acc = Math.max(0, parseInt(readStore(ACC_KEY, "0"), 10) || 0);
  let bot = readStore(BOT_KEY, "0") === "1";
  let loc = readStore(LOC_KEY, "");
  let locPending: Promise<string> | null = null;
  let seqMax = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let retryDelay = TICK;
  let reporting = false;
  let started = false;

  function getLoc(): Promise<string> {
    if (loc) return Promise.resolve(loc);
    if (locPending) return locPending;
    locPending = fetchImpl("/cdn-cgi/trace")
      .then((r) => {
        if (!r.ok) throw new Error("trace");
        return r.text();
      })
      .then((t) => {
        loc = parseTraceLoc(t);
      })
      .catch(() => {
        loc = "XX";
      })
      .then(() => {
        writeStore(LOC_KEY, loc);
        locPending = null;
        return loc;
      });
    return locPending;
  }

  function reportTotal(t: unknown) {
    const n = Number(t);
    if (deps.onTotal && Number.isFinite(n)) deps.onTotal(n);
  }

  function schedule(delay: number) {
    if (timer) clearTimeout(timer);
    timer = setTimeout(tick, delay);
  }

  async function tick() {
    timer = null;
    if (!enabled || bot) return;
    if (!reporting && acc > 0) {
      reporting = true;
      const [n, rest] = takeBatch(acc);
      acc = rest;
      writeStore(ACC_KEY, String(acc));
      try {
        const res = await rpcCall<{ total?: number }>(fetchImpl, url, key, "gugu_pop", {
          p_pops: clampPops(n),
          p_country: await getLoc(),
        });
        reportTotal(res && res.total);
        retryDelay = TICK;
        const st = nextBotState(n, seqMax);
        seqMax = st.seqMax;
        if (st.bot) {
          bot = true;
          writeStore(BOT_KEY, "1");
          reporting = false;
          return;
        }
        reporting = false;
        schedule(acc > 0 ? 0 : TICK);
        return;
      } catch {
        acc += n;
        writeStore(ACC_KEY, String(acc));
        reporting = false;
        schedule(retryDelay);
        retryDelay = nextRetryDelay(retryDelay);
        return;
      }
    }
    schedule(TICK);
  }

  function click() {
    if (!enabled || bot) return;
    acc++;
    writeStore(ACC_KEY, String(acc));
    if (!started) {
      started = true;
      schedule(0);
    }
  }

  function reset() {
    if (timer) clearTimeout(timer);
    timer = null;
    acc = 0;
    seqMax = 0;
    bot = false;
    started = false;
    reporting = false;
    retryDelay = TICK;
    writeStore(ACC_KEY, "0");
    writeStore(BOT_KEY, "0");
  }

  if (enabled && !bot && acc > 0) {
    started = true;
    schedule(0);
  }

  return {
    enabled,
    click,
    reset,
    getLoc: () => getLoc().then((l) => normalizeCountry(l)),
    leaderboard: async () => {
      const country = await getLoc();
      return rpcCall<LeaderboardData>(fetchImpl, url, key, "gugu_leaderboard", { p_country: normalizeCountry(country) });
    },
    destroy: () => {
      if (timer) clearTimeout(timer);
      timer = null;
    },
  };
}
