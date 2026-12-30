import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  ChevronLeft,
  Delete,
  Gift,
  Heart,
  Lock,
  MessageCircle,
  Send,
  Sparkles,
  Unlock,
} from 'lucide-react';
import { audioEngine } from '../lib/audioEngine';
import { analyticsTracker } from '../lib/analyticsTracker';
import { addJourneyMessage } from '../lib/specialJourneyRepository';
import {
  DEFAULT_CHAT_THREADS,
  type JourneyMessage,
  type SpecialJourneyConfig,
} from '../types/specialJourney';

interface SpecialJourneyExperienceProps {
  config: SpecialJourneyConfig;
  initialMessages: JourneyMessage[];
  onMessageAdded: (msg: JourneyMessage) => void;
  onComplete: () => void;
}

type StepId = 'gate' | 'counter' | 'stars' | 'timeline' | 'messages' | 'gift';
const STEPS: StepId[] = ['gate', 'counter', 'stars', 'timeline', 'messages', 'gift'];

// Exact hand-tuned 12-star symmetrical heart contour (viewBox 0 0 260 220)
const HEART_12_POINTS: { x: number; y: number }[] = [
  { x: 130, y: 66 },  // 1  Top center cleft
  { x: 162, y: 36 },  // 2  Upper right peak
  { x: 204, y: 44 },  // 3  Right upper curve
  { x: 220, y: 82 },  // 4  Right widest edge
  { x: 202, y: 126 }, // 5  Right mid taper
  { x: 168, y: 162 }, // 6  Right lower curve
  { x: 130, y: 196 }, // 7  Bottom heart tip
  { x: 92, y: 162 },  // 8  Left lower curve
  { x: 58, y: 126 },  // 9  Left mid taper
  { x: 40, y: 82 },   // 10 Left widest edge
  { x: 56, y: 44 },   // 11 Left upper curve
  { x: 98, y: 36 },   // 12 Upper left peak
];

// Subtle background decoy stars shown ONLY before 8 stars are revealed so the heart stays a surprise!
const DECOY_STARS: { x: number; y: number; r: number }[] = [
  { x: 24, y: 26, r: 1.5 },
  { x: 236, y: 32, r: 1.6 },
  { x: 132, y: 14, r: 1.2 },
  { x: 26, y: 176, r: 1.4 },
  { x: 234, y: 172, r: 1.5 },
  { x: 130, y: 118, r: 1.3 },
  { x: 86, y: 102, r: 1.2 },
  { x: 174, y: 104, r: 1.2 },
];

function getHeartStarPoints(count: number): { x: number; y: number }[] {
  if (count === 12) return HEART_12_POINTS;
  const n = Math.max(3, count);
  const loop = [...HEART_12_POINTS, HEART_12_POINTS[0]];
  const segLens: number[] = [];
  let total = 0;
  for (let i = 0; i < HEART_12_POINTS.length; i++) {
    const d = Math.hypot(loop[i + 1].x - loop[i].x, loop[i + 1].y - loop[i].y);
    segLens.push(d);
    total += d;
  }
  const out: { x: number; y: number }[] = [];
  for (let k = 0; k < n; k++) {
    let target = (k / n) * total;
    let idx = 0;
    while (idx < segLens.length - 1 && target > segLens[idx]) {
      target -= segLens[idx];
      idx++;
    }
    const f = segLens[idx] > 0 ? target / segLens[idx] : 0;
    out.push({
      x: loop[idx].x + (loop[idx + 1].x - loop[idx].x) * f,
      y: loop[idx].y + (loop[idx + 1].y - loop[idx].y) * f,
    });
  }
  return out;
}

const HEART_GUIDE_PATH =
  HEART_12_POINTS.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ') + ' Z';

function parseIsoStartDate(iso: string): Date {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((iso || '').trim());
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 0, 0, 0);
  return new Date(2024, 7, 5, 0, 0, 0);
}

function computeFullElapsed(start: Date, now: Date) {
  const diffMs = Math.max(0, now.getTime() - start.getTime());
  const totalSec = Math.floor(diffMs / 1000);
  const secs = totalSec % 60;
  const mins = Math.floor(totalSec / 60) % 60;
  const hours = Math.floor(totalSec / 3600) % 24;
  const days = Math.floor(totalSec / 86400);

  let years = now.getFullYear() - start.getFullYear();
  let months = now.getMonth() - start.getMonth();
  let remDays = now.getDate() - start.getDate();

  if (remDays < 0) {
    months -= 1;
    const prevMonthEnd = new Date(now.getFullYear(), now.getMonth(), 0).getDate();
    remDays += prevMonthEnd;
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }

  return { days, hours, mins, secs, years, months, remDays };
}

