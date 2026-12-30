import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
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
import type { JourneyMessage, SpecialJourneyConfig } from '../types/specialJourney';

interface SpecialJourneyExperienceProps {
  config: SpecialJourneyConfig;
  initialMessages: JourneyMessage[];
  onMessageAdded: (msg: JourneyMessage) => void;
  onComplete: () => void;
}

type StepId = 'gate' | 'counter' | 'stars' | 'timeline' | 'messages' | 'gift';
const STEPS: StepId[] = ['gate', 'counter', 'stars', 'timeline', 'messages', 'gift'];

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

// Compute N evenly distributed points around a classic parametric heart curve inside SVG (viewBox 0 0 320 260)
function buildHeartStarPoints(count: number): { x: number; y: number }[] {
  const n = Math.max(3, count);
  const pts: { x: number; y: number }[] = [];
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2;
    const hx = 16 * Math.pow(Math.sin(t), 3);
    const hy =
      13 * Math.cos(t) -
      5 * Math.cos(2 * t) -
      2 * Math.cos(3 * t) -
      Math.cos(4 * t);
    pts.push({
      x: 160 + hx * 6.9,
      y: 128 - hy * 6.4,
    });
  }
  return pts;
}

export const SpecialJourneyExperience: React.FC<SpecialJourneyExperienceProps> = ({
  config,
  initialMessages,
  onMessageAdded,
  onComplete,
}) => {
  const [stepIdx, setStepIdx] = useState(0);
  const step = STEPS[stepIdx];

  // Step 1: Keypad Gate state
  const targetCode = useMemo(
    () => (config.gate_code || '582024').replace(/\D/g, '') || '582024',
    [config.gate_code]
  );
  const [enteredCode, setEnteredCode] = useState('');
  const [gateUnlocked, setGateUnlocked] = useState(false);
  const [gateShake, setGateShake] = useState(false);
  const [gateWrongMsg, setGateWrongMsg] = useState(false);

  // Step 2: Live counter state
  const startDate = useMemo(() => parseIsoStartDate(config.start_date), [config.start_date]);
  const [now, setNow] = useState(() => new Date());

  // Step 3: Heart constellation state
  const reasons = config.star_reasons.length > 0 ? config.star_reasons : [];
  const starPts = useMemo(() => buildHeartStarPoints(reasons.length), [reasons.length]);
  const [revealedIds, setRevealedIds] = useState<string[]>([]);
  const [activeReasonIdx, setActiveReasonIdx] = useState<number | null>(null);

  // Step 5: Interactive messages state
  const [messages, setMessages] = useState<JourneyMessage[]>(initialMessages);
  const [senderSide, setSenderSide] = useState<'one' | 'two'>('two');
  const [msgText, setMsgText] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);

  // Step 6: Gift box state
  const [giftOpened, setGiftOpened] = useState(false);
  const [burstHearts, setBurstHearts] = useState<{ id: number; dx: number; dy: number; size: number; color: string }[]>([]);

  useEffect(() => {
    setMessages(initialMessages);
  }, [initialMessages]);

  // Log chapter views cleanly
  useEffect(() => {
    if (step === 'gate') {
      analyticsTracker.logExpansionEvent('journey_gate_opened', 'special_journey');
    } else {
      analyticsTracker.logExpansionEvent('journey_chapter_viewed', 'special_journey', {
        chapter: step,
      });
    }
  }, [step]);

  // Live 1-second tick when counter is visible
  useEffect(() => {
    if (step !== 'counter') return;
    setNow(new Date());
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, [step]);

  // Auto-scroll messages list to newest bubble
  useEffect(() => {
    if (step === 'messages') {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, step]);

  const submitCode = useCallback(
    (code: string) => {
      if (gateUnlocked) return;
      const isCorrect = code === targetCode;
      // SECURITY: Never log raw code input — only correctness flag!
      analyticsTracker.logExpansionEvent('journey_gate_attempt', 'special_journey', {
        is_correct: isCorrect,
      });
      if (isCorrect) {
        setGateUnlocked(true);
        setGateWrongMsg(false);
        audioEngine.playSfx('yes_celebration');
        analyticsTracker.logExpansionEvent('journey_gate_unlocked', 'special_journey');
        window.setTimeout(() => setStepIdx(1), 850);
      } else {
        setGateWrongMsg(true);
        setGateShake(true);
        audioEngine.playSfx('button_click');
        window.setTimeout(() => {
          setGateShake(false);
          setEnteredCode('');
        }, 520);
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
          window.setTimeout(() => submitCode(next), 120);
        }
        return next;
      });
    },
    [gateUnlocked, targetCode.length, submitCode]
  );

  // Allow keyboard numbers during keypad step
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
    if (!msgText.trim() || sendingMsg) return;
    setSendingMsg(true);
    try {
      const senderName = senderSide === 'one' ? config.sender_one_name : config.sender_two_name;
      const saved = await addJourneyMessage({
        sender_side: senderSide,
        sender_name: senderName,
        body: msgText,
      });
      setMessages((prev) => [...prev, saved]);
      onMessageAdded(saved);
      setMsgText('');
      audioEngine.playSfx('hearts');
      // SECURITY: Never log raw message body in analytics!
      analyticsTracker.logExpansionEvent('journey_message_sent', 'special_journey', {
        sender_side: senderSide,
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
      Array.from({ length: 24 }, (_, i) => {
        const ang = (i / 24) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
        const dist = 75 + Math.random() * 115;
        return {
          id: i,
          dx: Math.cos(ang) * dist,
          dy: Math.sin(ang) * dist - 40,
          size: 14 + (i % 4) * 5,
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
  const ringRadius = 74;
  const ringCircum = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircum * (1 - elapsed.secs / 60);

  const allStarsRevealed = reasons.length > 0 && revealedIds.length >= reasons.length;

  return (
    <div
      dir="rtl"
      className="pointer-events-auto fixed inset-0 z-25 flex flex-col items-center justify-center bg-burgundy-950/78 px-3 py-3 backdrop-blur-md safe-area-pad"
      style={{ fontFamily: "'Amiri', 'Cormorant Garamond', Georgia, serif" }}
    >
      {/* Subtle floating stars ambience */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {Array.from({ length: 18 }).map((_, i) => (
          <span
            key={i}
            className="absolute rounded-full bg-gold-200/55"
            style={{
              left: `${(i * 23 + 9) % 97}%`,
              top: `${(i * 19 + 7) % 94}%`,
              width: `${2 + (i % 2) * 1.5}px`,
              height: `${2 + (i % 2) * 1.5}px`,
              opacity: 0.25 + (i % 4) * 0.16,
            }}
          />
        ))}
      </div>

      {/* Main Luxury Card */}
      <div className="relative z-10 flex max-h-[84vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-gold-400/45 bg-gradient-to-b from-burgundy-900/95 via-burgundy-950/95 to-[#160409]/98 shadow-luxury">
        {/* Progress Dots Header */}
        <div className="flex items-center justify-between border-b border-gold-400/20 px-4 py-2.5 sm:px-6">
          <div className="flex items-center gap-1.5 text-gold-300">
            <Sparkles className="h-3.5 w-3.5" />
            <span className="text-[11px] font-semibold tracking-wider text-gold-200/90">
              {stepIdx + 1} / {STEPS.length}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            {STEPS.map((s, idx) => (
              <button
                key={s}
                type="button"
                disabled={idx > 0 && !gateUnlocked}
                onClick={() => setStepIdx(idx)}
                aria-label={`Step ${idx + 1}`}
                className={`h-2 rounded-full transition-all duration-300 ${
                  idx === stepIdx
                    ? 'w-6 bg-gold-300'
                    : idx < stepIdx || (gateUnlocked && idx > 0)
                    ? 'w-2 bg-gold-400/55 hover:bg-gold-300/80'
                    : 'w-2 bg-cream-200/20'
                }`}
              />
            ))}
          </div>
          <div className="w-10" />
        </div>

        {/* Dynamic Chapter Content */}
        <div className="luxury-scroll flex-1 overflow-y-auto px-4 py-3 sm:px-6 sm:py-4">
          {/* ================= 1. KEYPAD GATE ================= */}
          {step === 'gate' && (
            <div className="grid grid-cols-1 items-center gap-4 sm:grid-cols-[1fr_auto] sm:gap-7">
              <div className="flex flex-col items-center text-center">
                <div
                  className={`flex h-12 w-12 items-center justify-center rounded-full border-2 transition ${
                    gateUnlocked
                      ? 'border-emerald-300 bg-emerald-500/20 text-emerald-200 scale-110'
                      : 'border-gold-300/70 bg-gold-400/15 text-gold-200'
                  }`}
                >
                  {gateUnlocked ? <Unlock className="h-5 w-5" /> : <Lock className="h-5 w-5" />}
                </div>
                <h2 className="mt-2.5 text-2xl font-bold gold-text sm:text-3xl">
                  {config.gate_title}
                </h2>
                <p className="mt-0.5 text-sm text-cream-200/85 sm:text-base">
                  {config.gate_subtitle}
                </p>

                {/* Code slot display */}
                <div
                  dir="ltr"
                  className={`mt-3 flex items-center justify-center gap-2 transition-transform ${
                    gateShake ? 'animate-pulse text-rose-300' : ''
                  }`}
                >
                  {Array.from({ length: targetCode.length }).map((_, i) => {
                    const ch = enteredCode[i];
                    return (
                      <div
                        key={i}
                        className={`flex h-9 w-8 items-center justify-center rounded-xl border text-lg font-bold tabular-nums transition sm:h-11 sm:w-10 ${
                          gateUnlocked
                            ? 'border-emerald-300 bg-emerald-500/20 text-emerald-100'
                            : ch
                            ? 'border-gold-300 bg-gold-400/20 text-gold-100'
                            : 'border-gold-400/30 bg-burgundy-950/80 text-cream-300/30'
                        }`}
                      >
                        {ch ?? '•'}
                      </div>
                    );
                  })}
                </div>

                {/* Editable hint */}
                {config.gate_hint && (
                  <p className="mt-3 rounded-full border border-gold-400/25 bg-burgundy-900/70 px-3.5 py-1 text-xs text-gold-200/90">
                    {config.gate_hint}
                  </p>
                )}
                {gateWrongMsg && (
                  <p className="mt-2 text-xs font-medium text-rose-300">
                    جربي تاني يا قلبي 💕
                  </p>
                )}
                {gateUnlocked && (
                  <p className="mt-2 text-sm font-semibold text-emerald-200">
                    أيوة هو ده ❤️✨
                  </p>
                )}
              </div>

              {/* Compact Touch Keypad */}
              <div
                dir="ltr"
                className="mx-auto grid w-52 grid-cols-3 gap-2 sm:w-56"
              >
                {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => handleDigit(d)}
                    className="h-11 rounded-2xl border border-gold-400/30 bg-burgundy-900/85 text-lg font-semibold text-cream-50 shadow transition hover:border-gold-300 hover:bg-burgundy-800 active:scale-95 sm:h-12"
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
                  className="h-11 rounded-2xl border border-gold-400/20 bg-burgundy-950/80 text-xs font-medium text-cream-300/80 transition hover:border-gold-400/50 active:scale-95 sm:h-12"
                >
                  مسح
                </button>
                <button
                  type="button"
                  onClick={() => handleDigit('0')}
                  className="h-11 rounded-2xl border border-gold-400/30 bg-burgundy-900/85 text-lg font-semibold text-cream-50 shadow transition hover:border-gold-300 hover:bg-burgundy-800 active:scale-95 sm:h-12"
                >
                  0
                </button>
                <button
                  type="button"
                  onClick={() => setEnteredCode((p) => p.slice(0, -1))}
                  aria-label="Backspace"
                  className="flex h-11 items-center justify-center rounded-2xl border border-gold-400/20 bg-burgundy-950/80 text-gold-200 transition hover:border-gold-400/50 active:scale-95 sm:h-12"
                >
                  <Delete className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {/* ================= 2. CIRCULAR LIVE COUNTER (بدايتنا) ================= */}
          {step === 'counter' && (
            <div className="flex flex-col items-center gap-3 text-center sm:flex-row sm:justify-center sm:gap-8">
              {/* Animated Circular Gold Ring */}
              <div className="relative flex h-44 w-44 shrink-0 items-center justify-center sm:h-52 sm:w-52">
                <svg className="h-full w-full -rotate-90" viewBox="0 0 180 180">
                  <circle
                    cx="90"
                    cy="90"
                    r={ringRadius}
                    fill="none"
                    stroke="rgba(212,175,55,0.18)"
                    strokeWidth="6"
                  />
                  <circle
                    cx="90"
                    cy="90"
                    r={ringRadius}
                    fill="none"
                    stroke="url(#goldRingGrad)"
                    strokeWidth="6"
                    strokeLinecap="round"
                    strokeDasharray={ringCircum}
                    strokeDashoffset={ringOffset}
                    style={{ transition: 'stroke-dashoffset 0.85s linear' }}
                  />
                  <defs>
                    <linearGradient id="goldRingGrad" x1="0" y1="0" x2="1" y2="1">
                      <stop offset="0%" stopColor="#fae29c" />
                      <stop offset="100%" stopColor="#c99f32" />
                    </linearGradient>
                  </defs>
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-4xl font-bold tabular-nums gold-text sm:text-5xl">
                    {elapsed.days}
                  </span>
                  <span className="text-xs font-semibold uppercase tracking-widest text-gold-200/85">
                    يوم سوا
                  </span>
                  <span dir="ltr" className="mt-1 text-sm font-medium tabular-nums text-cream-100/90">
                    {String(elapsed.hours).padStart(2, '0')}:{String(elapsed.mins).padStart(2, '0')}:
                    {String(elapsed.secs).padStart(2, '0')}
                  </span>
                </div>
              </div>

              <div className="flex flex-col items-center sm:items-start sm:text-right">
                <h2 className="text-3xl font-bold gold-text sm:text-4xl">
                  {config.counter_title}
                </h2>
                <p className="mt-1 text-sm text-cream-200/85 sm:text-base">
                  {config.counter_subtitle}
                </p>

                <div className="mt-4 grid grid-cols-3 gap-2.5 text-center">
                  {[
                    { v: elapsed.years, l: elapsed.years === 1 ? 'سنة' : 'سنين' },
                    { v: elapsed.months, l: elapsed.months === 1 ? 'شهر' : 'شهور' },
                    { v: elapsed.remDays, l: 'يوم' },
                  ].map((it) => (
                    <div
                      key={it.l}
                      className="min-w-[68px] rounded-2xl border border-gold-400/30 bg-burgundy-900/75 px-3 py-2"
                    >
                      <p className="text-2xl font-bold tabular-nums text-gold-200">{it.v}</p>
                      <p className="text-[11px] text-cream-200/80">{it.l}</p>
                    </div>
                  ))}
                </div>

                <p className="mt-3 text-xs text-gold-200/75">
                  منذ {config.start_date} ❤️
                </p>
              </div>
            </div>
          )}

          {/* ================= 3. INTERACTIVE HEART CONSTELLATION (تدري؟) ================= */}
          {step === 'stars' && (
            <div className="grid grid-cols-1 items-center gap-3 sm:grid-cols-[1.05fr_1fr] sm:gap-5">
              <div className="relative mx-auto w-full max-w-[330px] rounded-2xl border border-gold-400/25 bg-[#0e0410]/85 p-2">
                <svg viewBox="0 0 320 260" className="w-full h-auto max-h-[210px] sm:max-h-[245px]">
                  {/* Connecting golden heart lines between ALL revealed stars */}
                  {starPts.map((pt, i) => {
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
                        strokeWidth={allStarsRevealed ? 2.8 : 2}
                        strokeLinecap="round"
                        opacity={allStarsRevealed ? 0.95 : 0.72}
                      />
                    );
                  })}

                  {/* Extra delicate guide outline once all revealed */}
                  {allStarsRevealed && (
                    <polygon
                      points={starPts.map((p) => `${p.x},${p.y}`).join(' ')}
                      fill="rgba(217, 72, 107, 0.16)"
                      stroke="none"
                    />
                  )}

                  {/* Glowing tappable star nodes */}
                  {starPts.map((pt, i) => {
                    const r = reasons[i];
                    if (!r) return null;
                    const isLit = revealedIds.includes(r.id);
                    const isCurrent = activeReasonIdx === i;
                    return (
                      <g
                        key={r.id}
                        onClick={() => handleTapStar(i)}
                        className="cursor-pointer"
                      >
                        <circle
                          cx={pt.x}
                          cy={pt.y}
                          r={isCurrent ? 18 : 14}
                          fill={isLit ? 'rgba(250,224,143,0.28)' : 'rgba(255,255,255,0.08)'}
                        />
                        <circle
                          cx={pt.x}
                          cy={pt.y}
                          r={isCurrent ? 7.5 : isLit ? 6.5 : 5.5}
                          fill={isLit ? '#ffe99e' : '#f4d2df'}
                          stroke="#fff8e1"
                          strokeWidth={isCurrent ? 2 : 0.8}
                        />
                      </g>
                    );
                  })}
                </svg>
                <p className="pb-1 text-center text-[11px] text-gold-200/80">
                  {revealedIds.length} / {reasons.length}{' '}
                  {allStarsRevealed ? '· اكتمل القلب ❤️' : '· اضغطي على النجوم المضيئة'}
                </p>
              </div>

              <div className="flex flex-col items-center text-center sm:items-start sm:text-right">
                <h2 className="text-3xl font-bold gold-text sm:text-4xl">
                  {config.stars_title}
                </h2>
                <p className="mt-1 text-xs text-cream-200/80 sm:text-sm">
                  {config.stars_subtitle}
                </p>
                <div className="mt-4 min-h-[88px] w-full rounded-2xl border border-gold-400/30 bg-burgundy-900/75 p-4 flex items-center justify-center">
                  {activeReasonIdx !== null && reasons[activeReasonIdx] ? (
                    <p className="animate-spring-pop text-lg leading-relaxed text-gold-100 sm:text-xl">
                      “{reasons[activeReasonIdx].text}”
                    </p>
                  ) : (
                    <p className="text-sm italic text-cream-300/65">
                      اختاري أول نجمة عشان نرسم القلب سوا ✨
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ================= 4. TIMELINE (اهم التواريخ بتاعتنا) ================= */}
          {step === 'timeline' && (
            <div className="space-y-3">
              <div className="text-center">
                <h2 className="text-3xl font-bold gold-text">{config.timeline_title}</h2>
                <p className="text-xs text-cream-200/80 sm:text-sm">{config.timeline_subtitle}</p>
              </div>
              <div className="relative space-y-2.5 pr-5 before:absolute before:right-[7px] before:top-2 before:bottom-2 before:w-[2px] before:bg-gold-400/35">
                {config.timeline_events.map((ev) => (
                  <div
                    key={ev.id}
                    className="relative rounded-2xl border border-gold-400/25 bg-burgundy-900/75 px-4 py-2.5"
                  >
                    <span className="absolute -right-[18px] top-3.5 h-3 w-3 rounded-full border-2 border-gold-200 bg-burgundy-950" />
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h3 className="text-base font-bold text-gold-100 sm:text-lg">{ev.title}</h3>
                      <span className="rounded-full border border-gold-400/30 bg-burgundy-950 px-2.5 py-0.5 text-[11px] font-semibold text-gold-200">
                        {ev.date}
                      </span>
                    </div>
                    {ev.description && (
                      <p className="mt-1 text-xs leading-relaxed text-cream-200/85 sm:text-sm">
                        {ev.description}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ================= 5. INTERACTIVE MESSAGES ================= */}
          {step === 'messages' && (
            <div className="flex h-full max-h-[58vh] flex-col gap-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="flex items-center gap-1.5 text-2xl font-bold gold-text">
                    <MessageCircle className="h-5 w-5 text-gold-300" />
                    {config.messages_title}
                  </h2>
                  <p className="text-xs text-cream-200/75">{config.messages_subtitle}</p>
                </div>
                {/* Sender toggle */}
                <div className="flex items-center rounded-full border border-gold-400/35 bg-burgundy-950/90 p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setSenderSide('one')}
                    className={`rounded-full px-3 py-1 font-medium transition ${
                      senderSide === 'one'
                        ? 'bg-gold-400 text-burgundy-950'
                        : 'text-cream-200/80'
                    }`}
                  >
                    {config.sender_one_name}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSenderSide('two')}
                    className={`rounded-full px-3 py-1 font-medium transition ${
                      senderSide === 'two'
                        ? 'bg-blush-300 text-burgundy-950'
                        : 'text-cream-200/80'
                    }`}
                  >
                    {config.sender_two_name}
                  </button>
                </div>
              </div>

              {/* Chat Bubbles Scroll */}
              <div className="luxury-scroll flex-1 space-y-2 overflow-y-auto rounded-2xl border border-gold-400/20 bg-burgundy-950/65 p-3 min-h-[120px]">
                {messages.length === 0 ? (
                  <p className="py-6 text-center text-xs italic text-cream-300/60">
                    لسه مفيش رسايل — اكتبي أول رسالة بيننا تحت 💌
                  </p>
                ) : (
                  messages.map((m) => {
                    const isOne = m.sender_side === 'one';
                    return (
                      <div
                        key={m.id}
                        className={`flex ${isOne ? 'justify-start' : 'justify-end'}`}
                      >
                        <div
                          className={`max-w-[82%] rounded-2xl px-3.5 py-2 text-sm shadow ${
                            isOne
                              ? 'rounded-tr-sm border border-gold-400/35 bg-burgundy-800/95 text-cream-50'
                              : 'rounded-tl-sm border border-blush-300/40 bg-[#4b1a30]/95 text-cream-50'
                          }`}
                        >
                          <p
                            className={`text-[10px] font-bold ${
                              isOne ? 'text-gold-300' : 'text-blush-200'
                            }`}
                          >
                            {m.sender_name}
                          </p>
                          <p dir="auto" className="leading-relaxed">
                            {m.body}
                          </p>
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={chatEndRef} />
              </div>

              {/* Message Composer */}
              <form onSubmit={(e) => void handleSendMessage(e)} className="flex items-center gap-2">
                <input
                  type="text"
                  dir="auto"
                  value={msgText}
                  onChange={(e) => setMsgText(e.target.value)}
                  placeholder="اكتبي رسالة..."
                  className="flex-1 rounded-full border border-gold-400/35 bg-burgundy-950 px-4 py-2 text-sm text-cream-100 placeholder:text-cream-300/45 focus:border-gold-300 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={sendingMsg || !msgText.trim()}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-gradient-to-b from-gold-300 to-gold-500 px-4 py-2 text-sm font-bold text-burgundy-950 shadow-gold transition hover:brightness-105 active:scale-95 disabled:opacity-45"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>إرسال ❤️</span>
                </button>
              </form>
            </div>
          )}

          {/* ================= 6. SURPRISE GIFT BOX (مفاجأة صغيرة) ================= */}
          {step === 'gift' && (
            <div className="relative flex flex-col items-center justify-center gap-3 py-2 text-center">
              <h2 className="text-3xl font-bold gold-text">{config.gift_title}</h2>
              {!giftOpened ? (
                <>
                  <p className="text-sm text-cream-200/80">{config.gift_subtitle}</p>
                  <button
                    type="button"
                    onClick={handleOpenGift}
                    aria-label="Open gift box"
                    className="group relative mt-2 flex flex-col items-center transition hover:scale-105 active:scale-95"
                  >
                    {/* Gift lid */}
                    <div className="relative z-10 h-7 w-32 rounded-lg border-2 border-gold-300 bg-gradient-to-b from-burgundy-700 to-burgundy-900 shadow-lg transition-transform duration-300 group-hover:-translate-y-2 group-hover:-rotate-3">
                      <span className="absolute inset-y-0 left-1/2 w-5 -translate-x-1/2 bg-gradient-to-r from-gold-500 via-gold-300 to-gold-500" />
                      <div className="absolute -top-4 left-1/2 flex -translate-x-1/2 gap-0.5">
                        <span className="h-5 w-6 -rotate-12 rounded-full border-[3px] border-gold-300 bg-gold-400/20" />
                        <span className="h-5 w-6 rotate-12 rounded-full border-[3px] border-gold-300 bg-gold-400/20" />
                      </div>
                    </div>
                    {/* Gift base */}
                    <div className="relative -mt-1 flex h-24 w-28 items-center justify-center rounded-b-xl border-2 border-t-0 border-gold-300 bg-gradient-to-b from-burgundy-800 to-burgundy-950 shadow-luxury">
                      <span className="absolute inset-y-0 left-1/2 w-5 -translate-x-1/2 bg-gradient-to-r from-gold-500 via-gold-300 to-gold-500" />
                      <span className="absolute inset-x-0 top-1/2 h-4 -translate-y-1/2 bg-gradient-to-b from-gold-500 via-gold-300 to-gold-500" />
                      <Gift className="relative z-10 h-7 w-7 text-gold-100 drop-shadow" />
                    </div>
                  </button>
                </>
              ) : (
                <div className="relative flex flex-col items-center gap-3">
                  {/* Heart burst particles */}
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
                          transition: 'transform 1.15s cubic-bezier(0.22, 1, 0.36, 1), opacity 1.3s ease',
                        }}
                        className="absolute animate-ping"
                      />
                    ))}
                  </div>

                  <div className="animate-spring-pop flex flex-col items-center gap-2.5 sm:flex-row sm:gap-5">
                    {config.gift_photo_url ? (
                      <img
                        src={config.gift_photo_url}
                        alt={config.gift_title}
                        className="max-h-44 max-w-[230px] rounded-2xl border-2 border-gold-300/80 object-cover shadow-gold-lg sm:max-h-48"
                      />
                    ) : (
                      <div className="flex h-36 w-36 items-center justify-center rounded-2xl border-2 border-gold-300/70 bg-gradient-to-br from-burgundy-800 to-burgundy-950 shadow-gold">
                        <Heart className="h-14 w-14 text-blush-300" fill="currentColor" />
                      </div>
                    )}
                    <p
                      dir="auto"
                      className="max-w-xs text-lg leading-relaxed text-gold-100 sm:text-xl sm:text-right"
                    >
                      {config.gift_caption}
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Bottom Navigation Bar */}
        <div className="flex items-center justify-between border-t border-gold-400/20 px-4 py-2.5 sm:px-6">
          <button
            type="button"
            disabled={stepIdx === 0}
            onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
            className="inline-flex items-center gap-1 rounded-full border border-gold-400/30 bg-burgundy-950/70 px-3.5 py-1.5 text-xs font-medium text-cream-200 transition hover:border-gold-300 disabled:opacity-30"
          >
            <ArrowRight className="h-3.5 w-3.5" />
            <span>السابق</span>
          </button>

          {stepIdx < STEPS.length - 1 ? (
            <button
              type="button"
              disabled={step === 'gate' && !gateUnlocked}
              onClick={() => setStepIdx((i) => Math.min(STEPS.length - 1, i + 1))}
              className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-b from-gold-300 to-gold-500 px-5 py-1.5 text-xs font-bold text-burgundy-950 shadow-gold transition hover:brightness-105 active:scale-95 disabled:opacity-35"
            >
              <span>التالي</span>
              <ArrowLeft className="h-3.5 w-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleFinish}
              className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-b from-gold-300 to-gold-500 px-5 py-2 text-xs font-bold text-burgundy-950 shadow-gold-lg transition hover:scale-105 active:scale-95"
            >
              <span>{config.final_button_label}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
