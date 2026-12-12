"use client";

import { play as cue } from "cuelume";
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { AnimatePresence, animate, motion, useMotionValue, useTransform } from "motion/react";
import Scritto from "@scritto/react";
import { PiCaretDownFill, PiFastForwardFill, PiHeartFill, PiRewindFill } from "react-icons/pi";
import { cn } from "../../../lib/utils";
import { useReduceMotion } from "../shared/use-reduce-motion";
import { createPour, type PourLook } from "./pour";
import { Slider, SliderControl, SliderThumb, SliderTrack } from "@ui-sdk/react/slider";
import { Button } from "@ui-sdk/react/button";

// A music player in the colour of whatever's playing. It's a pill; press it and it opens into a card;
// and the card turns over to what's next. Every part is one thing that moves, not two that swap.
// Songs change by the next cover pouring in over the last: with the buttons, or pull it across yourself.

export type Song = { title: string; artist: string; album: string; cover: string; /** The colour of the player while it's on. */ tint: string; /** A sound file, and how long it is in seconds. */ audio?: string; length: number };
export type MusicLook = PourLook & { /** How fast a cover pours, and how far its edge swells. */ speed: number; swell: number; /** The spring it opens on. */ duration: number; bounce: number };
export const MUSIC: MusicLook = { bend: 1, rim: 1, split: 1, speed: 1, swell: 1, duration: 0.46, bounce: 0.18 };
export type MusicPillProps = { songs: Song[]; look?: Partial<MusicLook>; onSong?: (index: number) => void; className?: string };

type View = "pill" | "card" | "queue";
const ROLL = { duration: 320, easing: "cubic-bezier(0.32, 0.72, 0, 1)" } as const;
const BUTTON =
  "grid cursor-pointer place-items-center rounded-[99px] text-white outline-none [-webkit-tap-highlight-color:transparent] [transition:scale_.2s_cubic-bezier(.16,1,.3,1),color_.2s,background_.2s] hover:scale-108 focus-visible:[outline:2px_solid_#fff] focus-visible:[outline-offset:1px] active:scale-88 motion-reduce:[transition:none]";

const WIDE = 328, HIGH = 520, PILL = [320, 72];
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const spoken = (s: number) => `${Math.floor(s / 60)} minutes ${Math.floor(s % 60)} seconds`;

/* Play and pause are the same two shapes: halves of a triangle, or bars. */
const PLAY = [[6.5, 4.5, 13.25, 8.25, 13.25, 15.75, 6.5, 19.5], [13.25, 8.25, 20, 12, 20, 12, 13.25, 15.75]];
const PAUSE = [[6.25, 4.75, 9, 4.75, 9, 19.25, 6.25, 19.25], [15, 4.75, 17.75, 4.75, 17.75, 19.25, 15, 19.25]];
const between = (k: number) => PLAY.map((q, i) => `M${q.map((v, j) => (v + (PAUSE[i][j] - v) * k).toFixed(2)).join(" ")}Z`).join("");
function PlayPause({ playing, calm }: { playing: boolean; calm: boolean }) {
  const k = useMotionValue(playing ? 1 : 0), d = useTransform(k, between);
  useEffect(() => { const a = animate(k, playing ? 1 : 0, calm ? { duration: 0 } : { type: "spring", visualDuration: 0.3, bounce: 0.3 }); return () => a.stop(); }, [k, playing, calm]);
  return <svg viewBox="0 0 24 24" aria-hidden className="block size-full fill-current stroke-current stroke-[2.4] [stroke-linejoin:round]"><motion.path d={d} /></svg>;
}

