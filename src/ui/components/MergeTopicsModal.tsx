import React, { useMemo, useState } from "react";
import { GitMerge, X } from "lucide-react";
import type { ResearchTopic } from "../../shared/types.ts";
import { computeMergePreview } from "../../shared/utils.ts";

export interface MergeFormValues {
  targetTopicId: string;
  sourceTopicIds: string[];
  newTitle?: string;
  appendSummaries: boolean;
  keepSources: boolean;
}

interface MergeTopicsModalProps {
  topics: ResearchTopic[];
  initialTargetId?: string;
  busy?: boolean;
  onClose: () => void;
  onSubmit: (values: MergeFormValues) => void | Promise<void>;
}

export function MergeTopicsModal({
  topics,
  initialTargetId,
  busy,
  onClose,
  onSubmit,
}: MergeTopicsModalProps) {
  const defaultTarget =
    topics.find((t) => t.id === initialTargetId)?.id ?? topics[0]?.id ?? "";
  const [targetId, setTargetId] = useState(defaultTarget);
  const [sourceIds, setSourceIds] = useState<string[]>([]);
  const [newTitle, setNewTitle] = useState("");
  const [appendSummaries, setAppendSummaries] = useState(true);
  const [keepSources, setKeepSources] = useState(false);

  const target = useMemo(
    () => topics.find((t) => t.id === targetId),
    [topics, targetId],
  );
  const candidates = useMemo(
    () => topics.filter((t) => t.id !== targetId),
    [topics, targetId],
  );
  const selectedSources = useMemo(
    () => candidates.filter((t) => sourceIds.includes(t.id)),
    [candidates, sourceIds],
  );
  const preview = useMemo(
    () => computeMergePreview(target, selectedSources),
    [target, selectedSources],
  );

  const toggleSource = (id: string) => {
    setSourceIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const handleTargetChange = (nextTarget: string) => {
    setTargetId(nextTarget);
    setSourceIds((prev) => prev.filter((id) => id !== nextTarget));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetId || selectedSources.length === 0) return;
    void onSubmit({
      targetTopicId: targetId,
      sourceTopicIds: selectedSources.map((s) => s.id),
      newTitle: newTitle.trim() || undefined,
      appendSummaries,
      keepSources,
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
          <h3 className="re-modal-title" style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <GitMerge size={15} />
            Merge Research Topics
          </h3>
          <button type="button" className="re-btn re-btn-ghost re-btn-sm" onClick={onClose}>
            <X size={14} />
          </button>
        </div>

        <div className="re-modal-body">
          <label className="re-field">
            <span className="re-label">Target Topic (absorbs selected sources)</span>
            <select
              className="re-select"
              value={targetId}
              onChange={(e) => handleTargetChange(e.target.value)}
            >
              {topics.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title} ({t.artifacts.length} artifacts, {t.notes.length} notes)
                </option>
              ))}
            </select>
          </label>

          <div className="re-field">
            <span className="re-label">
              Select Source Topics to Merge * ({selectedSources.length} selected)
            </span>
            <div className="re-merge-list">
              {candidates.map((c) => {
                const checked = sourceIds.includes(c.id);
                return (
                  <label
                    key={c.id}
                    className={`re-merge-option ${checked ? "re-merge-option-selected" : ""}`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleSource(c.id)}
                      style={{ marginTop: 2 }}
                    />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 600, fontSize: 12.5 }}>{c.title}</div>
                      <div style={{ fontSize: 11, color: "var(--re-muted)" }}>
                        {c.status} · {c.artifacts.length} artifacts · {c.notes.length} notes
                        {c.tags.length > 0 && ` · #${c.tags.slice(0, 3).join(" #")}`}
                      </div>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>

          {selectedSources.length > 0 && target && (
            <div className="re-preview-box">
              <div style={{ fontWeight: 650, marginBottom: 4 }}>Live Merge Preview</div>
              <ul style={{ margin: 0, paddingLeft: 18 }}>
                <li>
                  <strong>+{preview.incomingArtifacts}</strong> artifact(s) transferred
                  {preview.duplicateArtifacts > 0
                    ? ` (${preview.duplicateArtifacts} matching URL(s) deduplicated & tags merged)`
                    : ""}
                </li>
                <li>
                  <strong>+{preview.incomingNotes}</strong> note(s) transferred with{" "}
                  <code>from: source</code> provenance badges
                </li>
                <li>
                  <strong>{preview.unifiedTagCount}</strong> unified tag(s) on{" "}
                  <strong>{newTitle.trim() || target.title}</strong>
                </li>
                <li>
                  Source topics will be{" "}
                  <strong>{keepSources ? "archived (preserved)" : "removed after merge"}</strong>
                </li>
              </ul>
            </div>
          )}

          <label className="re-field">
            <span className="re-label">Rename Target Topic (optional)</span>
            <input
              className="re-input"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder={target?.title ?? "Keep current title"}
            />
          </label>

          <label className="re-checkbox-row">
            <input
              type="checkbox"
              checked={appendSummaries}
              onChange={(e) => setAppendSummaries(e.target.checked)}
            />
            <span>Append source summaries into target summary</span>
          </label>

          <label className="re-checkbox-row">
            <input
              type="checkbox"
              checked={keepSources}
              onChange={(e) => setKeepSources(e.target.checked)}
            />
            <span>Keep source topics as archived (instead of deleting)</span>
          </label>
        </div>

        <div className="re-modal-foot">
          <button type="button" className="re-btn" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button
            type="submit"
            className="re-btn re-btn-primary"
            disabled={busy || !targetId || selectedSources.length === 0}
          >
            <GitMerge size={13} />
            {busy
              ? "Merging…"
              : `Merge ${selectedSources.length || ""} Topic${selectedSources.length === 1 ? "" : "s"}`}
          </button>
        </div>
      </form>
    </div>
  );
}