export const SpecialJourneyExperience: React.FC<SpecialJourneyExperienceProps> = ({
  config,
  initialMessages,
  onMessageAdded,
  onComplete,
}) => {
  const [stepIdx, setStepIdx] = useState(0);
  const step = STEPS[stepIdx];

  // Auto-detect scroll overflow so we only show a subtle scroll hint when content truly exceeds the card!
  const bodyScrollRef = useRef<HTMLDivElement>(null);
  const [showScrollHint, setShowScrollHint] = useState(false);

  const checkOverflow = useCallback(() => {
    const el = bodyScrollRef.current;
    if (!el) {
      setShowScrollHint(false);
      return;
    }
    const more = el.scrollHeight - el.clientHeight - el.scrollTop > 10;
    setShowScrollHint(more);
  }, []);

  // Step 1: Keypad Gate state
  const targetCode = useMemo(
    () => (config.gate_code || '582024').replace(/\D/g, '') || '582024',
    [config.gate_code]
  );
  const [enteredCode, setEnteredCode] = useState('');
  const [gateUnlocked, setGateUnlocked] = useState(false);
  const [gateShake, setGateShake] = useState(false);
  const [gateWrongMsg, setGateWrongMsg] = useState(false);

  // Step 2: Live cosmic counter state
  const startDate = useMemo(() => parseIsoStartDate(config.start_date), [config.start_date]);
  const [now, setNow] = useState(() => new Date());

  // Step 3: Heart constellation state (heart stays hidden until at least 8 stars are revealed!)
  const reasons = config.star_reasons.length > 0 ? config.star_reasons : [];
  const starPts = useMemo(() => getHeartStarPoints(reasons.length), [reasons.length]);
  const [revealedIds, setRevealedIds] = useState<string[]>([]);
  const [activeReasonIdx, setActiveReasonIdx] = useState<number | null>(null);
  const heartThreshold = Math.min(8, reasons.length);
  const heartRevealed = revealedIds.length >= heartThreshold && reasons.length > 0;
  const allStarsRevealed = reasons.length > 0 && revealedIds.length >= reasons.length;

  // Step 5: Multi-chat state
  const chatThreads =
    config.chat_threads && config.chat_threads.length > 0
      ? config.chat_threads
      : DEFAULT_CHAT_THREADS();
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [messages, setMessages] = useState<JourneyMessage[]>(initialMessages);
  const [senderSide, setSenderSide] = useState<'one' | 'two'>('two');
  const [msgText, setMsgText] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);

  // Step 6: Gift box state
  const [giftOpened, setGiftOpened] = useState(false);
  const [burstHearts, setBurstHearts] = useState<
    { id: number; dx: number; dy: number; size: number; color: string }[]
  >([]);

  useEffect(() => {
    setMessages(initialMessages);
  }, [initialMessages]);

  useEffect(() => {
    if (bodyScrollRef.current) bodyScrollRef.current.scrollTop = 0;
    const t = window.setTimeout(checkOverflow, 80);
    window.addEventListener('resize', checkOverflow);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('resize', checkOverflow);
    };
  }, [step, activeChatId, giftOpened, checkOverflow]);

  useEffect(() => {
    if (step === 'gate') {
      analyticsTracker.logExpansionEvent('journey_gate_opened', 'special_journey');
    } else {
      analyticsTracker.logExpansionEvent('journey_chapter_viewed', 'special_journey', {
        chapter: step,
      });
    }
  }, [step]);

  useEffect(() => {
    if (step !== 'counter') return;
    setNow(new Date());
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, [step]);

  useEffect(() => {
    if (step === 'messages' && activeChatId) {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, step, activeChatId]);

  const submitCode = useCallback(
    (code: string) => {
      if (gateUnlocked) return;
      const isCorrect = code === targetCode;
      analyticsTracker.logExpansionEvent('journey_gate_attempt', 'special_journey', {
        is_correct: isCorrect,
      });
      if (isCorrect) {
        setGateUnlocked(true);
        setGateWrongMsg(false);
        audioEngine.playSfx('yes_celebration');
        analyticsTracker.logExpansionEvent('journey_gate_unlocked', 'special_journey');
        window.setTimeout(() => setStepIdx(1), 650);
      } else {
        setGateWrongMsg(true);
        setGateShake(true);
        audioEngine.playSfx('button_click');
        window.setTimeout(() => {
          setGateShake(false);
          setEnteredCode('');
        }, 460);
      }
    },
    [gateUnlocked, targetCode]
  );

  const handleDigit = useCallback(
    (digit: string) => {
      if (gateUnlocked) return;
      audioEngine.playSfx('button_click');
      setGateWrongMsg(false);
      setEnteredCode((prev) => {
        if (prev.length >= targetCode.length) return prev;
        const next = prev + digit;
        if (next.length === targetCode.length) {
          window.setTimeout(() => submitCode(next), 90);
        }
        return next;
      });
    },
    [gateUnlocked, targetCode.length, submitCode]
  );

  useEffect(() => {
    if (step !== 'gate' || gateUnlocked) return;
    const onKey = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) handleDigit(e.key);
      else if (e.key === 'Backspace') setEnteredCode((p) => p.slice(0, -1));
      else if (e.key === 'Enter' && enteredCode.length > 0) submitCode(enteredCode);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [step, gateUnlocked, handleDigit, submitCode, enteredCode]);

  const handleTapStar = (idx: number) => {
    const r = reasons[idx];
    if (!r) return;
    audioEngine.playSfx('hearts');
    setActiveReasonIdx(idx);
    setRevealedIds((prev) => {
      if (prev.includes(r.id)) return prev;
      analyticsTracker.logExpansionEvent('journey_star_revealed', 'special_journey', {
        star_index: idx + 1,
        total_stars: reasons.length,
      });
      return [...prev, r.id];
    });
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeChatId || !msgText.trim() || sendingMsg) return;
    setSendingMsg(true);
    try {
      const senderName = senderSide === 'one' ? config.sender_one_name : config.sender_two_name;
      const saved = await addJourneyMessage({
        chat_id: activeChatId,
        sender_side: senderSide,
        sender_name: senderName,
        body: msgText,
      });
      setMessages((prev) => [...prev, saved]);
      onMessageAdded(saved);
      setMsgText('');
      audioEngine.playSfx('hearts');
      analyticsTracker.logExpansionEvent('journey_message_sent', 'special_journey', {
        sender_side: senderSide,
        chat_id: activeChatId,
      });
    } finally {
      setSendingMsg(false);
    }
  };

  const handleOpenGift = () => {
    if (giftOpened) return;
    setGiftOpened(true);
    audioEngine.playSfx('yes_celebration');
    analyticsTracker.logExpansionEvent('journey_gift_opened', 'special_journey');
    const colors = ['#f2d37a', '#f4a2b8', '#d9486b', '#ffe8a6', '#ffffff'];
    setBurstHearts(
      Array.from({ length: 18 }, (_, i) => {
        const ang = (i / 18) * Math.PI * 2;
        const dist = 56 + (i % 3) * 26;
        return {
          id: i,
          dx: Math.cos(ang) * dist,
          dy: Math.sin(ang) * dist - 18,
          size: 13 + (i % 3) * 4,
          color: colors[i % colors.length],
        };
      })
    );
  };

  const handleFinish = () => {
    audioEngine.playSfx('button_click');
    analyticsTracker.logExpansionEvent('journey_completed', 'special_journey');
    onComplete();
  };

  const elapsed = computeFullElapsed(startDate, now);
  const secAngle = ((elapsed.secs / 60) * 360 - 90) * (Math.PI / 180);
  const monthAngle = (((elapsed.months + elapsed.remDays / 30) / 12) * 360 - 90) * (Math.PI / 180);
  const hourAngle = (((elapsed.hours % 12) / 12) * 360 - 90) * (Math.PI / 180);

  const cometX = 110 + Math.cos(secAngle) * 86;
  const cometY = 110 + Math.sin(secAngle) * 86;
  const moonX = 110 + Math.cos(monthAngle) * 66;
  const moonY = 110 + Math.sin(monthAngle) * 66;
  const planetX = 110 + Math.cos(hourAngle) * 46;
  const planetY = 110 + Math.sin(hourAngle) * 46;

  const activeThread = chatThreads.find((c) => c.id === activeChatId) || null;
  const activeMessages = activeChatId
    ? messages.filter((m) => (m.chat_id || 'general') === activeChatId)
    : [];

  return (
    /* Opaque velvet vignette (NO backdrop-blur!) -> zero lag on phones! */
    <div
      dir="rtl"
      className="pointer-events-auto fixed inset-0 z-20 flex items-center justify-center bg-[#120309]/92 px-3 py-2 safe-area-pad"
      style={{ fontFamily: "'Amiri', 'Cormorant Garamond', Georgia, serif" }}
    >
      {/* Compact keepsake card tuned so EVERYTHING fits cleanly on landscape phones WITHOUT scrolling! */}
      <div className="relative flex max-h-[82dvh] w-full max-w-[440px] flex-col overflow-hidden rounded-3xl border border-gold-400/50 bg-[#1f0711] shadow-[0_18px_50px_rgba(0,0,0,0.85)] sm:max-w-[475px]">
        {/* Compact Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-gold-400/20 px-4 py-1.5">
          <div dir="ltr" className="flex items-center gap-1 text-gold-300">
            <Sparkles className="h-3 w-3" />
            <span className="text-[11px] font-semibold tabular-nums text-gold-200/90">
              {stepIdx + 1} / {STEPS.length}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            {STEPS.map((s, idx) => (
              <button
                key={s}
                type="button"
                disabled={idx > 0 && !gateUnlocked}
                onClick={() => {
                  setActiveChatId(null);
                  setStepIdx(idx);
                }}
                aria-label={`Step ${idx + 1}`}
                className={`h-1.5 rounded-full transition-all duration-200 ${
                  idx === stepIdx
                    ? 'w-5 bg-gold-300'
                    : idx < stepIdx || (gateUnlocked && idx > 0)
                    ? 'w-1.5 bg-gold-400/55'
                    : 'w-1.5 bg-cream-200/20'
                }`}
              />
            ))}
          </div>
          <div className="w-8" />
        </div>

        {/* Inner Body (compact, zero scrolling needed on standard chapters!) */}
        <div
          ref={bodyScrollRef}
          onScroll={checkOverflow}
          className="luxury-scroll relative flex-1 overflow-y-auto px-3.5 py-2 sm:px-5 sm:py-3"
        >
          {/* ================= 1. COMPACT KEYPAD (fits 100% without scrolling!) ================= */}
          {step === 'gate' && (
            <div className="grid grid-cols-[1fr_auto] items-center gap-3 sm:gap-5">
              <div className="flex flex-col items-center text-center">
                <div
                  className={`flex h-9 w-9 items-center justify-center rounded-full border transition ${
                    gateUnlocked
                      ? 'border-emerald-300 bg-emerald-500/20 text-emerald-200 scale-105'
                      : 'border-gold-300/70 bg-gold-400/15 text-gold-200'
                  }`}
                >
                  {gateUnlocked ? <Unlock className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
                </div>
                <h2 className="mt-1 text-xl font-bold leading-tight gold-text">
                  {config.gate_title}
                </h2>
                <p className="text-[11px] text-cream-200/80">{config.gate_subtitle}</p>

                <div
                  dir="ltr"
                  className={`mt-2 flex items-center justify-center gap-1 ${
                    gateShake ? 'opacity-65' : ''
                  }`}
                >
                  {Array.from({ length: targetCode.length }).map((_, i) => {
                    const ch = enteredCode[i];
                    return (
                      <div
                        key={i}
                        className={`flex h-7 w-6 items-center justify-center rounded-md border text-xs font-bold tabular-nums sm:h-8 sm:w-7 ${
                          gateUnlocked
                            ? 'border-emerald-300 bg-emerald-500/20 text-emerald-100'
                            : ch
                            ? 'border-gold-300 bg-gold-400/20 text-gold-100'
                            : 'border-gold-400/30 bg-[#14040a] text-cream-300/30'
                        }`}
                      >
                        {ch ?? '•'}
                      </div>
                    );
                  })}
                </div>

                {config.gate_hint && (
                  <p className="mt-1.5 rounded-xl border border-gold-400/25 bg-[#2a0a16] px-2 py-0.5 text-[10px] leading-snug text-gold-200/90">
                    {config.gate_hint}
                  </p>
                )}
                {gateWrongMsg && (
                  <p className="mt-1 text-[10px] font-medium text-rose-300">جربي تاني 💕</p>
                )}
                {gateUnlocked && (
                  <p className="mt-1 text-[11px] font-semibold text-emerald-200">أيوة هو ده ❤️✨</p>
                )}
              </div>

              <div dir="ltr" className="grid w-40 grid-cols-3 gap-1.5 sm:w-44">
                {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => handleDigit(d)}
                    className="h-9 rounded-xl border border-gold-400/30 bg-[#2e0c1a] text-sm font-semibold text-cream-50 active:scale-95 active:bg-gold-400/25"
                  >
                    {d}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    setEnteredCode('');
                    setGateWrongMsg(false);
                  }}
                  className="h-9 rounded-xl border border-gold-400/20 bg-[#16050c] text-[10px] text-cream-300/80 active:scale-95"
                >
                  مسح
                </button>
                <button
                  type="button"
                  onClick={() => handleDigit('0')}
                  className="h-9 rounded-xl border border-gold-400/30 bg-[#2e0c1a] text-sm font-semibold text-cream-50 active:scale-95 active:bg-gold-400/25"
                >
                  0
                </button>
                <button
                  type="button"
                  onClick={() => setEnteredCode((p) => p.slice(0, -1))}
                  aria-label="Backspace"
                  className="flex h-9 items-center justify-center rounded-xl border border-gold-400/20 bg-[#16050c] text-gold-200 active:scale-95"
                >
                  <Delete className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* ================= 2. CELESTIAL "بدايتنا" (side-by-side, zero scroll!) ================= */}
          {step === 'counter' && (
            <div className="flex items-center justify-center gap-3 sm:gap-5">
              <div className="shrink-0">
                <svg viewBox="0 0 220 220" className="h-36 w-36 sm:h-44 sm:w-44">
                  {[
                    [26, 36], [190, 32], [30, 174], [194, 172], [110, 12], [18, 108], [202, 114],
                  ].map(([sx, sy], i) => (
                    <circle key={i} cx={sx} cy={sy} r={i % 2 ? 1.5 : 1} fill="#ffe9a6" opacity="0.65" />
                  ))}
                  <circle cx="110" cy="110" r="86" fill="none" stroke="rgba(250,224,143,0.18)" strokeDasharray="3 4" />
                  <circle cx="110" cy="110" r="66" fill="none" stroke="rgba(244,182,199,0.28)" strokeWidth="1" />
                  <circle cx="110" cy="110" r="46" fill="none" stroke="rgba(212,175,55,0.38)" strokeWidth="1" />
                  <circle cx="110" cy="110" r="32" fill="rgba(242,196,90,0.16)" />
                  <circle cx="110" cy="110" r="26" fill="#2c0b17" stroke="#f2d37a" strokeWidth="1.5" />
                  <text
                    x="110"
                    y="108"
                    textAnchor="middle"
                    fill="#fce59d"
                    fontSize="17"
                    fontWeight="bold"
                    fontFamily="system-ui, sans-serif"
                  >
                    {elapsed.days}
                  </text>
                  <text
                    x="110"
                    y="123"
                    textAnchor="middle"
                    fill="#fbf2dc"
                    fontSize="8.5"
                    fontFamily="'Amiri', serif"
                  >
                    يوم سوا
                  </text>
                  <g transform={`translate(${planetX}, ${planetY})`}>
                    <ellipse rx="10" ry="3.2" fill="none" stroke="#f2d37a" strokeWidth="1.4" transform="rotate(-20)" />
                    <circle r="5.5" fill="#d48aa2" stroke="#ffe7c2" strokeWidth="0.6" />
                  </g>
                  <g transform={`translate(${moonX}, ${moonY})`}>
                    <circle r="6.5" fill="#ffeaa7" />
                    <circle cx="2.5" cy="-1.5" r="5.5" fill="#1f0711" />
                  </g>
                  <g transform={`translate(${cometX}, ${cometY})`}>
                    <circle r="5.5" fill="rgba(255,233,158,0.28)" />
                    <circle r="2.8" fill="#fff8d6" />
                  </g>
                </svg>
              </div>

              <div className="flex flex-1 flex-col items-center text-center">
                <h2 className="text-2xl font-bold leading-none gold-text">{config.counter_title}</h2>
                <p className="mt-1 text-[11px] leading-snug text-cream-200/80">
                  {config.counter_subtitle}
                </p>

                <div className="mt-2.5 grid w-full grid-cols-3 gap-1 text-center">
                  <div className="rounded-xl border border-gold-400/25 bg-[#2a0a16] px-1 py-1.5">
                    <p className="text-sm font-bold text-gold-200 tabular-nums">🪐 {elapsed.years}</p>
                    <p className="text-[9px] text-cream-200/80">
                      {elapsed.years === 1 ? 'دورة شمس' : 'دورات شمس'}
                    </p>
                  </div>
                  <div className="rounded-xl border border-gold-400/25 bg-[#2a0a16] px-1 py-1.5">
                    <p className="text-sm font-bold text-gold-200 tabular-nums">🌙 {elapsed.months}</p>
                    <p className="text-[9px] text-cream-200/80">
                      {elapsed.months === 1 ? 'قمر' : 'أقمار'}
                    </p>
                  </div>
                  <div className="rounded-xl border border-gold-400/25 bg-[#2a0a16] px-1 py-1.5">
                    <p className="text-sm font-bold text-gold-200 tabular-nums">✨ {elapsed.remDays}</p>
                    <p className="text-[9px] text-cream-200/80">
                      {elapsed.remDays === 1 ? 'نجمة' : 'نجوم'}
                    </p>
                  </div>
                </div>

                <p
                  dir="ltr"
                  className="mt-2 rounded-full border border-gold-400/25 bg-[#15040b] px-2.5 py-0.5 text-[11px] font-medium tabular-nums text-gold-100"
                >
                  {String(elapsed.hours).padStart(2, '0')}h : {String(elapsed.mins).padStart(2, '0')}m :{' '}
                  {String(elapsed.secs).padStart(2, '0')}s
                </p>
              </div>
            </div>
          )}

          {/* ================= 3. SECRET HEART CONSTELLATION ("تدري؟") — hidden until 8+ stars! ================= */}
          {step === 'stars' && (
            <div className="grid grid-cols-[1.08fr_1fr] items-center gap-3">
              <div className="relative rounded-2xl border border-gold-400/25 bg-[#0e030f] p-1">
                <svg viewBox="0 0 260 220" className="mx-auto h-36 w-full sm:h-40">
                  {/* Decoy starry night scatter shown BEFORE 8 stars are revealed */}
                  {!heartRevealed &&
                    DECOY_STARS.map((d, i) => (
                      <circle
                        key={`decoy-${i}`}
                        cx={d.x}
                        cy={d.y}
                        r={d.r}
                        fill="#f5e7cb"
                        opacity={0.42}
                      />
                    ))}

                  {/* Heart blueprint & glowing lines ONLY appear once 8+ stars are touched! */}
                  {heartRevealed && (
                    <path
                      d={HEART_GUIDE_PATH}
                      fill={allStarsRevealed ? 'rgba(217,72,107,0.22)' : 'rgba(217,72,107,0.06)'}
                      stroke="rgba(250,224,143,0.4)"
                      strokeWidth="1.4"
                      strokeDasharray={allStarsRevealed ? undefined : '3 4'}
                    />
                  )}

                  {heartRevealed &&
                    starPts.map((pt, i) => {
                      const nextIdx = (i + 1) % starPts.length;
                      const next = starPts[nextIdx];
                      const bothLit =
                        revealedIds.includes(reasons[i]?.id) &&
                        revealedIds.includes(reasons[nextIdx]?.id);
                      if (!bothLit) return null;
                      return (
                        <line
                          key={`ln-${i}`}
                          x1={pt.x}
                          y1={pt.y}
                          x2={next.x}
                          y2={next.y}
                          stroke="#fae08f"
                          strokeWidth={allStarsRevealed ? 2.6 : 2}
                          strokeLinecap="round"
                        />
                      );
                    })}

                  {/* Tappable Glowing Stars */}
                  {starPts.map((pt, i) => {
                    const r = reasons[i];
                    if (!r) return null;
                    const isLit = revealedIds.includes(r.id);
                    const isCurrent = activeReasonIdx === i;
                    return (
                      <g key={r.id} onClick={() => handleTapStar(i)} className="cursor-pointer">
                        <circle
                          cx={pt.x}
                          cy={pt.y}
                          r={isCurrent ? 16 : 13}
                          fill={isLit ? 'rgba(250,224,143,0.28)' : 'rgba(255,255,255,0.05)'}
                        />
                        <circle
                          cx={pt.x}
                          cy={pt.y}
                          r={isCurrent ? 6.8 : isLit ? 5.6 : 4.6}
                          fill={isLit ? '#ffe99e' : '#f4d9e4'}
                          stroke="#fff8e1"
                          strokeWidth={isCurrent ? 1.8 : 0.7}
                        />
                      </g>
                    );
                  })}
                </svg>
                <p className="pb-0.5 text-center text-[10px] text-gold-200/80">
                  {revealedIds.length} / {reasons.length}{' '}
                  {allStarsRevealed
                    ? '· اكتمل قلبنا ❤️'
                    : heartRevealed
                    ? '· شوفي الشكل! كملي ✨'
                    : '· اضغطي على النجوم'}
                </p>
              </div>

              <div className="flex flex-col items-center text-center">
                <h2 className="text-xl font-bold leading-none gold-text">{config.stars_title}</h2>
                <p className="mt-1 text-[10px] leading-snug text-cream-200/80">
                  {config.stars_subtitle}
                </p>
                <div className="mt-2.5 flex min-h-[70px] w-full items-center justify-center rounded-xl border border-gold-400/30 bg-[#2a0a16] px-2.5 py-2">
                  {activeReasonIdx !== null && reasons[activeReasonIdx] ? (
                    <p className="text-xs leading-relaxed text-gold-100 sm:text-sm">
                      “{reasons[activeReasonIdx].text}”
                    </p>
                  ) : (
                    <p className="text-[11px] italic text-cream-300/65">
                      اضغطي على أي نجمة ✨
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ================= 4. TIMELINE (compact + automatic scroll hint!) ================= */}
          {step === 'timeline' && (
            <div className="space-y-1.5">
              <div className="text-center">
                <h2 className="text-lg font-bold gold-text">{config.timeline_title}</h2>
                <p className="text-[10px] text-cream-200/80">{config.timeline_subtitle}</p>
              </div>
              <div className="relative space-y-1.5 pr-4 before:absolute before:right-[5px] before:top-2 before:bottom-2 before:w-[2px] before:bg-gold-400/35">
                {config.timeline_events.map((ev) => (
                  <div
                    key={ev.id}
                    className="relative rounded-xl border border-gold-400/25 bg-[#2a0a16] px-3 py-1.5"
                  >
                    <span className="absolute -right-[14px] top-2.5 h-2.5 w-2.5 rounded-full border-2 border-gold-200 bg-[#1f0711]" />
                    <div className="flex flex-wrap items-center justify-between gap-1">
                      <h3 className="text-xs font-bold text-gold-100 sm:text-sm">{ev.title}</h3>
                      <span className="rounded-full border border-gold-400/30 bg-[#16050c] px-2 py-0.5 text-[9px] text-gold-200">
                        {ev.date}
                      </span>
                    </div>
                    {ev.description && (
                      <p className="mt-0.5 text-[11px] leading-snug text-cream-200/85">
                        {ev.description}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ================= 5. MULTIPLE SEPARATE CHATS ================= */}
          {step === 'messages' && !activeThread && (
            <div className="space-y-1.5">
              <div className="text-center">
                <h2 className="flex items-center justify-center gap-1.5 text-lg font-bold gold-text">
                  <MessageCircle className="h-4 w-4 text-gold-300" />
                  {config.messages_title}
                </h2>
                <p className="text-[10px] text-cream-200/80">{config.messages_subtitle}</p>
              </div>
              <div className="space-y-1.5 pt-0.5">
                {chatThreads.map((ch) => {
                  const count = messages.filter((m) => (m.chat_id || 'general') === ch.id).length;
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => setActiveChatId(ch.id)}
                      className="flex w-full items-center justify-between rounded-xl border border-gold-400/30 bg-[#2a0a16] px-3 py-2 text-right transition hover:border-gold-300 active:scale-[0.98]"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-gold-100 sm:text-sm">
                          {ch.title}
                        </p>
                        {ch.subtitle && (
                          <p className="truncate text-[10px] text-cream-300/70">{ch.subtitle}</p>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-1 text-gold-200">
                        <span className="rounded-full bg-[#15040b] px-2 py-0.5 text-[10px] tabular-nums">
                          {count}
                        </span>
                        <ChevronLeft className="h-3.5 w-3.5" />
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {step === 'messages' && activeThread && (
            <div className="flex h-[54dvh] max-h-[250px] flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setActiveChatId(null)}
                  className="inline-flex items-center gap-1 rounded-full border border-gold-400/35 bg-[#15040b] px-2.5 py-0.5 text-[10px] font-medium text-gold-200"
                >
                  <ArrowRight className="h-3 w-3" /> كل الشاتات
                </button>
                <span className="truncate text-xs font-bold text-gold-100">{activeThread.title}</span>
              </div>

              <div className="flex justify-center">
                <div className="flex rounded-full border border-gold-400/30 bg-[#15040b] p-0.5 text-[10px]">
                  <button
                    type="button"
                    onClick={() => setSenderSide('one')}
                    className={`rounded-full px-3 py-0.5 font-semibold ${
                      senderSide === 'one' ? 'bg-gold-400 text-burgundy-950' : 'text-cream-200/80'
                    }`}
                  >
                    {config.sender_one_name}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSenderSide('two')}
                    className={`rounded-full px-3 py-0.5 font-semibold ${
                      senderSide === 'two' ? 'bg-blush-300 text-burgundy-950' : 'text-cream-200/80'
                    }`}
                  >
                    {config.sender_two_name}
                  </button>
                </div>
              </div>

              <div className="luxury-scroll flex-1 space-y-1.5 overflow-y-auto rounded-xl border border-gold-400/20 bg-[#14040a] p-2">
                {activeMessages.length === 0 ? (
                  <p className="py-4 text-center text-[10px] italic text-cream-300/60">
                    لسه مفيش رسايل هنا — اكتبي أول رسالة 💌
                  </p>
                ) : (
                  activeMessages.map((m) => {
                    const isOne = m.sender_side === 'one';
                    return (
                      <div key={m.id} className={`flex ${isOne ? 'justify-start' : 'justify-end'}`}>
                        <div
                          className={`max-w-[85%] rounded-xl px-2.5 py-1 text-xs ${
                            isOne
                              ? 'rounded-tr-sm border border-gold-400/35 bg-[#350d1d] text-cream-50'
                              : 'rounded-tl-sm border border-blush-300/35 bg-[#4a182d] text-cream-50'
                          }`}
                        >
                          <p className={`text-[9px] font-bold ${isOne ? 'text-gold-300' : 'text-blush-200'}`}>
                            {m.sender_name}
                          </p>
                          <p dir="auto" className="leading-snug">
                            {m.body}
                          </p>
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={chatEndRef} />
              </div>

              <form onSubmit={(e) => void handleSendMessage(e)} className="flex items-center gap-1.5">
                <input
                  type="text"
                  dir="auto"
                  value={msgText}
                  onChange={(e) => setMsgText(e.target.value)}
                  placeholder="اكتبي رسالة..."
                  className="flex-1 rounded-full border border-gold-400/35 bg-[#14040a] px-3 py-1 text-xs text-cream-100 placeholder:text-cream-300/45 focus:border-gold-300 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={sendingMsg || !msgText.trim()}
                  className="inline-flex shrink-0 items-center gap-1 rounded-full bg-gradient-to-b from-gold-300 to-gold-500 px-3 py-1 text-xs font-bold text-burgundy-950 disabled:opacity-40"
                >
                  <Send className="h-3 w-3" />
                  <span>إرسال ❤️</span>
                </button>
              </form>
            </div>
          )}

          {/* ================= 6. SURPRISE GIFT BOX (fits 100% without scroll!) ================= */}
          {step === 'gift' && (
            <div className="relative flex flex-col items-center gap-2 py-1 text-center">
              <h2 className="text-xl font-bold gold-text">{config.gift_title}</h2>
              {!giftOpened ? (
                <>
                  <p className="text-[11px] text-cream-200/80">{config.gift_subtitle}</p>
                  <button
                    type="button"
                    onClick={handleOpenGift}
                    aria-label="Open gift box"
                    className="group relative mt-1 flex flex-col items-center active:scale-95"
                  >
                    <div className="relative z-10 h-5 w-24 rounded-lg border-2 border-gold-300 bg-gradient-to-b from-burgundy-700 to-burgundy-900">
                      <span className="absolute inset-y-0 left-1/2 w-3.5 -translate-x-1/2 bg-gradient-to-r from-gold-500 via-gold-300 to-gold-500" />
                    </div>
                    <div className="relative -mt-0.5 flex h-16 w-20 items-center justify-center rounded-b-xl border-2 border-t-0 border-gold-300 bg-gradient-to-b from-burgundy-800 to-burgundy-950">
                      <span className="absolute inset-y-0 left-1/2 w-3.5 -translate-x-1/2 bg-gradient-to-r from-gold-500 via-gold-300 to-gold-500" />
                      <span className="absolute inset-x-0 top-1/2 h-3 -translate-y-1/2 bg-gradient-to-b from-gold-500 via-gold-300 to-gold-500" />
                      <Gift className="relative z-10 h-5 w-5 text-gold-100" />
                    </div>
                  </button>
                </>
              ) : (
                <div className="relative flex items-center justify-center gap-3">
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-visible">
                    {burstHearts.map((h) => (
                      <Heart
                        key={h.id}
                        fill={h.color}
                        stroke="none"
                        style={{
                          width: h.size,
                          height: h.size,
                          transform: `translate(${h.dx}px, ${h.dy}px)`,
                          opacity: 0,
                          transition: 'transform 1s ease-out, opacity 1.1s ease-out',
                        }}
                        className="absolute animate-ping"
                      />
                    ))}
                  </div>
                  {config.gift_photo_url ? (
                    <img
                      src={config.gift_photo_url}
                      alt={config.gift_title}
                      className="max-h-32 w-auto rounded-xl border-2 border-gold-300/80 object-cover shadow-gold"
                    />
                  ) : (
                    <div className="flex h-24 w-24 shrink-0 items-center justify-center rounded-xl border-2 border-gold-300/70 bg-[#2a0a16]">
                      <Heart className="h-10 w-10 text-blush-300" fill="currentColor" />
                    </div>
                  )}
                  <p dir="auto" className="max-w-[220px] text-right text-sm leading-relaxed text-gold-100">
                    {config.gift_caption}
                  </p>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Automatic subtle scroll cue — appears ONLY when content truly overflows! */}
        {showScrollHint && (
          <div className="pointer-events-none flex shrink-0 items-center justify-center gap-1 bg-gradient-to-t from-[#1f0711] via-[#1f0711]/90 to-transparent py-0.5 text-[10px] font-medium text-gold-200">
            <ChevronDown className="h-3 w-3 animate-bounce" />
            <span>اسحبي لأسفل للمزيد</span>
          </div>
        )}

        {/* Compact Bottom Navigation */}
        <div className="flex shrink-0 items-center justify-between border-t border-gold-400/20 px-4 py-1.5">
          <button
            type="button"
            disabled={stepIdx === 0}
            onClick={() => {
              setActiveChatId(null);
              setStepIdx((i) => Math.max(0, i - 1));
            }}
            className="inline-flex items-center gap-1 rounded-full border border-gold-400/30 bg-[#15040b] px-3 py-1 text-[11px] font-medium text-cream-200 disabled:opacity-30"
          >
            <ArrowRight className="h-3 w-3" />
            <span>السابق</span>
          </button>

          {stepIdx < STEPS.length - 1 ? (
            <button
              type="button"
              disabled={step === 'gate' && !gateUnlocked}
              onClick={() => {
                setActiveChatId(null);
                setStepIdx((i) => Math.min(STEPS.length - 1, i + 1));
              }}
              className="inline-flex items-center gap-1 rounded-full bg-gradient-to-b from-gold-300 to-gold-500 px-4 py-1 text-[11px] font-bold text-burgundy-950 active:scale-95 disabled:opacity-35"
            >
              <span>التالي</span>
              <ArrowLeft className="h-3 w-3" />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleFinish}
              className="inline-flex items-center gap-1 rounded-full bg-gradient-to-b from-gold-300 to-gold-500 px-4 py-1.5 text-[11px] font-bold text-burgundy-950 shadow-gold active:scale-95"
            >
              <span>{config.final_button_label}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