export function MusicPill({ songs, look, onSong, className }: MusicPillProps) {
  const l = useMemo(() => ({ ...MUSIC, ...look }), [look]);
  const calm = useReduceMotion(), nextId = useId();
  const [view, setView] = useState<View>("pill"), [i, setI] = useState(0), [playing, setPlaying] = useState(false), [secs, setSecs] = useState(0), [total, setTotal] = useState(songs[0].length), [loved, setLoved] = useState<ReadonlySet<number>>(new Set()), [room, setRoom] = useState(WIDE);
  const song = songs[i], W = Math.min(WIDE, room), P = Math.min(PILL[0], room), art = W - 20;
  const outer = useRef<HTMLElement>(null), canvas = useRef<HTMLCanvasElement>(null), audio = useRef<HTMLAudioElement>(null), fill = useRef<HTMLSpanElement>(null), ring = useRef<SVGCircleElement>(null), playBtn = useRef<HTMLButtonElement>(null);
  const seek = useRef(false), pull = useRef<{ x: number; t: number; w: number } | null>(null);
  const live = useRef({ i, playing, l, calm, songs, total, art });
  // the pour, and the clock
  const now = useRef({ pos: 0, real: false, from: 0, to: 0, way: 1, edge: 1.02, edgeV: 0, swell: 0, swellV: 0, y: 0.5, going: false, peek: 0, wake: () => {}, go: (() => {}) as (way: 1 | -1) => void });
  useLayoutEffect(() => { live.current = { i, playing, l, calm, songs, total, art }; now.current.wake(); });
  useLayoutEffect(() => {
    const el = outer.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setRoom(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const play = useCallback((to: number, way: 1 | -1) => {
    const n = now.current, { i, songs, calm } = live.current;
    if (to === i) return;
    if (n.going || n.to !== to || n.way !== way) { n.edge = 1.02; n.edgeV = 0; n.swell = 0; n.swellV = 0; }
    n.from = i; n.to = to; n.way = way; n.going = true; n.peek = 0; n.pos = 0; n.real = false;
    if (calm) { n.from = to; n.going = false; n.edge = 1.02; }
    setI(to); setSecs(0); setTotal(songs[to].length); onSong?.(to);
    n.wake();
  }, [onSong]);
  const go = useCallback((way: 1 | -1) => {
    const { i, songs } = live.current;
    cue("navigate", { emphasis: "subtle", direction: way > 0 ? "forward" : "back" });
    play((i + way + songs.length) % songs.length, way);
  }, [play]);
  useLayoutEffect(() => { now.current.go = go; }, [go]);

  /* the sound */
  useEffect(() => {
    const a = audio.current;
    if (!a) return;
    if (!playing) { a.pause(); return; }
    if (!song.audio) return;
    if (a.getAttribute("src") !== song.audio) { a.src = song.audio; a.currentTime = now.current.pos; }
    a.volume = 0.8;
    a.play().then(() => { now.current.real = true; }).catch(() => { now.current.real = false; }); // if it can't, the clock still runs
  }, [playing, song.audio]);

  /* every frame */
  useEffect(() => {
    const cv = canvas.current, n = now.current;
    if (!cv) return;
    let id = 0, last = 0, told = -1, seen = true;
    const pour = createPour(cv, songs.map((s) => s.cover), () => { cv.style.opacity = "1"; n.wake(); });
    const tick = (ms: number) => {
      const dt = Math.min(0.032, last ? (ms - last) / 1000 : 0.016), { i, playing, l, songs, total, art } = live.current, a = audio.current;
      last = ms;
      let busy = playing;
      if (n.real && a && !a.ended && !seek.current) n.pos = a.currentTime;
      else if (playing && !seek.current) n.pos += dt;
      if (playing && n.pos >= total - 0.05 && !seek.current) n.go(1);
      const s = Math.floor(n.pos), part = Math.min(1, n.pos / total);
      if (s !== told) { told = s; setSecs(s); }
      if (fill.current) fill.current.style.width = `${(part * 100).toFixed(2)}%`;
      if (ring.current) ring.current.style.strokeDashoffset = (100 - part * 100).toFixed(2);

      // the edge runs; the swell is dragged along by it, gets ahead, and swings back
      if (n.going) {
        const k = l.speed;
        n.edgeV += ((-0.75 - n.edge) * 30 * k * k - n.edgeV * 8.5 * k) * dt;
        n.edge += n.edgeV * dt;
        const to = Math.max(-0.2, Math.min(0.55, -n.edgeV * 0.2)) * l.swell;
        n.swellV += ((to - n.swell) * 150 * k - n.swellV * 13) * dt;
        n.swell += n.swellV * dt;
        busy = true;
        if (n.edge - Math.min(0, n.swell) < -0.06) { n.going = false; n.from = n.to; n.edge = 1.02; n.swell = n.swellV = n.edgeV = 0; }
      } else if (!pull.current) {
        // point at next or previous, and it begins to bulge in; let go of a pull, and it springs back
        if (n.peek && (n.from === n.to || n.way !== n.peek)) { if (n.way !== n.peek) n.swell = n.swellV = 0; n.to = (i + n.peek + songs.length) % songs.length; n.way = n.peek; n.y = 0.72; n.edge = 1.02; }
        n.edge += (1.02 - n.edge) * (1 - Math.exp(-dt * 11));
        n.swellV += (((n.peek ? 0.15 : 0) - n.swell) * 190 - n.swellV * (n.peek ? 15 : 11)) * dt;
        n.swell += n.swellV * dt;
        if (Math.abs(n.swellV) > 0.004 || Math.abs(n.swell - (n.peek ? 0.15 : 0)) > 0.002 || Math.abs(n.edge - 1.02) > 0.002) busy = true;
        else if (!n.peek) n.to = n.from;
      }
      pour?.frame(n, l, art);
      id = busy && seen ? requestAnimationFrame(tick) : 0;
    };
    n.wake = () => { if (!id && seen) { last = 0; id = requestAnimationFrame(tick); } };
    n.wake();
    const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; n.wake(); });
    io.observe(cv);
    return () => { cancelAnimationFrame(id); io.disconnect(); n.wake = () => {}; pour?.destroy(); };
  }, [songs]);

  /* pull the next cover across */
  const grab = (e: ReactPointerEvent<HTMLElement>) => {
    if (view !== "card" || e.button !== 0 || now.current.going || calm) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    pull.current = { x: e.clientX, t: e.timeStamp, w: e.currentTarget.clientWidth };
  };
  const drag = (e: ReactPointerEvent<HTMLElement>) => {
    const p = pull.current, n = now.current;
    if (!p) return;
    const by = (e.clientX - p.x) / p.w, far = Math.abs(by), way = by < 0 ? 1 : -1;
    if (far < 0.015) return;
    n.way = way; n.from = i; n.to = (i + way + songs.length) % songs.length; n.peek = 0;
    n.edge = 1.02 - Math.max(0, far - 0.12) * 0.75; n.swell = Math.min(0.42, far * 0.75) * l.swell; n.swellV = 0;
    const r = e.currentTarget.getBoundingClientRect();
    n.y = Math.max(0.1, Math.min(0.9, (e.clientY - r.top) / r.height));
    n.wake();
  };
  const drop = (e: ReactPointerEvent<HTMLElement>, ok: boolean) => {
    const p = pull.current, n = now.current;
    if (!p) return;
    const by = e.clientX - p.x, quick = Math.abs(by) / Math.max(1, e.timeStamp - p.t), yes = ok && n.to !== n.from && Math.abs(by) > 24 && (Math.abs(by) > p.w * 0.3 || quick > 0.5);
    if (yes) go(by < 0 ? 1 : -1);
    pull.current = null;
    n.wake();
  };
  const jump = (v: number) => { const n = now.current; n.pos = Math.max(0, Math.min(total - 0.2, v)); if (audio.current && n.real) audio.current.currentTime = n.pos; setSecs(Math.floor(n.pos)); n.wake(); };
  const press = (way: 1 | -1) => { if (!now.current.peek) now.current.y = 0.5; go(way); };
  const peek = (way: 1 | -1 | 0) => { if (!now.current.going && !calm) { now.current.peek = way; now.current.wake(); } };
  const show = (to: View) => { setView(to); if (to === "pill" || view === "pill") window.setTimeout(() => playBtn.current?.focus({ preventScroll: true }), 0); };

  /* where everything goes */
  const pill = view === "pill", card = view === "card", heart = loved.has(i), mid = W / 2, row = 472;
  const move = calm ? { duration: 0 } : ({ type: "spring", visualDuration: l.duration, bounce: l.bounce } as const), roll = calm ? { duration: 0 } : ROLL;
  const spot = (x: number, y: number, size: number, scale = 1) => ({ x: x - size / 2, y: y - size / 2, scale });
  const hidden = { opacity: 0, filter: calm ? "none" : "blur(6px)" }, shown = { opacity: 1, filter: "blur(0px)" };
  const small = { opacity: pill ? 0 : 1 };

  return (
    <section ref={outer} aria-label="Music player" className={cn("relative flex max-w-full min-w-0 shrink-0 items-center justify-center font-[family-name:var(--font-inter)] select-none", className)} style={{ width: WIDE, height: HIGH }} onKeyDown={(e) => { if (e.key === "Escape" && !pill) show(view === "queue" ? "card" : "pill"); }}>
      <audio ref={audio} preload="none" onLoadedMetadata={(e) => { const d = e.currentTarget.duration; if (Number.isFinite(d) && d > 1) setTotal(d); }} onError={() => { now.current.real = false; }} />
      <motion.div className="relative isolate flex-none overflow-clip text-white after:absolute after:inset-0 after:-z-1 after:bg-[linear-gradient(rgba(0,0,0,0)_35%,rgba(0,0,0,.16))] after:content-[''] forced-colors:border forced-colors:border-[CanvasText]" initial={false} animate={{ width: pill ? P : W, height: pill ? PILL[1] : HIGH, borderRadius: pill ? 25 : 38, backgroundColor: song.tint }} transition={{ ...move, backgroundColor: { duration: calm ? 0 : 0.7, ease: [0.32, 0.72, 0, 1] } }}>
        <AnimatePresence initial={false}>
          <motion.span key={i} aria-hidden className="absolute -inset-[30%] -z-1 bg-cover bg-center mix-blend-soft-light [filter:blur(44px)_saturate(1.6)_brightness(.95)]" style={{ backgroundImage: `url("${song.cover}")` }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: calm ? 0 : 0.8 }} />
        </AnimatePresence>
        {pill && <Button
          aria-label="Open player"
          aria-expanded={false}
          data-cuelume-open=""
          onClick={() => show("card")}
          className="absolute inset-0 cursor-pointer rounded-[inherit] outline-none focus-visible:[outline:2px_solid_#fff] focus-visible:[outline-offset:-4px]"
        />}

        <motion.div
          className={cn("absolute top-0 left-0 z-1 cursor-pointer overflow-clip bg-[#26262a]", card && "cursor-grab touch-pan-y active:cursor-grabbing", pill && "pointer-events-none")}
          role="img" aria-label={`${song.album} by ${song.artist}, album cover`}
          initial={false}
          animate={pill ? { x: 8, y: 8, width: 56, height: 56, borderRadius: 18 } : card ? { x: 10, y: 10, width: art, height: art, borderRadius: 28 } : { x: 18, y: 18, width: 56, height: 56, borderRadius: 16 }}
          transition={move}
          onPointerDown={grab} onPointerMove={drag} onPointerUp={(e) => drop(e, true)} onPointerCancel={(e) => drop(e, false)}
          onClick={view === "queue" ? () => show("card") : undefined}
        >
          <span className="absolute inset-0 bg-cover" style={{ backgroundImage: `url("${song.cover}")` }} />
          <canvas ref={canvas} aria-hidden className="absolute inset-0 size-full opacity-0" />
        </motion.div>

        <motion.div className="pointer-events-none absolute top-0 left-0 origin-[0_0]! overflow-hidden whitespace-nowrap" initial={false} animate={pill ? { x: 78, y: 15, scale: 1, opacity: [null, 0, 1] } : card ? { x: 22, y: art + 28, scale: 1.32, opacity: [null, 0, 1] } : { x: 88, y: 25, scale: 1, opacity: [null, 0, 1] }} transition={calm ? { duration: 0 } : { duration: 0, delay: 0.1, opacity: { duration: 0.42, times: [0, 0.23, 1], ease: "easeOut" } }} style={{ maxWidth: pill ? P - 188 : card ? (W - 84) / 1.32 : W - 150 }}>
          <p className="text-[16px] leading-[21px] font-[650] tracking-[-.018em]"><Scritto value={song.title} {...roll} /></p>
          <p className="text-[14px] leading-[20px] tracking-[-.006em] text-white/74"><Scritto value={song.artist} {...roll} /></p>
        </motion.div>

        <motion.div className="absolute top-[100px] right-[10px] left-[10px]" inert={view !== "queue"} initial={false} animate={view === "queue" ? shown : hidden} transition={{ duration: calm ? 0 : 0.26, delay: view === "queue" && !calm ? 0.12 : 0 }}>
          <p id={nextId} className="px-[8px] pb-[8px] text-[13px] font-medium text-white/74">Next up</p>
          <ul aria-labelledby={nextId}>
            <AnimatePresence initial={false} mode="popLayout">
              {songs.slice(1).map((_, n) => (i + 1 + n) % songs.length).map((n) => (
                <motion.li key={n} layout={calm ? false : "position"} initial={{ opacity: 0, filter: calm ? "none" : "blur(5px)" }} animate={{ opacity: 1, filter: "blur(0px)" }} exit={{ opacity: 0, filter: calm ? "none" : "blur(5px)", transition: { duration: 0.14 } }} transition={move}>
                  <Button
                    data-cuelume-select="" onClick={() => { setPlaying(true); now.current.y = 0.5; play(n, 1); }}
                    className="flex w-full cursor-pointer items-center gap-[12px] rounded-[18px] p-[8px] text-left outline-none [transition:background_.15s] hover:bg-white/10 focus-visible:[outline:2px_solid_#fff] focus-visible:[outline-offset:-2px]"
                  >
                    <span className="size-[52px] flex-none rounded-[12px] bg-cover" style={{ backgroundImage: `url("${songs[n].cover}")` }} />
                    <span className="grid min-w-0 flex-1 text-[14px] leading-[20px]"><b className="text-[15.5px] font-semibold tracking-[-.014em]">{songs[n].title}</b><span className="text-white/74">{songs[n].artist}</span></span>
                  </Button>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        </motion.div>

        <motion.div className="pointer-events-none absolute inset-0 [&:not([inert])_button]:pointer-events-auto [&:not([inert])>*]:pointer-events-auto" inert={pill} initial={false} animate={pill ? hidden : shown} transition={{ duration: calm ? 0 : 0.24, delay: pill || calm ? 0 : 0.1 }}>
          <motion.div className="absolute top-0 left-0" initial={false} animate={{ x: W - 62, y: card ? art + 34 : 22 }} transition={move}><Button
            aria-label="Love this song"
            aria-pressed={heart}
            data-cuelume-toggle="" onClick={() => setLoved((all) => { const s = new Set(all); if (!s.delete(i)) s.add(i); return s; })}
            className={cn(BUTTON, "size-[48px] text-[25px] text-white/38 hover:text-white/70 aria-pressed:text-white")}
          ><PiHeartFill key={heart ? "on" : "off"} className={heart ? "[transition:scale_.45s_cubic-bezier(.34,1.6,.64,1)] starting:scale-40 motion-reduce:[transition:none]" : undefined} /></Button></motion.div>
          <Slider value={Math.min(secs, total)} min={0} max={Math.round(total)} step={1} largeStep={5} format={(v) => `${spoken(v)} of ${spoken(total)}`} onValueChange={(v) => jump(v)} className="group/track absolute right-[24px] left-[24px] h-[24px] rounded-[8px] has-[:focus-visible]:[outline:2px_solid_#fff] has-[:focus-visible]:[outline-offset:2px]" style={{ top: 394 }}>
            <SliderControl className="absolute inset-0 flex cursor-pointer touch-none items-center" onPointerDown={() => { seek.current = true; }} onPointerUp={() => { seek.current = false; cue("select", { emphasis: "subtle" }); }} onPointerCancel={() => { seek.current = false; }}>
              <SliderTrack className="block h-[7px] w-full overflow-hidden rounded-[9px] bg-white/26 [transition:height_.25s_cubic-bezier(.16,1,.3,1)] group-hover/track:h-[12px] group-active/track:h-[12px] motion-reduce:[transition:none]"><span ref={fill} className="block h-full w-0 bg-white" /><SliderThumb aria-label="Position in song" className="h-full w-px outline-none" /></SliderTrack>
            </SliderControl>
          </Slider>
          <span aria-hidden className="pointer-events-none! absolute text-[12.5px] leading-[18px] font-medium text-white/74 tabular-nums" style={{ left: 24, top: 423 }}>{clock(secs)}</span>
          <span aria-hidden className="pointer-events-none! absolute text-[12.5px] leading-[18px] font-medium text-white/74 tabular-nums" style={{ right: 24, top: 423 }}>{clock(total)}</span>
          <Button
            aria-label={view === "queue" ? "Hide songs" : "Show songs"}
            aria-pressed={view === "queue"}
            data-cuelume-open={view === "queue" ? undefined : ""} data-cuelume-close={view === "queue" ? "" : undefined} onClick={() => setView(view === "queue" ? "card" : "queue")}
            className={cn(BUTTON, "absolute size-[44px] text-[24px] text-white/62 hover:text-white aria-pressed:text-white")}
            style={{ left: 14, top: row - 22 }}
          ><svg viewBox="0 0 24 24" aria-hidden className="size-[23px]" fill="currentColor"><rect x="3" y="4.500" width="18" height="3.600" rx="1.800" /><rect x="3" y="10.200" width="18" height="3.600" rx="1.800" /><rect x="3" y="15.900" width="11" height="3.600" rx="1.800" /></svg></Button>
          <Button
            aria-label="Shrink player"
            aria-expanded
            data-cuelume-close="" onClick={() => show("pill")}
            className={cn(BUTTON, "absolute size-[44px] text-[24px] text-white/62 hover:text-white aria-pressed:text-white")}
            style={{ right: 14, top: row - 22 }}
          ><PiCaretDownFill /></Button>
        </motion.div>

        <motion.div className="absolute top-0 left-0" inert={pill} initial={false} animate={{ ...spot(pill ? P - 82 : mid - 72, pill ? 36 : row, 52, pill ? 0.5 : 1), ...small }} transition={{ ...move, opacity: { duration: 0.16, delay: pill || calm ? 0 : 0.18 } }}><Button
          aria-label={`Previous song: ${songs[(i - 1 + songs.length) % songs.length].title}`}
          onClick={() => press(-1)}
          onPointerEnter={(e) => e.pointerType === "mouse" && peek(-1)}
          onPointerLeave={() => peek(0)}
          className={cn(BUTTON, "size-[52px] text-[32px]")}
        ><PiRewindFill /></Button></motion.div>
        <motion.div className="absolute top-0 left-0" initial={false} animate={spot(pill ? P - 34 : mid + 72, pill ? 36 : row, 52, pill ? 0.78 : 1)} transition={move}><Button
          aria-label={`Next song: ${songs[(i + 1) % songs.length].title}`}
          onClick={() => press(1)}
          onPointerEnter={(e) => e.pointerType === "mouse" && peek(1)}
          onPointerLeave={() => peek(0)}
          className={cn(BUTTON, "size-[52px] text-[32px]")}
        ><PiFastForwardFill /></Button></motion.div>
        <motion.div className="absolute top-0 left-0" initial={false} animate={spot(pill ? P - 82 : mid, pill ? 36 : row, 68, pill ? 0.62 : 1)} transition={move}>
          <Button
            ref={playBtn}
            aria-label={playing ? "Pause" : "Play"}
            data-cuelume-toggle="" onClick={() => setPlaying(!playing)}
            className={cn(BUTTON, "relative size-[68px]")}
          >
            <svg viewBox="0 0 68 68" aria-hidden className="absolute inset-0 -rotate-90 fill-none stroke-white/24 stroke-[4.5] [transition:opacity_.2s] [&>circle+circle]:stroke-white [&>circle+circle]:[stroke-linecap:butt]" style={{ opacity: pill ? 1 : 0 }}><circle cx="34" cy="34" r="30" /><circle ref={ring} cx="34" cy="34" r="30" pathLength={100} strokeDasharray="100" strokeDashoffset="100" /></svg>
            <motion.span className="block" initial={false} animate={{ width: pill ? 30 : 46, height: pill ? 30 : 46 }} transition={move}><PlayPause playing={playing} calm={calm} /></motion.span>
          </Button>
        </motion.div>
      </motion.div>
      <p className="sr-only" role="status">{playing ? `Playing ${song.title} by ${song.artist}` : ""}</p>
    </section>
  );
}
