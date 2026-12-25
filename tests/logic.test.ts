import { describe, expect, test } from "bun:test";
import {
  BATCH,
  RETRY_MAX,
  TICK,
  clampPops,
  milestoneFor,
  nextBotState,
  nextRetryDelay,
  normalizeCountry,
  parseTraceLoc,
  parseIntSafe,
  takeBatch,
} from "@/lib/logic";
import { readStore, writeStore } from "@/lib/storage";

describe("clampPops", () => {
  test("夹紧到 1..800", () => {
    expect(clampPops(0)).toBe(1);
    expect(clampPops(-5)).toBe(1);
    expect(clampPops(1)).toBe(1);
    expect(clampPops(800)).toBe(800);
    expect(clampPops(801)).toBe(800);
    expect(clampPops(99999)).toBe(800);
    expect(clampPops(12.9)).toBe(12);
    expect(clampPops(NaN)).toBe(1);
    expect(clampPops("abc")).toBe(1);
  });
});

describe("normalizeCountry", () => {
  test("两位大写字母通过，其余 XX", () => {
    expect(normalizeCountry("CN")).toBe("CN");
    expect(normalizeCountry(" us ")).toBe("XX");
    expect(normalizeCountry("USA")).toBe("XX");
    expect(normalizeCountry("")).toBe("XX");
    expect(normalizeCountry(null)).toBe("XX");
    expect(normalizeCountry(42)).toBe("XX");
  });
});

describe("parseTraceLoc", () => {
  test("从 trace 文本提取 loc", () => {
    expect(parseTraceLoc("fl=1\nh=x\nloc=JP\ncolo=NRT\n")).toBe("JP");
    expect(parseTraceLoc("loc=US")).toBe("US");
    expect(parseTraceLoc("loc=??")).toBe("XX");
    expect(parseTraceLoc("no loc here")).toBe("XX");
  });
});

describe("nextBotState", () => {
  test("满 800 累计，>10 判 bot", () => {
    let s = { seqMax: 0, bot: false };
    for (let i = 0; i < 10; i++) {
      s = nextBotState(BATCH, s.seqMax);
      expect(s.bot).toBe(false);
    }
    s = nextBotState(BATCH, s.seqMax);
    expect(s.seqMax).toBe(11);
    expect(s.bot).toBe(true);
  });

  test("不满 800 清零", () => {
    expect(nextBotState(799, 7)).toEqual({ seqMax: 0, bot: false });
    expect(nextBotState(1, 10)).toEqual({ seqMax: 0, bot: false });
  });
});

describe("nextRetryDelay", () => {
  test("30s 起翻倍，封顶 300s", () => {
    expect(nextRetryDelay(TICK)).toBe(60000);
    expect(nextRetryDelay(60000)).toBe(120000);
    expect(nextRetryDelay(120000)).toBe(240000);
    expect(nextRetryDelay(240000)).toBe(RETRY_MAX);
    expect(nextRetryDelay(RETRY_MAX)).toBe(RETRY_MAX);
  });
});

describe("milestoneFor", () => {
  test("100 次就这？，整百轮换，其他 null", () => {
    expect(milestoneFor(100)).toBe("就这？");
    expect(milestoneFor(99)).toBeNull();
    expect(milestoneFor(101)).toBeNull();
    expect(milestoneFor(999)).toBeNull();
    expect(milestoneFor(1000)).toBe("咕到天亮");
    expect(milestoneFor(1100)).toBe("咕咕永动机");
    expect(milestoneFor(1200)).toBe("咕不停");
    expect(milestoneFor(1300)).toBe("咕王");
    expect(milestoneFor(1400)).toBe("咕到天亮");
    expect(milestoneFor(1050)).toBeNull();
  });
});

describe("parseIntSafe", () => {
  test("非负整数解析与回退", () => {
    expect(parseIntSafe("42")).toBe(42);
    expect(parseIntSafe("0")).toBe(0);
    expect(parseIntSafe("-3", 5)).toBe(5);
    expect(parseIntSafe("abc", 7)).toBe(7);
    expect(parseIntSafe(null, 9)).toBe(9);
  });
});

describe("takeBatch", () => {
  test("批量拆分", () => {
    expect(takeBatch(0)).toEqual([0, 0]);
    expect(takeBatch(1)).toEqual([1, 0]);
    expect(takeBatch(800)).toEqual([800, 0]);
    expect(takeBatch(2000)).toEqual([800, 1200]);
  });
});

describe("storage", () => {
  test("不可用时退回内存", () => {
    writeStore("k1", "v1");
    expect(readStore("k1", "d")).toBe("v1");
    expect(readStore("missing", "d")).toBe("d");
  });
});
