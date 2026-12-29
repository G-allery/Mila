import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  ClipboardPaste,
  FileUp,
  FolderPlus,
  ImagePlus,
  MessageSquare,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import {
  bulkUpdateMessagesPublish,
  deleteCollection,
  deleteMessages,
  deleteScreenshot,
  importConversationMessages,
  loadExpansionBundle,
  loadImportBatches,
  saveCollection,
  saveMessage,
  saveScreenshot,
  uploadScreenshot,
} from '../../lib/expansionRepository';
import { attemptScreenshotOcr } from '../../lib/ocrHelper';
import { parseWhatsAppText, type ParsedWhatsAppMessage } from '../../lib/whatsappParser';
import type {
  ConversationCollection,
  ConversationImportBatch,
  ConversationMessage,
  ConversationScreenshot,
  SenderSide,
} from '../../types/expansion';

type SubView = 'collections' | 'messages' | 'paste' | 'txt' | 'screenshots' | 'batches';

interface ConversationsManagerProps {
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export const ConversationsManager: React.FC<ConversationsManagerProps> = ({ onNotify }) => {
  const [sub, setSub] = useState<SubView>('collections');
  const [collections, setCollections] = useState<ConversationCollection[]>([]);
  const [messages, setMessages] = useState<ConversationMessage[]>([]);
  const [screenshots, setScreenshots] = useState<ConversationScreenshot[]>([]);
  const [batches, setBatches] = useState<ConversationImportBatch[]>([]);
  const [targetColId, setTargetColId] = useState<string>('');

  // Collection creator
  const [newColName, setNewColName] = useState('');
  const [newColDesc, setNewColDesc] = useState('');

  // Copy/Paste workflow
  const [pasteRaw, setPasteRaw] = useState('');
  const [defaultSender, setDefaultSender] = useState('Milly');
  const [parsedPreview, setParsedPreview] = useState<ParsedWhatsAppMessage[]>([]);

  // TXT upload workflow
  const [txtBatches, setTxtBatches] = useState<
    Array<{ fileName: string; messages: ParsedWhatsAppMessage[] }>
  >([]);

  // Messages editor filters & selection
  const [msgFilterCol, setMsgFilterCol] = useState('all');
  const [msgSearch, setMsgSearch] = useState('');
  const [selectedMsgIds, setSelectedMsgIds] = useState<Set<string>>(new Set());

  const [busy, setBusy] = useState(false);

  const reload = useCallback(async () => {
    const [b, imp] = await Promise.all([loadExpansionBundle(true), loadImportBatches()]);
    setCollections(b.collections);
    setMessages(b.messages);
    setScreenshots(b.screenshots);
    setBatches(imp);
    if (b.collections.length > 0) {
      setTargetColId((prev) => prev || b.collections[0].id);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const handleCreateCollection = async () => {
    if (!newColName.trim()) return;
    setBusy(true);
    try {
      const col = await saveCollection({
        name: newColName.trim(),
        description: newColDesc.trim(),
        display_order: collections.length,
        is_published: false,
      });
      setNewColName('');
      setNewColDesc('');
      setTargetColId(col.id);
      await reload();
      onNotify(`Created collection "${col.name}".`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to create collection.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleParsePaste = () => {
    if (!pasteRaw.trim()) return;
    const parsed = parseWhatsAppText(pasteRaw, { defaultSender });
    setParsedPreview(parsed);
    onNotify(`Parsed ${parsed.length} message(s). Review before importing.`, 'success');
  };

  const handleConfirmPasteImport = async () => {
    if (!targetColId) {
      onNotify('Create or select a collection first.', 'error');
      return;
    }
    if (!parsedPreview.length) return;
    setBusy(true);
    try {
      const res = await importConversationMessages({
        sourceType: 'paste',
        sourceName: 'Copy & Paste Import',
        collectionId: targetColId,
        messages: parsedPreview.map((p) => ({
          sender: p.sender,
          sender_side: p.senderSide,
          body: p.body,
          sent_at_label: p.timeLabel,
          date_group: p.dateGroup,
          sent_timestamp: p.sentTimestamp,
          dedupe_hash: p.dedupeHash,
        })),
      });
      setPasteRaw('');
      setParsedPreview([]);
      await reload();
      onNotify(
        `Imported ${res.importedCount} draft message(s) (${res.duplicateCount} duplicate(s) skipped).`,
        'success'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Import failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleTxtFilesSelected = async (files: FileList | null) => {
    if (!files || !files.length) return;
    const next: Array<{ fileName: string; messages: ParsedWhatsAppMessage[] }> = [];
    for (const file of Array.from(files)) {
      if (!/\.txt$/i.test(file.name)) continue;
      if (file.size > 10 * 1024 * 1024) {
        onNotify(`${file.name} exceeds 10 MB limit.`, 'error');
        continue;
      }
      const text = await file.text();
      next.push({
        fileName: file.name,
        messages: parseWhatsAppText(text, { defaultSender }),
      });
    }
    setTxtBatches(next);
    if (next.length > 0) onNotify(`Parsed ${next.length} TXT export file(s).`, 'success');
  };

  const handleImportTxtBatch = async (batchIdx: number) => {
    if (!targetColId) {
      onNotify('Create or select a collection first.', 'error');
      return;
    }
    const batch = txtBatches[batchIdx];
    if (!batch) return;
    setBusy(true);
    try {
      const res = await importConversationMessages({
        sourceType: 'txt',
        sourceName: batch.fileName,
        collectionId: targetColId,
        messages: batch.messages.map((p) => ({
          sender: p.sender,
          sender_side: p.senderSide,
          body: p.body,
          sent_at_label: p.timeLabel,
          date_group: p.dateGroup,
          sent_timestamp: p.sentTimestamp,
          dedupe_hash: p.dedupeHash,
        })),
      });
      setTxtBatches((prev) => prev.filter((_, i) => i !== batchIdx));
      await reload();
      onNotify(
        `Imported "${batch.fileName}": ${res.importedCount} saved as drafts, ${res.duplicateCount} duplicates skipped.`,
        'success'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'TXT import failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleScreenshotUpload = async (files: FileList | null) => {
    if (!files || !files.length) return;
    setBusy(true);
    let ok = 0;
    try {
      for (const file of Array.from(files)) {
        const ocr = await attemptScreenshotOcr(file);
        await uploadScreenshot(file, targetColId || null, {
          status: ocr.status,
          rawText: ocr.rawText,
        });
        ok++;
      }
      await reload();
      onNotify(`Uploaded ${ok} screenshot(s). Review OCR / presentation mode below.`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Screenshot upload failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const filteredMessages = messages.filter((m) => {
    if (msgFilterCol !== 'all' && m.collection_id !== msgFilterCol) return false;
    if (msgSearch.trim()) {
      const q = msgSearch.toLowerCase();
      return m.body.toLowerCase().includes(q) || m.sender.toLowerCase().includes(q);
    }
    return true;
  });

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-3xl font-semibold text-cream-50">
          Conversations Archive
        </h2>
        <p className="mt-1 text-xs text-cream-200/70">
          Import real WhatsApp messages via copy/paste, `.txt` export, or screenshots. Imported
          messages always start as drafts — nothing is ever fabricated or auto-published.
        </p>
      </div>

      {/* Sub tabs */}
      <div className="flex flex-wrap gap-2 border-b border-gold-400/15 pb-3 text-xs">
        {(
          [
            ['collections', 'Collections', FolderPlus],
            ['messages', 'Messages Editor', MessageSquare],
            ['paste', 'Copy & Paste', ClipboardPaste],
            ['txt', 'TXT Import', FileUp],
            ['screenshots', 'Screenshots & OCR', ImagePlus],
            ['batches', 'Import History', UploadCloud],
          ] as [SubView, string, React.FC<{ className?: string }>][]
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            onClick={() => setSub(id)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 font-medium transition ${
              sub === id
                ? 'border-gold-300 bg-gold-400/20 text-gold-100'
                : 'border-gold-400/15 bg-burgundy-900/60 text-cream-200/75 hover:border-gold-400/40'
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* Target Collection picker shared by import tabs */}
      {(sub === 'paste' || sub === 'txt' || sub === 'screenshots') && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-gold-400/20 bg-burgundy-900/70 p-3.5 text-xs">
          <span className="text-cream-300/75">Target collection:</span>
          <select
            value={targetColId}
            onChange={(e) => setTargetColId(e.target.value)}
            className="rounded-xl border border-gold-400/30 bg-burgundy-950 px-3 py-1.5 text-cream-100"
          >
            {collections.length === 0 && <option value="">No collections yet</option>}
            {collections.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
          <span className="text-cream-300/75">Default sender:</span>
          <input
            type="text"
            value={defaultSender}
            onChange={(e) => setDefaultSender(e.target.value)}
            className="w-28 rounded-xl border border-gold-400/30 bg-burgundy-950 px-2.5 py-1.5 text-cream-100"
          />
        </div>
      )}

      {/* ================= COLLECTIONS ================= */}
      {sub === 'collections' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 rounded-2xl border border-gold-400/25 bg-burgundy-900/70 p-4 sm:grid-cols-[1fr_1fr_auto]">
            <input
              type="text"
              placeholder="Collection name (e.g. The Beginning, 3 AM)"
              value={newColName}
              onChange={(e) => setNewColName(e.target.value)}
              className="rounded-xl border border-gold-400/30 bg-burgundy-950 px-3 py-2 text-xs text-cream-100"
            />
            <input
              type="text"
              placeholder="Short description (optional)"
              value={newColDesc}
              onChange={(e) => setNewColDesc(e.target.value)}
              className="rounded-xl border border-gold-400/30 bg-burgundy-950 px-3 py-2 text-xs text-cream-100"
            />
            <button
              type="button"
              disabled={busy || !newColName.trim()}
              onClick={() => void handleCreateCollection()}
              className="rounded-xl bg-gold-400 px-4 py-2 text-xs font-semibold text-burgundy-950 disabled:opacity-45"
            >
              Add Collection
            </button>
          </div>

          {collections.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-gold-400/25 py-10 text-center text-xs text-cream-300/60">
              No collections created yet. Suggested categories: The Beginning, Random Nights, Little
              Things, The Favorites, 3 AM.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {collections.map((c) => {
                const cnt = messages.filter((m) => m.collection_id === c.id).length;
                return (
                  <div
                    key={c.id}
                    className="flex flex-col justify-between gap-3 rounded-2xl border border-gold-400/25 bg-burgundy-900/70 p-4 text-xs"
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <h3 className="font-display text-2xl font-semibold text-cream-50">
                          {c.name}
                        </h3>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-medium ${
                            c.is_published
                              ? 'bg-emerald-500/15 text-emerald-200'
                              : 'bg-amber-500/15 text-amber-200'
                          }`}
                        >
                          {c.is_published ? 'Published' : 'Draft'}
                        </span>
                      </div>
                      {c.description && <p className="mt-1 text-cream-200/70">{c.description}</p>}
                      <p className="mt-2 text-gold-200/80">{cnt} message(s)</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          void saveCollection({ ...c, is_published: !c.is_published }).then(reload)
                        }
                        className="rounded-lg border border-gold-400/35 px-3 py-1.5 text-gold-200 hover:bg-burgundy-800"
                      >
                        {c.is_published ? 'Unpublish' : 'Publish'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void deleteCollection(c.id).then(() => {
                            void reload();
                            onNotify(`Deleted "${c.name}".`, 'success');
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-400/35 px-3 py-1.5 text-rose-200 hover:bg-rose-950/60"
                      >
                        <Trash2 className="h-3 w-3" /> Delete
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ================= COPY & PASTE ================= */}
      {sub === 'paste' && (
        <div className="space-y-4">
          <textarea
            rows={7}
            dir="auto"
            value={pasteRaw}
            onChange={(e) => setPasteRaw(e.target.value)}
            placeholder={`Paste WhatsApp messages here...\n[5/8/2024, 11:42 PM] Mark: Hey, what are you doing?\n[5/8/2024, 11:43 PM] Milly: Nothingggg 😂`}
            className="w-full rounded-2xl border border-gold-400/30 bg-burgundy-950 p-4 text-xs text-cream-100 placeholder:text-cream-300/40"
          />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleParsePaste}
              className="rounded-xl border border-gold-400/40 bg-burgundy-900 px-4 py-2 text-xs font-medium text-gold-200 hover:bg-burgundy-800"
            >
              Parse &amp; Preview
            </button>
            {parsedPreview.length > 0 && (
              <button
                type="button"
                disabled={busy || !targetColId}
                onClick={() => void handleConfirmPasteImport()}
                className="rounded-xl bg-gold-400 px-5 py-2 text-xs font-semibold text-burgundy-950 disabled:opacity-45"
              >
                Import {parsedPreview.length} Draft Message(s)
              </button>
            )}
          </div>

          {parsedPreview.length > 0 && (
            <div className="max-h-96 space-y-2 overflow-y-auto rounded-2xl border border-gold-400/20 bg-burgundy-900/60 p-3 text-xs">
              {parsedPreview.map((pm, idx) => (
                <div
                  key={pm.tempId}
                  className="grid grid-cols-1 gap-2 rounded-xl border border-gold-400/15 bg-burgundy-950/70 p-2.5 sm:grid-cols-[120px_110px_100px_1fr]"
                >
                  <input
                    value={pm.sender}
                    onChange={(e) => {
                      const next = [...parsedPreview];
                      next[idx] = { ...pm, sender: e.target.value };
                      setParsedPreview(next);
                    }}
                    className="rounded-lg border border-gold-400/20 bg-burgundy-900 px-2 py-1 text-cream-100"
                  />
                  <select
                    value={pm.senderSide}
                    onChange={(e) => {
                      const next = [...parsedPreview];
                      next[idx] = { ...pm, senderSide: e.target.value as SenderSide };
                      setParsedPreview(next);
                    }}
                    className="rounded-lg border border-gold-400/20 bg-burgundy-900 px-2 py-1 text-cream-100"
                  >
                    <option value="mark">Mark (Right)</option>
                    <option value="milly">Milly (Left)</option>
                    <option value="system">System</option>
                  </select>
                  <input
                    value={pm.timeLabel}
                    placeholder="Time"
                    onChange={(e) => {
                      const next = [...parsedPreview];
                      next[idx] = { ...pm, timeLabel: e.target.value };
                      setParsedPreview(next);
                    }}
                    className="rounded-lg border border-gold-400/20 bg-burgundy-900 px-2 py-1 text-cream-100"
                  />
                  <input
                    dir="auto"
                    value={pm.body}
                    onChange={(e) => {
                      const next = [...parsedPreview];
                      next[idx] = { ...pm, body: e.target.value };
                      setParsedPreview(next);
                    }}
                    className="rounded-lg border border-gold-400/20 bg-burgundy-900 px-2 py-1 text-cream-100"
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ================= TXT EXPORT IMPORT ================= */}
      {sub === 'txt' && (
        <div className="space-y-4">
          <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-gold-400/35 bg-burgundy-900/50 p-8 text-center text-xs hover:border-gold-300">
            <FileUp className="h-8 w-8 text-gold-300" />
            <span className="mt-2 font-medium text-cream-100">
              Select one or multiple WhatsApp `.txt` export files
            </span>
            <span className="mt-1 text-cream-300/60">
              Each file is parsed independently with duplicate protection.
            </span>
            <input
              type="file"
              accept=".txt,text/plain"
              multiple
              onChange={(e) => void handleTxtFilesSelected(e.target.files)}
              className="hidden"
            />
          </label>
          {txtBatches.map((b, idx) => (
            <div
              key={`${b.fileName}-${idx}`}
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-gold-400/25 bg-burgundy-900/75 p-4 text-xs"
            >
              <div>
                <p className="font-semibold text-cream-100">{b.fileName}</p>
                <p className="text-cream-300/65">{b.messages.length} parsed message(s)</p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setTxtBatches((prev) => prev.filter((_, i) => i !== idx))}
                  className="rounded-xl border border-cream-200/20 px-3 py-1.5 text-cream-200"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={busy || !targetColId}
                  onClick={() => void handleImportTxtBatch(idx)}
                  className="rounded-xl bg-gold-400 px-4 py-1.5 font-semibold text-burgundy-950 disabled:opacity-45"
                >
                  Import Drafts
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ================= SCREENSHOTS & OCR ================= */}
      {sub === 'screenshots' && (
        <div className="space-y-4">
          <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-gold-400/35 bg-burgundy-900/50 p-7 text-center text-xs hover:border-gold-300">
            <ImagePlus className="h-8 w-8 text-gold-300" />
            <span className="mt-2 font-medium text-cream-100">
              Upload WhatsApp screenshots (JPG, PNG, WebP)
            </span>
            <span className="mt-1 text-cream-300/60">
              Originals are always preserved. Automatic OCR runs when supported by your browser.
            </span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              onChange={(e) => void handleScreenshotUpload(e.target.files)}
              className="hidden"
            />
          </label>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {screenshots.map((sc) => (
              <div
                key={sc.id}
                className="space-y-3 rounded-2xl border border-gold-400/25 bg-burgundy-900/75 p-4 text-xs"
              >
                <img
                  src={sc.image_url}
                  alt={sc.title}
                  className="h-44 w-full rounded-xl bg-black/40 object-contain"
                />
                <input
                  value={sc.title}
                  onChange={(e) => {
                    const v = e.target.value;
                    setScreenshots((prev) => prev.map((x) => (x.id === sc.id ? { ...x, title: v } : x)));
                  }}
                  onBlur={() => void saveScreenshot(sc)}
                  className="w-full rounded-lg border border-gold-400/25 bg-burgundy-950 px-2.5 py-1.5 text-cream-100"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={sc.presentation_mode}
                    onChange={(e) =>
                      void saveScreenshot({
                        ...sc,
                        presentation_mode: e.target.value as 'screenshot' | 'recreated',
                      }).then(reload)
                    }
                    className="rounded-lg border border-gold-400/25 bg-burgundy-950 px-2 py-1 text-cream-100"
                  >
                    <option value="screenshot">Show Original Screenshot</option>
                    <option value="recreated">Recreated WhatsApp View</option>
                  </select>
                  <button
                    type="button"
                    onClick={() =>
                      void saveScreenshot({ ...sc, is_published: !sc.is_published }).then(reload)
                    }
                    className="rounded-lg border border-gold-400/35 px-2.5 py-1 text-gold-200"
                  >
                    {sc.is_published ? 'Unpublish' : 'Publish'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void deleteScreenshot(sc.id).then(reload)}
                    className="ml-auto rounded-lg border border-rose-400/35 px-2.5 py-1 text-rose-200"
                  >
                    Delete
                  </button>
                </div>
                <p className="text-[10px] text-cream-300/60">OCR status: {sc.ocr_status}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ================= MESSAGES EDITOR ================= */}
      {sub === 'messages' && (
        <div className="space-y-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={msgFilterCol}
              onChange={(e) => setMsgFilterCol(e.target.value)}
              className="rounded-xl border border-gold-400/25 bg-burgundy-950 px-3 py-1.5 text-cream-100"
            >
              <option value="all">All collections</option>
              {collections.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
            <input
              type="text"
              placeholder="Search messages or sender..."
              value={msgSearch}
              onChange={(e) => setMsgSearch(e.target.value)}
              className="min-w-[200px] flex-1 rounded-xl border border-gold-400/25 bg-burgundy-950 px-3 py-1.5 text-cream-100"
            />
            {selectedMsgIds.size > 0 && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    void bulkUpdateMessagesPublish(Array.from(selectedMsgIds), true).then(() => {
                      setSelectedMsgIds(new Set());
                      void reload();
                      onNotify('Published selected messages.', 'success');
                    })
                  }
                  className="rounded-xl bg-emerald-600/90 px-3 py-1.5 font-medium text-white"
                >
                  Publish ({selectedMsgIds.size})
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void deleteMessages(Array.from(selectedMsgIds)).then(() => {
                      setSelectedMsgIds(new Set());
                      void reload();
                      onNotify('Deleted selected messages.', 'success');
                    })
                  }
                  className="rounded-xl bg-rose-700/90 px-3 py-1.5 font-medium text-white"
                >
                  Delete ({selectedMsgIds.size})
                </button>
              </>
            )}
          </div>

          <div className="max-h-[480px] space-y-1.5 overflow-y-auto pr-1">
            {filteredMessages.map((m) => (
              <div
                key={m.id}
                className="flex items-start gap-2.5 rounded-xl border border-gold-400/15 bg-burgundy-900/65 p-3"
              >
                <input
                  type="checkbox"
                  checked={selectedMsgIds.has(m.id)}
                  onChange={() =>
                    setSelectedMsgIds((prev) => {
                      const n = new Set(prev);
                      if (n.has(m.id)) n.delete(m.id);
                      else n.add(m.id);
                      return n;
                    })
                  }
                  className="mt-1 accent-gold-400"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-gold-200">{m.sender}</span>
                    <span className="text-[10px] text-cream-300/60">
                      {m.date_group} {m.sent_at_label}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] ${
                        m.is_published
                          ? 'bg-emerald-500/15 text-emerald-200'
                          : 'bg-amber-500/15 text-amber-200'
                      }`}
                    >
                      {m.is_published ? 'Published' : 'Draft'}
                    </span>
                  </div>
                  <p dir="auto" className="mt-1 whitespace-pre-wrap text-cream-100">
                    {m.body}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void saveMessage({ ...m, is_published: !m.is_published }).then(reload)}
                  className="shrink-0 rounded-lg border border-gold-400/30 px-2.5 py-1 text-[11px] text-gold-200"
                >
                  {m.is_published ? 'Hide' : 'Publish'}
                </button>
              </div>
            ))}
            {filteredMessages.length === 0 && (
              <p className="py-10 text-center text-cream-300/60">No messages found.</p>
            )}
          </div>
        </div>
      )}

      {/* ================= IMPORT HISTORY ================= */}
      {sub === 'batches' && (
        <div className="space-y-2 text-xs">
          {batches.length === 0 ? (
            <p className="py-8 text-center text-cream-300/60">No imports recorded yet.</p>
          ) : (
            batches.map((b) => (
              <div
                key={b.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-gold-400/20 bg-burgundy-900/70 px-4 py-3"
              >
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-300" />
                  <span className="font-medium text-cream-100">{b.source_name}</span>
                  <span className="rounded bg-burgundy-950 px-2 py-0.5 text-[10px] uppercase text-gold-200">
                    {b.source_type}
                  </span>
                </div>
                <span className="text-cream-300/70">
                  {b.message_count} imported · {b.duplicate_count} dupes skipped ·{' '}
                  {new Date(b.created_at).toLocaleString()}
                </span>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
