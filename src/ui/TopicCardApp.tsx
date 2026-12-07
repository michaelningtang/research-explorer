import { useState } from "react";
import { useApp, useHostStyles } from "@modelcontextprotocol/ext-apps/react";
import {
  Check,
  Copy,
  ExternalLink,
  GitMerge,
  Pin,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import type { ResearchTopic, TopicCardPayload } from "../shared/types.ts";
import { formatShortDate, topicToMarkdown } from "../shared/utils.ts";
import { MarkdownText } from "./components/MarkdownText.tsx";

export function TopicCardApp() {
  const [topic, setTopic] = useState<ResearchTopic | null>(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);

  const { app, isConnected } = useApp({
    appInfo: { name: "Research Topic Card", version: "1.0.0" },
    capabilities: {},
    onAppCreated: (createdApp) => {
      createdApp.ontoolresult = (result) => {
        const sc = result.structuredContent as Partial<TopicCardPayload> | undefined;
        if (sc?.topic) {
          setTopic(sc.topic);
        }
      };
    },
  });

  useHostStyles(app, app?.getHostContext());

  const handleOpenLink = (url: string) => {
    if (app && isConnected) {
      void app.openLink({ url }).catch(() => {
        window.open(url, "_blank", "noopener,noreferrer");
      });
    } else {
      window.open(url, "_blank", "noopener,noreferrer");
    }
  };

  const handleRefresh = async () => {
    if (!app || !isConnected || !topic) return;
    try {
      setBusy(true);
      const res = await app.callServerTool({
        name: "get_topic",
        arguments: { topicId: topic.id },
      });
      const sc = res.structuredContent as { topic?: ResearchTopic } | undefined;
      if (sc?.topic) setTopic(sc.topic);
    } finally {
      setBusy(false);
    }
  };

  const handleSynthesize = async () => {
    if (!app || !isConnected || !topic) return;
    await app.sendMessage({
      role: "user",
      content: [
        {
          type: "text",
          text: `Synthesize research topic "${topic.title}" (topicId: ${topic.id}) into an Executive Summary, Key Findings, Architectural Trade-offs, and Open Questions.`,
        },
      ],
    });
  };

  const handleCopyMd = async () => {
    if (!topic) return;
    try {
      await navigator.clipboard.writeText(topicToMarkdown(topic));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore if clipboard blocked
    }
  };

  if (!topic) {
    return (
      <div style={{ padding: 12 }}>
        <div className="re-empty">Loading research topic card…</div>
      </div>
    );
  }

  return (
    <div style={{ padding: 8 }}>
      <div className="re-inline-card">
        <div className="re-detail-head">
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <span className={`re-dot re-dot-${topic.status}`} style={{ marginTop: 0 }} />
            <h2 style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>{topic.title}</h2>
            {topic.pinned && <Pin size={12} style={{ color: "var(--re-warning)" }} />}
            <span className="re-type-badge">{topic.status}</span>
          </div>

          <div className="re-actions">
            {isConnected && (
              <button
                type="button"
                className="re-btn re-btn-primary re-btn-sm"
                onClick={() => void handleSynthesize()}
              >
                <Sparkles size={11} /> Synthesize
              </button>
            )}
            <button
              type="button"
              className="re-btn re-btn-sm"
              onClick={() => void handleCopyMd()}
            >
              {copied ? <Check size={11} /> : <Copy size={11} />}
              {copied ? "Copied .md" : "Copy .md"}
            </button>
            {isConnected && (
              <button
                type="button"
                className="re-btn re-btn-sm"
                disabled={busy}
                title="Refresh"
                onClick={() => void handleRefresh()}
              >
                <RefreshCw size={11} />
              </button>
            )}
          </div>
        </div>

        {topic.summary && (
          <p style={{ margin: 0, color: "var(--re-muted)", fontSize: 12.5 }}>{topic.summary}</p>
        )}

        {topic.tags.length > 0 && (
          <div className="re-pill-row">
            {topic.tags.map((tg) => (
              <span key={tg} className="re-tag-chip" style={{ cursor: "default" }}>
                #{tg}
              </span>
            ))}
            {topic.mergedFrom.length > 0 && (
              <span className="re-badge-merge">
                <GitMerge size={10} /> {topic.mergedFrom.length} merged
              </span>
            )}
          </div>
        )}

        {topic.artifacts.length > 0 && (
          <div>
            <div className="re-section-title">Artifacts ({topic.artifacts.length})</div>
            <div className="re-stack" style={{ gap: 6 }}>
              {topic.artifacts.slice(0, 4).map((art) => (
                <div
                  key={art.id}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 8,
                    padding: "6px 8px",
                    borderRadius: 6,
                    background: "var(--re-bg)",
                    border: "1px solid var(--re-border)",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
                    <span className="re-type-badge">{art.type}</span>
                    <span
                      style={{
                        fontWeight: 550,
                        fontSize: 12,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {art.title}
                    </span>
                  </div>
                  {art.url && (
                    <button
                      type="button"
                      className="re-link"
                      style={{ flexShrink: 0 }}
                      onClick={() => handleOpenLink(art.url!)}
                    >
                      <ExternalLink size={12} /> Open
                    </button>
                  )}
                </div>
              ))}
              {topic.artifacts.length > 4 && (
                <div style={{ fontSize: 11, color: "var(--re-muted)" }}>
                  +{topic.artifacts.length - 4} more artifact(s) in the full Research Explorer
                </div>
              )}
            </div>
          </div>
        )}

        {topic.notes.length > 0 && (
          <div>
            <div className="re-section-title">Latest Note ({topic.notes.length} total)</div>
            <div
              style={{
                padding: "8px 10px",
                borderRadius: 6,
                background: "var(--re-bg)",
                border: "1px solid var(--re-border)",
              }}
            >
              <div style={{ fontWeight: 600, fontSize: 12, marginBottom: 4 }}>
                {topic.notes[0].pinned ? "★ " : ""}
                {topic.notes[0].title}
              </div>
              <MarkdownText text={topic.notes[0].body} />
            </div>
          </div>
        )}

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            fontSize: 11,
            color: "var(--re-muted)",
            borderTop: "1px solid var(--re-border)",
            paddingTop: 8,
          }}
        >
          <span>ID: {topic.id}</span>
          <span>Updated {formatShortDate(topic.updatedAt)}</span>
        </div>
      </div>
    </div>
  );
}
