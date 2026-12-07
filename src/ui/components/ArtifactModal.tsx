import React, { useState } from "react";
import { X } from "lucide-react";
import {
  ARTIFACT_TYPE_OPTIONS,
  type ArtifactType,
  type ResearchArtifact,
} from "../../shared/types.ts";
import { normalizeTags } from "../../shared/utils.ts";

export interface ArtifactFormValues {
  type: ArtifactType;
  title: string;
  url?: string;
  summary?: string;
  content?: string;
  tags: string[];
}

interface ArtifactModalProps {
  editing?: ResearchArtifact | null;
  busy?: boolean;
  onClose: () => void;
  onSubmit: (values: ArtifactFormValues) => void | Promise<void>;
}

export function ArtifactModal({ editing, busy, onClose, onSubmit }: ArtifactModalProps) {
  const [type, setType] = useState<ArtifactType>(editing?.type ?? "paper");
  const [title, setTitle] = useState(editing?.title ?? "");
  const [url, setUrl] = useState(editing?.url ?? "");
  const [summary, setSummary] = useState(editing?.summary ?? "");
  const [content, setContent] = useState(editing?.content ?? "");
  const [tagsRaw, setTagsRaw] = useState((editing?.tags ?? []).join(", "));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    void onSubmit({
      type,
      title: title.trim(),
      url: url.trim() || undefined,
      summary: summary.trim() || undefined,
      content: content.trim() || undefined,
      tags: normalizeTags(tagsRaw),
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
          <h3 className="re-modal-title">
            {editing ? "Edit Artifact" : "Add Research Artifact"}
          </h3>
          <button type="button" className="re-btn re-btn-ghost re-btn-sm" onClick={onClose}>
            <X size={14} />
          </button>
        </div>

        <div className="re-modal-body">
          <div className="re-grid-2">
            <label className="re-field">
              <span className="re-label">Type</span>
              <select
                className="re-select"
                value={type}
                onChange={(e) => setType(e.target.value as ArtifactType)}
              >
                {ARTIFACT_TYPE_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="re-field">
              <span className="re-label">Tags</span>
              <input
                className="re-input"
                value={tagsRaw}
                onChange={(e) => setTagsRaw(e.target.value)}
                placeholder="spec, benchmark, rust"
              />
            </label>
          </div>

          <label className="re-field">
            <span className="re-label">Title *</span>
            <input
              className="re-input"
              required
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Paper, repository, or snippet title"
            />
          </label>

          <label className="re-field">
            <span className="re-label">URL (optional)</span>
            <input
              className="re-input"
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://…"
            />
          </label>

          <label className="re-field">
            <span className="re-label">Summary / Key Takeaway</span>
            <textarea
              className="re-textarea"
              rows={2}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Why this source matters…"
            />
          </label>

          <label className="re-field">
            <span className="re-label">Code Snippet / Excerpt (optional)</span>
            <textarea
              className="re-textarea re-textarea-mono"
              rows={4}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Paste code, WIT interface, benchmark numbers, or quotes…"
            />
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
            {busy ? "Saving…" : editing ? "Save Artifact" : "Add Artifact"}
          </button>
        </div>
      </form>
    </div>
  );
}
