/**
 * 声音：Web Audio 预解码，连点可叠加（并发上限 8）；解码失败时退回 <audio> 池。
 * 仅在客户端（useEffect / 用户手势后）调用。
 */

const MAX = 8;

export interface CooPlayer {
  play(): void;
  stopAll(): void;
}

export function createCooPlayer(src = "/assets/gugu.mp3"): CooPlayer {
  let ac: AudioContext | null = null;
  let buf: AudioBuffer | null = null;
  let fbMode = false;
  let fbPool: HTMLAudioElement[] | null = null;
  let fbIdx = 0;
  const playing = new Set<AudioBufferSourceNode>();

  try {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AC) {
      ac = new AC();
      fetch(src)
        .then((r) => {
          if (!r.ok) throw new Error("http " + r.status);
          return r.arrayBuffer();
        })
        .then((ab) => ac!.decodeAudioData(ab))
        .then((b) => {
          buf = b;
        })
        .catch(() => {
          fbMode = true;
        });
    } else {
      fbMode = true;
    }
  } catch {
    fbMode = true;
  }

  return {
    play() {
      if (ac && ac.state === "suspended") ac.resume().catch(() => {});
      if (buf && ac) {
        if (playing.size >= MAX) return;
        const s = ac.createBufferSource();
        s.buffer = buf;
        s.connect(ac.destination);
        s.onended = () => playing.delete(s);
        playing.add(s);
        s.start();
      } else if (fbMode) {
        if (!fbPool) fbPool = Array.from({ length: MAX }, () => new Audio(src));
        const a = fbPool[fbIdx++ % MAX];
        try {
          a.currentTime = 0;
        } catch {}
        const p = a.play();
        if (p) p.catch(() => {});
      }
    },
    stopAll() {
      for (const s of playing) {
        try {
          s.stop();
        } catch {}
      }
      playing.clear();
      if (fbPool) for (const a of fbPool) a.pause();
    },
  };
}
