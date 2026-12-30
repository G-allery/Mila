import React, { useCallback, useEffect, useState } from 'react';
import {
  Calendar,
  Gift,
  Lock,
  MessageCircle,
  Plus,
  Save,
  Sparkles,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import {
  addJourneyMessage,
  deleteJourneyMessage,
  loadSpecialJourneyBundle,
  saveSpecialJourneyConfig,
  uploadGiftPhoto,
} from '../../lib/specialJourneyRepository';
import type { JourneyMessage, SpecialJourneyConfig } from '../../types/specialJourney';

interface SpecialJourneyManagerProps {
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

const uid = (prefix: string) => `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

export const SpecialJourneyManager: React.FC<SpecialJourneyManagerProps> = ({ onNotify }) => {
  const [config, setConfig] = useState<SpecialJourneyConfig | null>(null);
  const [messages, setMessages] = useState<JourneyMessage[]>([]);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [newSenderSide, setNewSenderSide] = useState<'one' | 'two'>('one');
  const [selectedChatId, setSelectedChatId] = useState<string>('general');
  const [newMsgBody, setNewMsgBody] = useState('');

  const reload = useCallback(async () => {
    const bundle = await loadSpecialJourneyBundle();
    setConfig(bundle.config);
    setMessages(bundle.messages);
    setSelectedChatId((prev) =>
      bundle.config.chat_threads.some((c) => c.id === prev)
        ? prev
        : bundle.config.chat_threads[0]?.id || 'general'
    );
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const handleSave = async () => {
    if (!config) return;
    setSaving(true);
    try {
      const saved = await saveSpecialJourneyConfig(config);
      setConfig(saved);
      onNotify('Special Journey saved & published!', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleUploadGift = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file || !config) return;
    setUploading(true);
    try {
      const res = await uploadGiftPhoto(file, config.gift_photo_path);
      const next = { ...config, gift_photo_url: res.url, gift_photo_path: res.path };
      setConfig(next);
      await saveSpecialJourneyConfig(next);
      onNotify('Gift photo uploaded & saved!', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Upload failed.', 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleAddAdminMsg = async () => {
    if (!config || !newMsgBody.trim()) return;
    try {
      const saved = await addJourneyMessage({
        chat_id: selectedChatId || config.chat_threads[0]?.id || 'general',
        sender_side: newSenderSide,
        sender_name: newSenderSide === 'one' ? config.sender_one_name : config.sender_two_name,
        body: newMsgBody,
      });
      setMessages((prev) => [...prev, saved]);
      setNewMsgBody('');
      onNotify('Message added!', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to add message.', 'error');
    }
  };

  if (!config) {
    return <div className="p-6 text-sm text-cream-200/70">Loading Special Journey settings...</div>;
  }

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-3xl font-semibold text-cream-50">
            Special Journey (After YES)
          </h2>
          <p className="mt-1 text-xs text-cream-200/70">
            Customize the interactive experience shown right after she clicks YES and before the
            wax-sealed letter.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void handleSave()}
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-b from-gold-300 to-gold-500 px-5 py-2.5 text-xs font-bold text-burgundy-950 shadow-gold disabled:opacity-60"
        >
          <Save className="h-4 w-4" />
          <span>{saving ? 'Saving...' : 'Save & Publish'}</span>
        </button>
      </div>

      {/* Enable toggle */}
      <label className="flex items-center gap-3 rounded-2xl border border-gold-400/30 bg-burgundy-900/75 p-4 text-xs">
        <input
          type="checkbox"
          checked={config.enabled}
          onChange={(e) => setConfig({ ...config, enabled: e.target.checked })}
          className="accent-gold-400 h-4 w-4"
        />
        <span>
          <strong className="text-gold-200">Enable Special Journey</strong> (Keypad → بدايتنا →
          تدري؟ → اهم التواريخ → Messages → مفاجأة صغيرة → Wax-sealed Letter)
        </span>
      </label>

      {/* 1. Keypad Gate */}
      <section className="space-y-3 rounded-2xl border border-gold-400/25 bg-burgundy-900/75 p-5 text-xs">
        <div className="flex items-center gap-2 text-gold-200">
          <Lock className="h-4 w-4" />
          <h3 className="font-display text-xl">1. Keypad Gate (اكتب الرمز)</h3>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="space-y-1">
            <span className="text-cream-300/75">Title</span>
            <input
              dir="auto"
              value={config.gate_title}
              onChange={(e) => setConfig({ ...config, gate_title: e.target.value })}
              className="w-full rounded-xl border border-gold-400/30 bg-burgundy-950 px-3 py-2 text-cream-100"
            />
          </label>
          <label className="space-y-1">
            <span className="text-cream-300/75">Subtitle</span>
            <input
              dir="auto"
              value={config.gate_subtitle}
              onChange={(e) => setConfig({ ...config, gate_subtitle: e.target.value })}
              className="w-full rounded-xl border border-gold-400/30 bg-burgundy-950 px-3 py-2 text-cream-100"
            />
          </label>
          <label className="space-y-1">
            <span className="text-cream-300/75">Passcode Digits (DMYYYY)</span>
            <input
              dir="ltr"
              value={config.gate_code}
              onChange={(e) =>
                setConfig({ ...config, gate_code: e.target.value.replace(/\D/g, '').slice(0, 10) })
              }
              className="w-full rounded-xl border border-gold-400/30 bg-burgundy-950 px-3 py-2 font-mono text-gold-200"
            />
          </label>
          <label className="space-y-1">
            <span className="text-cream-300/75">Hint (shown to her)</span>
            <input
              dir="auto"
              value={config.gate_hint}
              onChange={(e) => setConfig({ ...config, gate_hint: e.target.value })}
              className="w-full rounded-xl border border-gold-400/30 bg-burgundy-950 px-3 py-2 text-cream-100"
            />
          </label>
        </div>
      </section>

      {/* 2. Counter (بدايتنا) */}
      <section className="space-y-3 rounded-2xl border border-gold-400/25 bg-burgundy-900/75 p-5 text-xs">
        <div className="flex items-center gap-2 text-gold-200">
          <Sparkles className="h-4 w-4" />
          <h3 className="font-display text-xl">2. Circular Live Counter (بدايتنا)</h3>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <label className="space-y-1">
            <span className="text-cream-300/75">Title</span>
            <input
              dir="auto"
              value={config.counter_title}
              onChange={(e) => setConfig({ ...config, counter_title: e.target.value })}
              className="w-full rounded-xl border border-gold-400/30 bg-burgundy-950 px-3 py-2 text-cream-100"
            />
          </label>
          <label className="space-y-1">
            <span className="text-cream-300/75">Subtitle</span>
            <input
              dir="auto"
              value={config.counter_subtitle}
              onChange={(e) => setConfig({ ...config, counter_subtitle: e.target.value })}
              className="w-full rounded-xl border border-gold-400/30 bg-burgundy-950 px-3 py-2 text-cream-100"
            />
          </label>
          <label className="space-y-1">
            <span className="text-cream-300/75">Start Date</span>
            <input
              type="date"
              value={config.start_date}
              onChange={(e) => setConfig({ ...config, start_date: e.target.value })}
              className="w-full rounded-xl border border-gold-400/30 bg-burgundy-950 px-3 py-2 text-cream-100"
            />
          </label>
        </div>
      </section>

      {/* 3. Heart Constellation Reasons (تدري؟) */}
      <section className="space-y-3 rounded-2xl border border-gold-400/25 bg-burgundy-900/75 p-5 text-xs">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-gold-200">
            <Sparkles className="h-4 w-4" />
            <h3 className="font-display text-xl">3. Heart Star Reasons (تدري؟)</h3>
          </div>
          <button
            type="button"
            onClick={() =>
              setConfig({
                ...config,
                star_reasons: [...config.star_reasons, { id: uid('r'), text: '' }],
              })
            }
            className="inline-flex items-center gap-1 rounded-xl border border-gold-400/40 px-3 py-1.5 text-gold-200 hover:bg-burgundy-800"
          >
            <Plus className="h-3.5 w-3.5" /> Add Reason
          </button>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <input
            dir="auto"
            value={config.stars_title}
            onChange={(e) => setConfig({ ...config, stars_title: e.target.value })}
            placeholder="Heading"
            className="rounded-xl border border-gold-400/30 bg-burgundy-950 px-3 py-2 text-cream-100"
          />
          <input
            dir="auto"
            value={config.stars_subtitle}
            onChange={(e) => setConfig({ ...config, stars_subtitle: e.target.value })}
            placeholder="Subtitle"
            className="rounded-xl border border-gold-400/30 bg-burgundy-950 px-3 py-2 text-cream-100"
          />
        </div>
        <p className="text-[11px] text-gold-200/80">
          Tip: <strong>12 reasons</strong> forms the sharpest, most symmetrical heart constellation!
          (Currently: {config.star_reasons.length})
        </p>
        <div className="space-y-2">
          {config.star_reasons.map((r, i) => (
            <div key={r.id} className="flex items-center gap-2">
              <span className="w-6 text-center font-mono text-gold-300">{i + 1}</span>
              <input
                dir="auto"
                value={r.text}
                onChange={(e) => {
                  const next = [...config.star_reasons];
                  next[i] = { ...r, text: e.target.value };
                  setConfig({ ...config, star_reasons: next });
                }}
                placeholder="Reason I love you..."
                className="flex-1 rounded-xl border border-gold-400/25 bg-burgundy-950 px-3 py-2 text-cream-100"
              />
              <button
                type="button"
                onClick={() =>
                  setConfig({
                    ...config,
                    star_reasons: config.star_reasons.filter((x) => x.id !== r.id),
                  })
                }
                className="rounded-lg border border-rose-400/35 p-2 text-rose-200 hover:bg-rose-950/50"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* 4. Timeline (اهم التواريخ بتاعتنا) */}
      <section className="space-y-3 rounded-2xl border border-gold-400/25 bg-burgundy-900/75 p-5 text-xs">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-gold-200">
            <Calendar className="h-4 w-4" />
            <h3 className="font-display text-xl">4. Timeline (اهم التواريخ بتاعتنا)</h3>
          </div>
          <button
            type="button"
            onClick={() =>
              setConfig({
                ...config,
                timeline_events: [
                  ...config.timeline_events,
                  { id: uid('t'), date: '', title: '', description: '' },
                ],
              })
            }
            className="inline-flex items-center gap-1 rounded-xl border border-gold-400/40 px-3 py-1.5 text-gold-200 hover:bg-burgundy-800"
          >
            <Plus className="h-3.5 w-3.5" /> Add Date
          </button>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <input
            dir="auto"
            value={config.timeline_title}
            onChange={(e) => setConfig({ ...config, timeline_title: e.target.value })}
            placeholder="Heading"
            className="rounded-xl border border-gold-400/30 bg-burgundy-950 px-3 py-2 text-cream-100"
          />
          <input
            dir="auto"
            value={config.timeline_subtitle}
            onChange={(e) => setConfig({ ...config, timeline_subtitle: e.target.value })}
            placeholder="Subtitle"
            className="rounded-xl border border-gold-400/30 bg-burgundy-950 px-3 py-2 text-cream-100"
          />
        </div>
        <div className="space-y-2.5">
          {config.timeline_events.map((ev, i) => (
            <div
              key={ev.id}
              className="grid grid-cols-1 gap-2 rounded-xl border border-gold-400/20 bg-burgundy-950/70 p-3 sm:grid-cols-[120px_1fr_auto]"
            >
              <input
                dir="auto"
                value={ev.date}
                onChange={(e) => {
                  const next = [...config.timeline_events];
                  next[i] = { ...ev, date: e.target.value };
                  setConfig({ ...config, timeline_events: next });
                }}
                placeholder="5/8/2024"
                className="rounded-lg border border-gold-400/25 bg-burgundy-900 px-2.5 py-1.5 text-gold-200"
              />
              <div className="space-y-1.5">
                <input
                  dir="auto"
                  value={ev.title}
                  onChange={(e) => {
                    const next = [...config.timeline_events];
                    next[i] = { ...ev, title: e.target.value };
                    setConfig({ ...config, timeline_events: next });
                  }}
                  placeholder="Event title"
                  className="w-full rounded-lg border border-gold-400/25 bg-burgundy-900 px-2.5 py-1.5 text-cream-100"
                />
                <input
                  dir="auto"
                  value={ev.description}
                  onChange={(e) => {
                    const next = [...config.timeline_events];
                    next[i] = { ...ev, description: e.target.value };
                    setConfig({ ...config, timeline_events: next });
                  }}
                  placeholder="Short description..."
                  className="w-full rounded-lg border border-gold-400/20 bg-burgundy-900 px-2.5 py-1.5 text-cream-200/85"
                />
              </div>
              <button
                type="button"
                onClick={() =>
                  setConfig({
                    ...config,
                    timeline_events: config.timeline_events.filter((x) => x.id !== ev.id),
                  })
                }
                className="self-start rounded-lg border border-rose-400/35 p-2 text-rose-200 hover:bg-rose-950/50"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* 5. Multiple Separate Chats & Messages */}
      <section className="space-y-3 rounded-2xl border border-gold-400/25 bg-burgundy-900/75 p-5 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-gold-200">
            <MessageCircle className="h-4 w-4" />
            <h3 className="font-display text-xl">5. Separate Chats &amp; Messages</h3>
          </div>
          <button
            type="button"
            onClick={() => {
              const id = uid('chat');
              setConfig({
                ...config,
                chat_threads: [
                  ...config.chat_threads,
                  { id, title: 'شات جديد', subtitle: '' },
                ],
              });
              setSelectedChatId(id);
            }}
            className="inline-flex items-center gap-1 rounded-xl border border-gold-400/40 px-3 py-1.5 text-gold-200 hover:bg-burgundy-800"
          >
            <Plus className="h-3.5 w-3.5" /> Add Chat
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="space-y-1">
            <span className="text-cream-300/75">Name 1</span>
            <input
              dir="auto"
              value={config.sender_one_name}
              onChange={(e) => setConfig({ ...config, sender_one_name: e.target.value })}
              className="w-full rounded-xl border border-gold-400/30 bg-burgundy-950 px-3 py-2 text-cream-100"
            />
          </label>
          <label className="space-y-1">
            <span className="text-cream-300/75">Name 2</span>
            <input
              dir="auto"
              value={config.sender_two_name}
              onChange={(e) => setConfig({ ...config, sender_two_name: e.target.value })}
              className="w-full rounded-xl border border-gold-400/30 bg-burgundy-950 px-3 py-2 text-cream-100"
            />
          </label>
        </div>

        {/* Chat threads editor */}
        <div className="space-y-2">
          {config.chat_threads.map((ch, i) => {
            const selected = selectedChatId === ch.id;
            const count = messages.filter((m) => (m.chat_id || 'general') === ch.id).length;
            return (
              <div
                key={ch.id}
                className={`grid grid-cols-1 gap-2 rounded-xl border p-2.5 sm:grid-cols-[1fr_1fr_auto] ${
                  selected ? 'border-gold-300 bg-burgundy-950' : 'border-gold-400/20 bg-burgundy-950/60'
                }`}
              >
                <input
                  dir="auto"
                  value={ch.title}
                  onChange={(e) => {
                    const next = [...config.chat_threads];
                    next[i] = { ...ch, title: e.target.value };
                    setConfig({ ...config, chat_threads: next });
                  }}
                  placeholder="Chat title"
                  className="rounded-lg border border-gold-400/25 bg-burgundy-900 px-2.5 py-1.5 text-cream-100"
                />
                <input
                  dir="auto"
                  value={ch.subtitle}
                  onChange={(e) => {
                    const next = [...config.chat_threads];
                    next[i] = { ...ch, subtitle: e.target.value };
                    setConfig({ ...config, chat_threads: next });
                  }}
                  placeholder="Short description"
                  className="rounded-lg border border-gold-400/20 bg-burgundy-900 px-2.5 py-1.5 text-cream-200/80"
                />
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSelectedChatId(ch.id)}
                    className={`rounded-lg px-2.5 py-1.5 text-[11px] font-medium ${
                      selected
                        ? 'bg-gold-400 text-burgundy-950'
                        : 'border border-gold-400/30 text-gold-200'
                    }`}
                  >
                    Messages ({count})
                  </button>
                  {config.chat_threads.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setConfig({
                          ...config,
                          chat_threads: config.chat_threads.filter((x) => x.id !== ch.id),
                        })
                      }
                      className="rounded-lg border border-rose-400/35 p-1.5 text-rose-200"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Add message composer for the currently selected chat */}
        <div className="flex flex-wrap items-center gap-2 pt-2">
          <span className="text-gold-200/85">
            Adding to: <strong>{config.chat_threads.find((c) => c.id === selectedChatId)?.title || 'Chat'}</strong>
          </span>
          <select
            value={newSenderSide}
            onChange={(e) => setNewSenderSide(e.target.value as 'one' | 'two')}
            className="rounded-xl border border-gold-400/30 bg-burgundy-950 px-3 py-2 text-gold-200"
          >
            <option value="one">{config.sender_one_name}</option>
            <option value="two">{config.sender_two_name}</option>
          </select>
          <input
            dir="auto"
            value={newMsgBody}
            onChange={(e) => setNewMsgBody(e.target.value)}
            placeholder="Write a message into this chat..."
            className="flex-1 min-w-[180px] rounded-xl border border-gold-400/30 bg-burgundy-950 px-3 py-2 text-cream-100"
          />
          <button
            type="button"
            onClick={() => void handleAddAdminMsg()}
            className="rounded-xl bg-gold-400 px-4 py-2 font-semibold text-burgundy-950"
          >
            Add Message
          </button>
        </div>

        <div className="max-h-56 space-y-1.5 overflow-y-auto pt-1 luxury-scroll">
          {messages.filter((m) => (m.chat_id || 'general') === selectedChatId).length === 0 ? (
            <p className="text-cream-300/60 italic">No messages in this chat yet.</p>
          ) : (
            messages
              .filter((m) => (m.chat_id || 'general') === selectedChatId)
              .map((m) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-gold-400/15 bg-burgundy-950/75 px-3 py-2"
                >
                  <div className="min-w-0">
                    <span className="font-semibold text-gold-300">{m.sender_name}: </span>
                    <span dir="auto" className="text-cream-100 break-words">
                      {m.body}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      void deleteJourneyMessage(m.id).then(() => {
                        setMessages((prev) => prev.filter((x) => x.id !== m.id));
                        onNotify('Deleted message.', 'success');
                      })
                    }
                    className="shrink-0 rounded-lg border border-rose-400/30 p-1.5 text-rose-200 hover:bg-rose-950/50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))
          )}
        </div>
      </section>

      {/* 6. Surprise Gift Box (مفاجأة صغيرة) */}
      <section className="space-y-3 rounded-2xl border border-gold-400/25 bg-burgundy-900/75 p-5 text-xs">
        <div className="flex items-center gap-2 text-gold-200">
          <Gift className="h-4 w-4" />
          <h3 className="font-display text-xl">6. Surprise Gift Box (مفاجأة صغيرة)</h3>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="space-y-1">
            <span className="text-cream-300/75">Title</span>
            <input
              dir="auto"
              value={config.gift_title}
              onChange={(e) => setConfig({ ...config, gift_title: e.target.value })}
              className="w-full rounded-xl border border-gold-400/30 bg-burgundy-950 px-3 py-2 text-cream-100"
            />
          </label>
          <label className="space-y-1">
            <span className="text-cream-300/75">Button Label to Open Letter</span>
            <input
              dir="auto"
              value={config.final_button_label}
              onChange={(e) => setConfig({ ...config, final_button_label: e.target.value })}
              className="w-full rounded-xl border border-gold-400/30 bg-burgundy-950 px-3 py-2 text-cream-100"
            />
          </label>
        </div>
        <label className="block space-y-1">
          <span className="text-cream-300/75">Gift Caption</span>
          <textarea
            dir="auto"
            rows={2}
            value={config.gift_caption}
            onChange={(e) => setConfig({ ...config, gift_caption: e.target.value })}
            className="w-full rounded-xl border border-gold-400/30 bg-burgundy-950 px-3 py-2 text-cream-100"
          />
        </label>

        <div className="flex flex-wrap items-center gap-4 pt-1">
          {config.gift_photo_url && (
            <img
              src={config.gift_photo_url}
              alt="Gift preview"
              className="h-24 w-24 rounded-xl border border-gold-400/40 object-cover"
            />
          )}
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-gold-400/40 bg-burgundy-950/70 px-4 py-3 text-gold-200 hover:border-gold-300">
            <UploadCloud className="h-4 w-4" />
            <span>{uploading ? 'Uploading...' : config.gift_photo_url ? 'Replace Gift Photo' : 'Upload Gift Photo'}</span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              disabled={uploading}
              onChange={(e) => void handleUploadGift(e.target.files)}
              className="hidden"
            />
          </label>
          {config.gift_photo_url && (
            <button
              type="button"
              onClick={() => setConfig({ ...config, gift_photo_url: null, gift_photo_path: null })}
              className="text-rose-200 underline"
            >
              Remove photo
            </button>
          )}
        </div>
      </section>

      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => void handleSave()}
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-b from-gold-300 to-gold-500 px-6 py-2.5 text-sm font-bold text-burgundy-950 shadow-gold disabled:opacity-60"
        >
          <Save className="h-4 w-4" />
          <span>{saving ? 'Saving...' : 'Save & Publish All Changes'}</span>
        </button>
      </div>
    </div>
  );
};
