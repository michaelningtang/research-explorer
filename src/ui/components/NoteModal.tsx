import React, { useState } from "react";
import { X } from "lucide-react";
import type { ResearchNote } from "../../shared/types.ts";
import { normalizeTags } from "../../shared/utils.ts";

export interface NoteFormValues {
  title: string;
  body: string;
  tags: string[];
  pinned: boolean;
}

interface NoteModalProps {
  editing?: ResearchNote | null;
  busy?: boolean;
  onClose: () => void;
  onSubmit: (values: NoteFormValues) => void | Promise<void>;
}

export function NoteModal({ editing, busy, onClose, onSubmit }: NoteModalProps) {
  const [title, setTitle] = useState(editing?.title ?? "");
  const [body, setBody] = useState(editing?.body ?? "");
  const [tagsRaw, setTagsRaw] = useState((editing?.tags ?? []).join(", "));
  const [pinned, setPinned] = useState(Boolean(editing?.pinned));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    void onSubmit({
      title: title.trim(),
      body: body.trim(),
      tags: normalizeTags(tagsRaw),
      pinned,
    });
  };

  return (
    <div
      className="re-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form className="re-modal" onSubmit={handleSubmit}>
        <div className="re-modal-head">
          <h3 className="re-modal-title">{editing ? "Edit Note" : "Add Research Note"}</h3>
          <button type="button" className="re-btn re-btn-ghost re-btn-sm" onClick={onClose}>
            <X size={14} />
          </button>
        </div>

        <div className="re-modal-body">
          <label className="re-field">
            <span className="re-label">Heading *</span>
            <input
              className="re-input"
              required
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Architecture trade-offs"
            />
          </label>

          <label className="re-field">
            <span className="re-label">
              Body (supports **bold**, *italic*, `code`, and - bullet lists)
            </span>
            <textarea
              className="re-textarea"
              rows={6}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Capture findings, trade-offs, benchmark notes, or open questions…"
            />
          </label>

          <label className="re-field">
            <span className="re-label">Tags</span>
            <input
              className="re-input"
              value={tagsRaw}
              onChange={(e) => setTagsRaw(e.target.value)}
              placeholder="tradeoffs, synthesis, open-questions"
            />
          </label>

          <label className="re-checkbox-row">
            <input
              type="checkbox"
              checked={pinned}
              onChange={(e) => setPinned(e.target.checked)}
            />
            <span>Pin note to top of topic</span>
          </label>
        </div>

        <div className="re-modal-foot">
          <button type="button" className="re-btn" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button
            type="submit"
            className="re-btn re-btn-primary"
            disabled={busy || !title.trim()}
          >
            {busy ? "Saving…" : editing ? "Save Note" : "Add Note"}
          </button>
        </div>
      </form>
    </div>
  );
}
