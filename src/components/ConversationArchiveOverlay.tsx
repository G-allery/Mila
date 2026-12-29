import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, CheckCircle2, Image as ImageIcon, MessageSquare, X } from 'lucide-react';
import type {
  ConversationCollection,
  ConversationMessage,
  ConversationScreenshot,
} from '../types/expansion';

interface ConversationArchiveOverlayProps {
  open: boolean;
  collections: ConversationCollection[];
  messages: ConversationMessage[];
  screenshots: ConversationScreenshot[];
  completionMode: 'end_of_collection' | 'any_open' | 'auto_if_empty';
  alreadyCompleted: boolean;
  onClose: () => void;
  onOpenCollection: (col: ConversationCollection) => void;
  onCloseCollection: (col: ConversationCollection, dwellSec: number) => void;
  onViewScreenshot: (shot: ConversationScreenshot) => void;
  onReachedEnd: (col: ConversationCollection) => void;
  onRoomCompleted: () => void;
}

// Style C: Vintage Archive + Immersive WhatsApp-inspired Chat Reader
// Full Arabic RTL, English LTR, Franco Arabic & emoji support (dir="auto" + plaintext).
// Never displays sample/fabricated messages — only admin-published real content!
export const ConversationArchiveOverlay: React.FC<ConversationArchiveOverlayProps> = ({
  open,
  collections,
  messages,
  screenshots,
  completionMode,
  alreadyCompleted,
  onClose,
  onOpenCollection,
  onCloseCollection,
  onViewScreenshot,
  onReachedEnd,
  onRoomCompleted,
}) => {
  const [activeColId, setActiveColId] = useState<string | null>(null);
  const [activeShot, setActiveShot] = useState<ConversationScreenshot | null>(null);
  const [reachedEndCols, setReachedEndCols] = useState<Set<string>>(new Set());
  const scrollRef = useRef<HTMLDivElement>(null);
  const openedAtRef = useRef<number>(Date.now());

  const activeCol = useMemo(
    () => collections.find((c) => c.id === activeColId) || null,
    [collections, activeColId]
  );

  const colMessages = useMemo(
    () =>
      activeCol
        ? messages
            .filter((m) => m.collection_id === activeCol.id)
            .sort((a, b) => a.display_order - b.display_order)
        : [],
    [messages, activeCol]
  );

  const colScreenshots = useMemo(
    () =>
      activeCol
        ? screenshots
            .filter((s) => s.collection_id === activeCol.id && s.presentation_mode === 'screenshot')
            .sort((a, b) => a.display_order - b.display_order)
        : [],
    [screenshots, activeCol]
  );

  // Auto-complete empty archive ONLY if configured by admin
  useEffect(() => {
    if (!open || alreadyCompleted) return;
    if (collections.length === 0 && completionMode === 'auto_if_empty') {
      onRoomCompleted();
    }
  }, [open, collections.length, completionMode, alreadyCompleted, onRoomCompleted]);

  // If a short collection fits completely without scrolling, mark end reached smoothly
  useEffect(() => {
    if (!activeCol || !open) return;
    const el = scrollRef.current;
    const t = window.setTimeout(() => {
      if (!el || el.scrollHeight <= el.clientHeight + 24) {
        if (!reachedEndCols.has(activeCol.id)) {
          setReachedEndCols((prev) => new Set(prev).add(activeCol.id));
          onReachedEnd(activeCol);
          if (!alreadyCompleted) onRoomCompleted();
        }
      }
    }, 650);
    return () => window.clearTimeout(t);
  }, [activeCol, open, colMessages.length, colScreenshots.length, alreadyCompleted, onReachedEnd, onRoomCompleted, reachedEndCols]);

  if (!open) return null;

  const handleSelectCollection = (col: ConversationCollection) => {
    setActiveColId(col.id);
    openedAtRef.current = Date.now();
    onOpenCollection(col);
    if (completionMode === 'any_open' && !alreadyCompleted) {
      onRoomCompleted();
    }
  };

  const handleBackToGrid = () => {
    if (activeCol) {
      const sec = Math.max(1, Math.round((Date.now() - openedAtRef.current) / 1000));
      onCloseCollection(activeCol, sec);
    }
    setActiveColId(null);
  };

  const handleScroll = () => {
    if (!activeCol || !scrollRef.current) return;
    const el = scrollRef.current;
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 40) {
      if (!reachedEndCols.has(activeCol.id)) {
        setReachedEndCols((prev) => new Set(prev).add(activeCol.id));
        onReachedEnd(activeCol);
        if (!alreadyCompleted) onRoomCompleted();
      }
    }
  };

  return (
    <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-burgundy-950/82 p-3 backdrop-blur-sm safe-area-pad sm:p-6">
      <div className="flex h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-gold-400/55 bg-[#1b080f] shadow-luxury sm:rounded-3xl">
        {/* Top Archive Bar */}
        <div className="flex items-center justify-between border-b border-gold-400/25 bg-burgundy-900/95 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            {activeCol ? (
              <button
                type="button"
                onClick={handleBackToGrid}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-gold-400/35 bg-burgundy-950 text-gold-200 hover:bg-burgundy-800"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
            ) : (
              <MessageSquare className="h-5 w-5 text-gold-300" />
            )}
            <div>
              <h2 className="font-display text-xl font-semibold text-gold-200 sm:text-2xl">
                {activeCol ? activeCol.name : 'The Conversation Archive'}
              </h2>
              <p className="text-[11px] text-cream-200/65">
                {activeCol
                  ? activeCol.description || `${colMessages.length} message(s)`
                  : 'Select a memory collection to read'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {alreadyCompleted && (
              <span className="hidden items-center gap-1 rounded-full border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-1 text-[10px] font-medium text-emerald-200 sm:inline-flex">
                <CheckCircle2 className="h-3 w-3" /> Archive Completed
              </span>
            )}
            <button
              type="button"
              onClick={() => {
                if (activeCol) handleBackToGrid();
                onClose();
              }}
              aria-label="Close archive"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-gold-400/35 bg-burgundy-950 text-cream-100 hover:border-gold-300"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body: Collections Overview OR Immersive WhatsApp Chat View */}
        {!activeCol ? (
          <div className="luxury-scroll flex-1 overflow-y-auto p-4 sm:p-6">
            {collections.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center rounded-2xl border border-dashed border-gold-400/30 p-8 text-center">
                <MessageSquare className="h-10 w-10 text-gold-300/60" />
                <p className="mt-3 font-display text-2xl text-cream-100">
                  No conversations published yet
                </p>
                <p className="mt-1 max-w-sm text-xs text-cream-200/70">
                  Mark can import real WhatsApp messages, `.txt` exports, or screenshots from{' '}
                  <strong>/admin → Conversations</strong>.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    if (!alreadyCompleted) onRoomCompleted();
                  }}
                  className="mt-5 rounded-full border border-gold-400/45 bg-gold-400/15 px-5 py-2 text-xs font-medium text-gold-200 hover:bg-gold-400/25"
                >
                  Mark Archive Explored
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                {collections.map((col) => {
                  const mCount = messages.filter((m) => m.collection_id === col.id).length;
                  const sCount = screenshots.filter((s) => s.collection_id === col.id).length;
                  const done = reachedEndCols.has(col.id);
                  return (
                    <button
                      key={col.id}
                      type="button"
                      onClick={() => handleSelectCollection(col)}
                      className="group flex flex-col items-start justify-between rounded-2xl border border-gold-400/30 bg-burgundy-900/75 p-4 text-left transition hover:border-gold-300/70 hover:bg-burgundy-800/80"
                    >
                      <div className="w-full">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] uppercase tracking-[0.2em] text-gold-300/80">
                            Collection
                          </span>
                          {done && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300" />}
                        </div>
                        <h3 className="mt-1.5 font-display text-2xl font-semibold text-cream-50 group-hover:text-gold-200">
                          {col.name}
                        </h3>
                        {col.description && (
                          <p className="mt-1 line-clamp-2 text-xs text-cream-200/70">
                            {col.description}
                          </p>
                        )}
                      </div>
                      <p className="mt-4 text-[11px] text-gold-200/75">
                        {mCount} message(s){sCount > 0 ? ` · ${sCount} screenshot(s)` : ''}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          <div
            ref={scrollRef}
            onScroll={handleScroll}
            className="luxury-scroll flex-1 overflow-y-auto px-3 py-4 sm:px-6"
            style={{
              background:
                'radial-gradient(circle at 50% 0%, rgba(212,175,55,0.06), transparent 60%), #15060b',
            }}
          >
            {/* Original Screenshots section (when admin selected "Original screenshot" mode) */}
            {colScreenshots.length > 0 && (
              <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
                {colScreenshots.map((sc) => (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => {
                      setActiveShot(sc);
                      onViewScreenshot(sc);
                    }}
                    className="group overflow-hidden rounded-xl border border-gold-400/35 bg-burgundy-950 p-1.5 text-left transition hover:border-gold-300"
                  >
                    <img
                      src={sc.image_url}
                      alt={sc.title || 'Screenshot'}
                      className="h-32 w-full rounded-lg object-cover"
                    />
                    <p className="mt-1.5 flex items-center gap-1 truncate px-1 text-[11px] text-cream-100">
                      <ImageIcon className="h-3 w-3 shrink-0 text-gold-300" />
                      {sc.title || 'Screenshot'}
                    </p>
                  </button>
                ))}
              </div>
            )}

            {/* Recreated WhatsApp-inspired message thread */}
            <div className="mx-auto flex max-w-2xl flex-col gap-1.5">
              {colMessages.map((msg, i) => {
                const prev = colMessages[i - 1];
                const showDate = msg.date_group && (!prev || prev.date_group !== msg.date_group);
                const sameSenderAsPrev =
                  prev && prev.sender === msg.sender && prev.date_group === msg.date_group;

                if (msg.sender_side === 'system') {
                  return (
                    <React.Fragment key={msg.id}>
                      {showDate && (
                        <div className="my-2 flex justify-center">
                          <span className="rounded-full border border-gold-400/25 bg-burgundy-900/90 px-3 py-0.5 text-[10px] font-medium text-gold-200/80">
                            {msg.date_group}
                          </span>
                        </div>
                      )}
                      <div className="my-1.5 flex justify-center">
                        <span className="rounded-lg bg-burgundy-900/70 px-3 py-1 text-center text-[11px] italic text-cream-200/75">
                          {msg.body}
                        </span>
                      </div>
                    </React.Fragment>
                  );
                }

                const isMark = msg.sender_side === 'mark';
                return (
                  <React.Fragment key={msg.id}>
                    {showDate && (
                      <div className="my-2.5 flex justify-center">
                        <span className="rounded-full border border-gold-400/25 bg-burgundy-900/90 px-3.5 py-0.5 text-[10px] font-medium text-gold-200/85">
                          {msg.date_group}
                        </span>
                      </div>
                    )}
                    <div
                      className={`flex ${isMark ? 'justify-end' : 'justify-start'} ${
                        sameSenderAsPrev ? 'mt-0.5' : 'mt-2'
                      }`}
                    >
                      <div
                        className={`max-w-[82%] rounded-2xl px-3.5 py-2 shadow-md sm:max-w-[74%] ${
                          isMark
                            ? 'rounded-tr-sm border border-gold-400/35 bg-[#4f1629] text-cream-50'
                            : 'rounded-tl-sm border border-cream-200/15 bg-[#2a2220] text-cream-50'
                        }`}
                      >
                        {!sameSenderAsPrev && (
                          <p
                            className={`mb-0.5 text-[10px] font-semibold tracking-wide ${
                              isMark ? 'text-gold-300' : 'text-blush-200'
                            }`}
                          >
                            {msg.sender}
                          </p>
                        )}
                        {msg.media_url && msg.media_type === 'image' && (
                          <img
                            src={msg.media_url}
                            alt="Message attachment"
                            className="mb-1.5 max-h-56 w-full rounded-lg object-cover"
                          />
                        )}
                        {msg.media_url && msg.media_type === 'video' && (
                          <video
                            src={msg.media_url}
                            controls
                            playsInline
                            className="mb-1.5 max-h-56 w-full rounded-lg"
                          />
                        )}
                        <p
                          dir="auto"
                          className="whitespace-pre-wrap break-words text-[13.5px] leading-relaxed sm:text-sm"
                          style={{ unicodeBidi: 'plaintext' }}
                        >
                          {msg.body}
                        </p>
                        {msg.sent_at_label && (
                          <p className="mt-1 text-right text-[10px] tabular-nums text-cream-200/55">
                            {msg.sent_at_label}
                          </p>
                        )}
                      </div>
                    </div>
                  </React.Fragment>
                );
              })}

              {colMessages.length === 0 && colScreenshots.length === 0 && (
                <p className="py-12 text-center text-xs text-cream-300/60">
                  This collection has no published messages yet.
                </p>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Fullscreen original screenshot lightbox */}
      {activeShot && (
        <div
          onClick={() => setActiveShot(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4"
        >
          <img
            src={activeShot.image_url}
            alt={activeShot.title || 'Screenshot'}
            className="max-h-[90vh] max-w-[92vw] rounded-xl border border-gold-400/50 object-contain"
          />
        </div>
      )}
    </div>
  );
};
