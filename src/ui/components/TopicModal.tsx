import React, { useState } from "react";
import { X } from "lucide-react";
import {
  STATUS_OPTIONS,
  type ResearchTopic,
  type TopicStatus,
} from "../../shared/types.ts";
import { normalizeTags } from "../../shared/utils.ts";

export interface TopicFormValues {
  title: string;
  summary: string;
  status: TopicStatus;
  tags: string[];
  pinned: boolean;
}

interface TopicModalProps {
  editing?: ResearchTopic | null;
  busy?: boolean;
  onClose: () => void;
  onSubmit: (values: TopicFormValues) => void | Promise<void>;
}

export function TopicModal({ editing, busy, onClose, onSubmit }: TopicModalProps) {
  const [title, setTitle] = useState(editing?.title ?? "");
  const [summary, setSummary] = useState(editing?.summary ?? "");
  const [status, setStatus] = useState<TopicStatus>(editing?.status ?? "exploring");
  const [tagsRaw, setTagsRaw] = useState((editing?.tags ?? []).join(", "));
  const [pinned, setPinned] = useState(Boolean(editing?.pinned));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    void onSubmit({
      title: title.trim(),
      summary: summary.trim(),
      status,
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
          <h3 className="re-modal-title">
            {editing ? "Edit Research Topic" : "New Research Topic"}
          </h3>
          <button type="button" className="re-btn re-btn-ghost re-btn-sm" onClick={onClose}>
            <X size={14} />
          </button>
        </div>

        <div className="re-modal-body">
          <label className="re-field">
            <span className="re-label">Title *</span>
            <input
              className="re-input"
              required
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. WebGPU Compute Shaders"
            />
          </label>

          <label className="re-field">
            <span className="re-label">Summary</span>
            <textarea
              className="re-textarea"
              rows={3}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Research objective, hypotheses, and scope…"
            />
          </label>

          <div className="re-grid-2">
            <label className="re-field">
              <span className="re-label">Status</span>
              <select
                className="re-select"
                value={status}
                onChange={(e) => setStatus(e.target.value as TopicStatus)}
              >
                {STATUS_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="re-field">
              <span className="re-label">Tags (comma-separated)</span>
              <input
                className="re-input"
                value={tagsRaw}
                onChange={(e) => setTagsRaw(e.target.value)}
                placeholder="gpu, shaders, compilers"
              />
            </label>
          </div>

          <label className="re-checkbox-row">
            <input
              type="checkbox"
              checked={pinned}
              onChange={(e) => setPinned(e.target.checked)}
            />
            <span>Pin topic to top of sidebar</span>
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
            {busy ? "Saving…" : editing ? "Save Changes" : "Create Topic"}
          </button>
        </div>
      </form>
    </div>
  );
}
