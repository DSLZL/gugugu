/**
 * 纯逻辑模块：从原 index.html 抽出的计数器/彩蛋/全球上报相关纯函数，便于 bun test 单测。
 */

export const COUNTER_KEY = "gugu.count";
export const MUTED_KEY = "gugu.muted";
export const ACC_KEY = "gugu.acc";
export const BOT_KEY = "gugu.bot";
export const LOC_KEY = "gugu.loc";

export const BATCH = 800;
export const TICK = 30000;
export const SEQ_LIMIT = 10;
export const RETRY_MAX = 300000;

export const MILESTONES = ["咕不停", "咕王", "咕到天亮", "咕咕永动机"];
export const POP_WORDS = ["咕", "咕！", "咕咕", "咕咕咕"];
export const FIRST_MILESTONE = "就这？";

/** 夹紧上报数量到 1..800，非法输入按 1 处理。 */
export function clampPops(n: unknown): number {
  const v = Number(n);
  if (!Number.isFinite(v)) return 1;
  return Math.min(Math.max(Math.trunc(v), 1), BATCH);
}

/** 国家码必须是两位大写字母，否则记为 XX。 */
export function normalizeCountry(c: unknown): string {
  const s = typeof c === "string" ? c.trim() : "";
  return /^[A-Z]{2}$/.test(s) ? s : "XX";
}

/** 从 /cdn-cgi/trace 文本解析 loc，非法则 XX。 */
export function parseTraceLoc(text: string): string {
  const m = /^loc=(.*)$/m.exec(text);
  return normalizeCountry(m ? m[1] : "");
}

/** bot 判定（照抄 popcat）：满批 800 时计数 +1，否则清零；超过 10 次满批即 bot。 */
export function nextBotState(sentPops: number, seqMax: number): { seqMax: number; bot: boolean } {
  if (sentPops === BATCH) {
    const next = seqMax + 1;
    return { seqMax: next, bot: next > SEQ_LIMIT };
  }
  return { seqMax: 0, bot: false };
}

/** 上报失败后的指数退避：30s → 60s → … → 封顶 300s。 */
export function nextRetryDelay(current: number): number {
  return Math.min(current * 2, RETRY_MAX);
}

/** 里程碑彩蛋文案：100 次「就这？」，其后整百轮换；其他返回 null。 */
export function milestoneFor(n: number): string | null {
  if (n === 100) return FIRST_MILESTONE;
  if (n >= 1000 && n % 100 === 0) return MILESTONES[(n / 100) % MILESTONES.length];
  return null;
}

/** 解析 localStorage 里的非负整数，非法返回 fallback。 */
export function parseIntSafe(raw: string | null, fallback = 0): number {
  const v = parseInt(raw ?? "", 10);
  return Number.isFinite(v) && v >= 0 ? v : fallback;
}

/** 上报批次拆分：返回 [本批数量, 剩余量]。 */
export function takeBatch(acc: number): [number, number] {
  const n = Math.min(acc, BATCH);
  return [n, acc - n];
}
