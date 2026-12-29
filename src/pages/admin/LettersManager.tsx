import React, { useEffect, useRef, useState } from 'react';
import {
  Bold,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  Heading2,
  Italic,
  Pilcrow,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';
import {
  deleteLetter,
  loadExperienceBundle,
  saveLetter,
  setActiveLetter,
} from '../../lib/repository';
import type { Letter } from '../../types/cms';
import { ConfirmDialog } from '../../components/ConfirmDialog';

interface LettersManagerProps {
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export const LettersManager: React.FC<LettersManagerProps> = ({ onNotify }) => {
  const [letters, setLetters] = useState<Letter[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeLetterId, setActiveLetterIdState] = useState<string | null>(null);
  const [draft, setDraft] = useState<Letter | null>(null);
  const [previewMode, setPreviewMode] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Letter | null>(null);
  const editorRef = useRef<HTMLDivElement | null>(null);

  const reload = async (selectId?: string | null) => {
    const bundle = await loadExperienceBundle(true);
    setLetters(bundle.letters);
    setActiveLetterIdState(bundle.settings.active_letter_id || bundle.letters.find((l) => l.is_active)?.id || null);
    const pick =
      bundle.letters.find((l) => l.id === (selectId ?? selectedId)) || bundle.letters[0] || null;
    setSelectedId(pick?.id || null);
    setDraft(pick ? { ...pick } : null);
  };

  useEffect(() => {
    void reload();
  }, []);

  useEffect(() => {
    if (editorRef.current && draft && !previewMode) {
      if (editorRef.current.innerHTML !== draft.body_html) {
        editorRef.current.innerHTML = draft.body_html;
      }
    }
  }, [selectedId, previewMode]);

  const handleSelect = (l: Letter) => {
    setSelectedId(l.id);
    setDraft({ ...l });
    setPreviewMode(false);
  };

  const handleCreate = async () => {
    try {
      const created = await saveLetter({
        title: 'To my favorite person',
        intro_text: 'A letter for you',
        body_html: '<p>My dearest Milly,</p><p>Write your message here...</p>',
        signature: 'With love, Mark',
        is_published: false,
        is_active: false,
      });
      onNotify('Created new draft letter!', 'success');
      await reload(created.id);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to create letter.', 'error');
    }
  };

  const handleDuplicate = async (l: Letter) => {
    try {
      const copy = await saveLetter({
        title: `${l.title} (Copy)`,
        intro_text: l.intro_text,
        body_html: l.body_html,
        signature: l.signature,
        is_published: false,
        is_active: false,
      });
      onNotify('Duplicated letter as a draft.', 'success');
      await reload(copy.id);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Duplicate failed.', 'error');
    }
  };

  const handleSave = async (publishToggle?: boolean) => {
    if (!draft) return;
    const html = editorRef.current ? editorRef.current.innerHTML : draft.body_html;
    try {
      const updated = await saveLetter({
        ...draft,
        body_html: html,
        is_published: publishToggle !== undefined ? publishToggle : draft.is_published,
      });
      setDraft(updated);
      await reload(updated.id);
      onNotify(
        publishToggle === true
          ? 'Letter published!'
          : publishToggle === false
          ? 'Letter moved to draft.'
          : 'Letter saved!',
        'success'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Save failed.', 'error');
    }
  };

  const handleSetActive = async (letterId: string) => {
    try {
      await setActiveLetter(letterId);
      await reload(letterId);
      onNotify('Active public letter updated!', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to select active letter.', 'error');
    }
  };

  const execFmt = (cmd: string, val?: string) => {
    editorRef.current?.focus();
    document.execCommand(cmd, false, val);
    if (draft && editorRef.current) {
      setDraft({ ...draft, body_html: editorRef.current.innerHTML });
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteLetter(deleteTarget.id);
      setDeleteTarget(null);
      await reload(null);
      onNotify('Letter deleted.', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Delete failed.', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="font-display text-3xl font-semibold text-cream-50">Letter Management</h2>
          <p className="mt-1 text-sm text-cream-200/70">
            Write unlimited letters, keep private drafts, and select which published letter appears
            in Scene 6.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void handleCreate()}
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-b from-gold-300 to-gold-500 px-5 py-2.5 text-xs font-semibold text-burgundy-950 shadow-gold transition hover:brightness-105"
        >
          <Plus className="h-4 w-4" />
          <span>New Letter</span>
        </button>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Letter list */}
        <div className="space-y-2.5 lg:col-span-4">
          {letters.map((l) => {
            const isSelected = l.id === selectedId;
            const isActive = l.id === activeLetterId;
            return (
              <div
                key={l.id}
                onClick={() => handleSelect(l)}
                className={`cursor-pointer rounded-2xl border p-4 transition ${
                  isSelected
                    ? 'border-gold-300 bg-burgundy-800/90'
                    : 'border-gold-400/20 bg-burgundy-900/70 hover:border-gold-400/45'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="font-display text-lg font-medium text-cream-50">{l.title}</p>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleDuplicate(l);
                      }}
                      title="Duplicate"
                      className="rounded-lg p-1 text-cream-300/70 hover:bg-burgundy-950 hover:text-gold-200"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setDeleteTarget(l);
                      }}
                      title="Delete"
                      className="rounded-lg p-1 text-red-300/75 hover:bg-red-900/40"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider">
                  <span
                    className={`rounded-full px-2 py-0.5 ${
                      l.is_published
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-cream-200/15 text-cream-200/80'
                    }`}
                  >
                    {l.is_published ? 'Published' : 'Draft'}
                  </span>
                  {isActive && (
                    <span className="rounded-full bg-gold-400/25 px-2 py-0.5 text-gold-200">
                      Active on Site
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Rich editor / Parchment Preview */}
        <div className="lg:col-span-8">
          {!draft ? (
            <div className="rounded-2xl border border-dashed border-gold-400/30 p-10 text-center text-sm text-cream-200/70">
              Select a letter or create a new one.
            </div>
          ) : (
            <div className="space-y-4 rounded-2xl border border-gold-400/30 bg-burgundy-900/80 p-5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] uppercase tracking-wider text-gold-200/80">
                    Letter Title
                  </label>
                  <input
                    type="text"
                    dir="auto"
                    value={draft.title}
                    onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                    className="w-full rounded-xl border border-gold-400/25 bg-burgundy-950/80 px-3 py-2 text-sm text-cream-100 focus:border-gold-300 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] uppercase tracking-wider text-gold-200/80">
                    Decorative Card Label
                  </label>
                  <input
                    type="text"
                    value={draft.intro_text}
                    onChange={(e) => setDraft({ ...draft, intro_text: e.target.value })}
                    className="w-full rounded-xl border border-gold-400/25 bg-burgundy-950/80 px-3 py-2 text-sm text-cream-100 focus:border-gold-300 focus:outline-none"
                  />
                </div>
              </div>

              {/* Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-gold-400/20 bg-burgundy-950/70 p-2">
                <div className="flex flex-wrap items-center gap-1">
                  <button
                    type="button"
                    onClick={() => execFmt('bold')}
                    className="rounded-lg p-2 text-cream-100 hover:bg-burgundy-800"
                    title="Bold"
                  >
                    <Bold className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => execFmt('italic')}
                    className="rounded-lg p-2 text-cream-100 hover:bg-burgundy-800"
                    title="Italic"
                  >
                    <Italic className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => execFmt('formatBlock', 'H2')}
                    className="rounded-lg p-2 text-cream-100 hover:bg-burgundy-800"
                    title="Heading"
                  >
                    <Heading2 className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => execFmt('formatBlock', 'P')}
                    className="rounded-lg p-2 text-cream-100 hover:bg-burgundy-800"
                    title="Paragraph"
                  >
                    <Pilcrow className="h-4 w-4" />
                  </button>
                  <span className="mx-1 h-4 w-px bg-gold-400/25" />
                  <button
                    type="button"
                    onClick={() => {
                      const sel = window.getSelection();
                      const node = sel?.anchorNode;
                      const el =
                        (node?.nodeType === 1 ? node : node?.parentElement) as HTMLElement | null;
                      const block = el?.closest('p,h2,h3,div') as HTMLElement | null;
                      if (block && block !== editorRef.current) {
                        block.setAttribute('dir', 'rtl');
                        block.style.textAlign = 'right';
                      } else {
                        execFmt('justifyRight');
                      }
                      if (draft && editorRef.current) {
                        setDraft({ ...draft, body_html: editorRef.current.innerHTML });
                      }
                    }}
                    className="rounded-lg border border-gold-400/25 px-2 py-1 text-[10px] font-semibold text-gold-200 hover:bg-burgundy-800"
                    title="Set current paragraph to Arabic RTL"
                  >
                    RTL
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const sel = window.getSelection();
                      const node = sel?.anchorNode;
                      const el =
                        (node?.nodeType === 1 ? node : node?.parentElement) as HTMLElement | null;
                      const block = el?.closest('p,h2,h3,div') as HTMLElement | null;
                      if (block && block !== editorRef.current) {
                        block.setAttribute('dir', 'ltr');
                        block.style.textAlign = 'left';
                      } else {
                        execFmt('justifyLeft');
                      }
                      if (draft && editorRef.current) {
                        setDraft({ ...draft, body_html: editorRef.current.innerHTML });
                      }
                    }}
                    className="rounded-lg border border-gold-400/25 px-2 py-1 text-[10px] font-semibold text-gold-200 hover:bg-burgundy-800"
                    title="Set current paragraph to English LTR"
                  >
                    LTR
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewMode((p) => !p)}
                  className="rounded-lg border border-gold-400/35 px-3 py-1.5 text-xs font-medium text-gold-200 hover:bg-burgundy-800"
                >
                  {previewMode ? 'Back to Editor' : 'Preview Parchment'}
                </button>
              </div>

              {previewMode ? (
                <div className="parchment-paper max-h-[380px] overflow-y-auto rounded-xl border-2 border-gold-500/70 p-6 text-burgundy-900">
                  <h3
                    dir="auto"
                    className="font-display text-2xl font-semibold text-burgundy-800"
                    style={{ unicodeBidi: 'plaintext', fontFamily: "'Cormorant Garamond', 'Amiri', Georgia, serif" }}
                  >
                    {draft.title}
                  </h3>
                  <div
                    dir="auto"
                    className="letter-rich-text mt-4 font-display text-base"
                    dangerouslySetInnerHTML={{ __html: draft.body_html }}
                  />
                  <p dir="auto" className="mt-5 font-script text-3xl text-burgundy-800" style={{ unicodeBidi: 'plaintext' }}>
                    {draft.signature}
                  </p>
                </div>
              ) : (
                <div
                  ref={editorRef}
                  dir="auto"
                  contentEditable
                  suppressContentEditableWarning
                  onInput={() => {
                    if (editorRef.current) {
                      setDraft({ ...draft, body_html: editorRef.current.innerHTML });
                    }
                  }}
                  className="letter-rich-text luxury-scroll min-h-[240px] max-h-[380px] overflow-y-auto rounded-xl border border-gold-400/25 bg-burgundy-950/85 p-4 text-sm text-cream-100 focus:border-gold-300 focus:outline-none"
                />
              )}

              <div>
                <label className="mb-1 block text-[11px] uppercase tracking-wider text-gold-200/80">
                  Signature
                </label>
                <input
                  type="text"
                  dir="auto"
                  value={draft.signature}
                  onChange={(e) => setDraft({ ...draft, signature: e.target.value })}
                  className="w-full rounded-xl border border-gold-400/25 bg-burgundy-950/80 px-3 py-2 text-sm text-cream-100 focus:border-gold-300 focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-gold-400/20 pt-4">
                <button
                  type="button"
                  disabled={!draft.is_published || draft.id === activeLetterId}
                  onClick={() => void handleSetActive(draft.id)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-gold-400/40 bg-burgundy-800 px-3.5 py-2 text-xs font-medium text-gold-200 transition hover:bg-burgundy-700 disabled:opacity-45"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>
                    {draft.id === activeLetterId ? 'Active Letter' : 'Set as Active Public Letter'}
                  </span>
                </button>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleSave()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-gold-400/35 px-4 py-2 text-xs font-medium text-cream-100 hover:bg-burgundy-800"
                  >
                    <Save className="h-3.5 w-3.5" /> Save
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSave(!draft.is_published)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-b from-gold-300 to-gold-500 px-4 py-2 text-xs font-semibold text-burgundy-950 shadow-gold"
                  >
                    {draft.is_published ? (
                      <>
                        <EyeOff className="h-3.5 w-3.5" /> Unpublish
                      </>
                    ) : (
                      <>
                        <Eye className="h-3.5 w-3.5" /> Publish
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete letter?"
        message={`Permanently delete "${deleteTarget?.title}"?`}
        confirmLabel="Delete Letter"
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
