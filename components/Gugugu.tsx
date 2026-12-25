"use client";

import { useEffect, useRef, useState } from "react";
import { createCooPlayer, type CooPlayer } from "@/lib/audio";
import { readStore, writeStore } from "@/lib/storage";
import {
  COUNTER_KEY,
  MUTED_KEY,
  POP_WORDS,
  milestoneFor,
  parseIntSafe,
} from "@/lib/logic";
import { createGlobalCounter, type GlobalCounter, type LeaderboardData } from "@/lib/global-count";
import { fmtCountry } from "@/lib/format";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";

interface Particle {
  id: number;
  x: number;
  y: number;
  text: string;
  size: number;
  dx: number;
}

export default function Gugugu() {
  const [count, setCount] = useState(0);
  const [muted, setMuted] = useState(false);
  const [puff, setPuff] = useState(false);
  const [bottomWords, setBottomWords] = useState<string | null>(null);
  const [particles, setParticles] = useState<Particle[]>([]);
  const [globalTotal, setGlobalTotal] = useState<number | "—">("—");
  const [genabled, setGenabled] = useState(false);
  const [lbOpen, setLbOpen] = useState(false);
  const [lbData, setLbData] = useState<LeaderboardData | null>(null);
  const [lbError, setLbError] = useState(false);

  const playerRef = useRef<CooPlayer | null>(null);
  const gcRef = useRef<GlobalCounter | null>(null);
  const countRef = useRef(0);
  const mutedRef = useRef(false);
  const msTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fxRef = useRef<HTMLDivElement | null>(null);
  const birdRef = useRef<HTMLButtonElement | null>(null);
  const lastAct = useRef(0);
  const pidRef = useRef(0);
  const lbOpenRef = useRef(false);
  const lbTimer = useRef<ReturnType<typeof setInterval> | null>(null);

  // 初始化：仅在客户端读 localStorage / 创建音频与全球计数器
  useEffect(() => {
    const c = parseIntSafe(readStore(COUNTER_KEY, "0"), 0);
    countRef.current = c;
    setCount(c);
    const m = readStore(MUTED_KEY, "0") === "1";
    mutedRef.current = m;
    setMuted(m);

    playerRef.current = createCooPlayer("/assets/gugu.mp3");
    const gc = createGlobalCounter({
      url: SUPABASE_URL,
      key: SUPABASE_ANON_KEY,
      onTotal: (t) => setGlobalTotal(t),
    });
    gcRef.current = gc;
    setGenabled(gc.enabled);

    return () => {
      gc.destroy();
      if (msTimer.current) clearTimeout(msTimer.current);
      if (lbTimer.current) clearInterval(lbTimer.current);
    };
  }, []);

  function spawn(x: number, y: number) {
    const id = ++pidRef.current;
    const p: Particle = {
      id,
      x,
      y,
      text: POP_WORDS[Math.floor(Math.random() * POP_WORDS.length)],
      size: 1.2 + Math.random() * 0.8,
      dx: Math.round((Math.random() - 0.5) * 70),
    };
    setParticles((ps) => [...ps, p]);
  }

  function checkMilestone(n: number) {
    const msg = milestoneFor(n);
    if (!msg) return;
    setBottomWords(msg);
    if (msTimer.current) clearTimeout(msTimer.current);
    msTimer.current = setTimeout(() => setBottomWords(null), 1200);
  }

  function doAct(x: number, y: number) {
    const next = countRef.current + 1;
    countRef.current = next;
    writeStore(COUNTER_KEY, String(next));
    setCount(next);
    checkMilestone(next);
    spawn(x, y);
    if (!mutedRef.current) playerRef.current?.play();
    gcRef.current?.click();
  }

  const down = () => setPuff(true);
  const up = () => setPuff(false);

  function onPointerDown(e: React.PointerEvent<HTMLButtonElement>) {
    if (e.button !== 0) return;
    lastAct.current = Date.now();
    down();
    doAct(e.clientX, e.clientY);
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLButtonElement>) {
    if (e.key !== " " && e.key !== "Enter") return;
    e.preventDefault();
    if (e.repeat) return;
    lastAct.current = Date.now();
    const r = birdRef.current?.getBoundingClientRect();
    if (!r) return;
    down();
    doAct(r.left + r.width / 2, r.top + r.height / 2);
  }

  function onKeyUp(e: React.KeyboardEvent<HTMLButtonElement>) {
    if (e.key === " " || e.key === "Enter") up();
  }

  function onClick(e: React.MouseEvent<HTMLButtonElement>) {
    e.preventDefault();
    if (Date.now() - lastAct.current < 500) return;
    const r = birdRef.current?.getBoundingClientRect();
    if (!r) return;
    down();
    doAct(r.left + r.width / 2, r.top + r.height / 2);
    setTimeout(up, 120);
  }

  // 全局松开（鼠标移出按钮后松开也要恢复普通帧）
  useEffect(() => {
    const onUp = () => setPuff(false);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  }, []);

  function toggleMute() {
    const next = !mutedRef.current;
    mutedRef.current = next;
    setMuted(next);
    writeStore(MUTED_KEY, next ? "1" : "0");
    if (next) playerRef.current?.stopAll();
  }

  function onReset() {
    if (!confirm(`把「咕了 ${countRef.current} 次」清零？`)) return;
    countRef.current = 0;
    setCount(0);
    writeStore(COUNTER_KEY, "0");
    gcRef.current?.reset();
  }

  // 跨标签页同步
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === COUNTER_KEY) {
        const n = parseIntSafe(e.newValue, 0);
        countRef.current = n;
        setCount(n);
      } else if (e.key === MUTED_KEY) {
        const m = e.newValue === "1";
        mutedRef.current = m;
        setMuted(m);
        if (m) playerRef.current?.stopAll();
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  // 排行榜抽屉：展开立即拉取并每 5 秒刷新，收起停止
  async function loadLb() {
    const gc = gcRef.current;
    if (!gc || !gc.enabled || !lbOpenRef.current) return;
    try {
      const data = await gc.leaderboard();
      if (!lbOpenRef.current) return;
      setLbData(data || {});
      setLbError(false);
      if (data && typeof data.total === "number") setGlobalTotal(data.total);
    } catch {
      if (!lbOpenRef.current) return;
      setLbError(true);
      setLbData(null);
    }
  }

  function openLb(open: boolean) {
    lbOpenRef.current = open;
    setLbOpen(open);
    if (lbTimer.current) {
      clearInterval(lbTimer.current);
      lbTimer.current = null;
    }
    if (open) {
      loadLb();
      lbTimer.current = setInterval(loadLb, 5000);
    }
  }

  // 粒子动画结束后移除
  function onParticleEnd(id: number) {
    setParticles((ps) => ps.filter((p) => p.id !== id));
  }

  const top = lbData?.top ?? [];
  const me = lbData?.me && lbData.me.country ? lbData.me : null;
  const rows = [...top];
  if (me && !top.some((r) => r.country === me.country)) rows.push({ ...me });

  return (
    <>
      <title>{`(${count}) 咕咕咕`}</title>
      <main>
        <h1>
          咕咕咕 <em>GUGU</em>
        </h1>
        <div className="count" aria-live="polite">
          咕了 <b id="n">{count}</b> 次
          <span id="ms" aria-hidden="true" className={bottomWords ? "show" : undefined}>
            {bottomWords ?? ""}
          </span>
        </div>
        <p className="global" id="global">
          🌍 全球共咕了 <b id="gtotal">{globalTotal}</b> 次{" "}
          {genabled && (
            <button id="lbBtn" type="button" aria-expanded={lbOpen} onClick={() => openLb(!lbOpen)}>
              排行榜
            </button>
          )}
        </p>
        <button
          id="bird"
          type="button"
          aria-label="点我咕咕"
          ref={birdRef}
          onPointerDown={onPointerDown}
          onKeyDown={onKeyDown}
          onKeyUp={onKeyUp}
          onClick={onClick}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/assets/dove-1.webp" alt="珠颈斑鸠" draggable={false} />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img id="puff" className={puff ? "puff on" : "puff"} src="/assets/dove-2.webp" alt="" draggable={false} />
        </button>
        <p className="hint">点它 · 或者按空格</p>
      </main>

      <div className="ctrl">
        <button id="mute" type="button" aria-label="静音" aria-pressed={muted} onClick={toggleMute}>
          {muted ? "🔇 静音" : "🔊 声音"}
        </button>
        <button id="reset" type="button" onClick={onReset}>
          重置
        </button>
      </div>

      <div id="fx" aria-hidden="true" ref={fxRef}>
        {particles.map((p) => (
          <span
            key={p.id}
            className="pop"
            style={{ left: p.x, top: p.y, fontSize: p.size + "rem", ["--dx" as string]: p.dx + "px" }}
            onAnimationEnd={() => onParticleEnd(p.id)}
          >
            {p.text}
          </span>
        ))}
      </div>

      <aside className="lb" id="lb" hidden={!lbOpen} aria-label="国家排行榜">
        <div className="lb-head">
          <strong>🏆 咕咕排行榜</strong>
          <button id="lbClose" type="button" aria-label="关闭排行榜" onClick={() => openLb(false)}>
            ✕
          </button>
        </div>
        <p className="lb-msg" id="lbMsg" hidden={!lbError}>
          排行榜暂时不可用
        </p>
        <ol className="lb-list" id="lbList">
          {!lbError &&
            rows.map((r, i) => {
              const isMe = !!(me && r.country === me.country);
              const rank = isMe && me && !top.some((t) => t.country === me.country) ? me.rank : i + 1;
              return (
                <li key={r.country} className={isMe ? "me" : undefined}>
                  <span className="lb-c">
                    {rank}. {fmtCountry(r.country)}
                  </span>
                  <span>{r.pops}</span>
                </li>
              );
            })}
        </ol>
      </aside>

      <footer>
        照片:{" "}
        <a
          href="https://commons.wikimedia.org/wiki/File:Spotted_dove_(Spilopelia_chinensis)_close_profile_on_railing.jpg"
          target="_blank"
          rel="noopener"
        >
          Gkm563
        </a>{" "}
        (CC0) · 录音:{" "}
        <a
          href="https://commons.wikimedia.org/wiki/File:%E6%96%91%E9%B4%BF%E5%92%A7%E5%8F%AB%E7%9A%84%E8%81%B2.ogg"
          target="_blank"
          rel="noopener"
        >
          Ianbu, CC BY-SA 3.0, via Wikimedia Commons
        </a>
      </footer>
    </>
  );
}
