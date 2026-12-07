import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useApp, useHostStyles, type App } from "@modelcontextprotocol/ext-apps/react";
import {
  ArrowLeft,
  Check,
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  GitMerge,
  Pencil,
  Pin,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import {
  STATUS_OPTIONS,
  type ExplorerPayload,
  type ResearchArtifact,
  type ResearchNote,
  type ResearchTopic,
  type TopicStatus,
} from "../shared/types.ts";
import {
  collectAllTags,
  filterTopics,
  formatShortDate,
  normalizeTags,
  slugify,
  sortTopics,
  topicToMarkdown,
} from "../shared/utils.ts";
import { ArtifactModal, type ArtifactFormValues } from "./components/ArtifactModal.tsx";
import { MarkdownText } from "./components/MarkdownText.tsx";
import { MergeTopicsModal, type MergeFormValues } from "./components/MergeTopicsModal.tsx";
import { NoteModal, type NoteFormValues } from "./components/NoteModal.tsx";
import { TopicModal, type TopicFormValues } from "./components/TopicModal.tsx";

type ModalState =
  | { kind: "none" }
  | { kind: "topic"; editing: ResearchTopic | null }
  | { kind: "artifact"; editing: ResearchArtifact | null }
  | { kind: "note"; editing: ResearchNote | null }
  | { kind: "merge"; initialTargetId?: string };

interface FileSession {
  name: string;
  resourceUri: string;
  canWrite: boolean;
}

const STANDALONE_SEED: ResearchTopic[] = [
  {
    id: "topic_wasm_cm",
    title: "WebAssembly Component Model & WASI 0.2",
    summary:
      "Investigating polyglot module composition with WIT interfaces, WASI Preview 2 capabilities, and production overhead compared to containers.",
    status: "active",
    tags: ["wasm", "systems", "runtimes", "compilers"],
    pinned: true,
    artifacts: [
      {
        id: "art_wit_spec",
        type: "doc",
        title: "Component Model & WIT Specification",
        url: "https://component-model.bytecodealliance.org/",
        summary:
          "Canonical guide to WIT interface definitions, worlds, and canonical ABI lowering.",
        tags: ["spec", "wit"],
        createdAt: "2026-11-18T10:15:00.000Z",
        updatedAt: "2026-11-18T10:15:00.000Z",
      },
      {
        id: "art_wasmtime",
        type: "repo",
        title: "bytecodealliance/wasmtime",
        url: "https://github.com/bytecodealliance/wasmtime",
        summary:
          "Reference Rust runtime with Cranelift JIT, epoch interruption, and WASI 0.2 HTTP/CLI bindings.",
        tags: ["rust", "runtime"],
        createdAt: "2026-11-18T10:15:00.000Z",
        updatedAt: "2026-11-18T10:15:00.000Z",
      },
    ],
    notes: [
      {
        id: "note_wasm_coldstart",
        title: "Cold-start & memory footprint observations",
        body: "Pre-compiled Wasmtime modules instantiate in sub-millisecond ranges (< 0.4ms) with ~2-4MB baseline memory per instance.",
        pinned: true,
        tags: ["performance"],
        createdAt: "2026-11-24T16:40:00.000Z",
        updatedAt: "2026-11-24T16:40:00.000Z",
      },
    ],
    mergedFrom: [],
    createdAt: "2026-11-18T10:15:00.000Z",
    updatedAt: "2026-11-24T16:40:00.000Z",
  },
];

function decodeBase64Utf8(b64: string): string {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

function downloadBlob(filename: string, mime: string, content: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function makeClientId(prefix: string): string {
  return `${prefix}_${Math.random().toString(16).slice(2, 10)}`;
}

function extractPayload(result: unknown): Partial<ExplorerPayload> & {
  fileMode?: boolean;
  file?: { name: string; resourceUri: string } | null;
} {
  if (!result || typeof result !== "object") return {};
  const r = result as {
    structuredContent?: Record<string, unknown>;
    content?: Array<{ type: string; text?: string }>;
  };
  if (r.structuredContent && typeof r.structuredContent === "object") {
    return r.structuredContent as Partial<ExplorerPayload> & {
      fileMode?: boolean;
      file?: { name: string; resourceUri: string } | null;
    };
  }
  return {};
}

export function ExplorerApp() {
  const [topics, setTopics] = useState<ResearchTopic[]>([]);
  const [selectedTopicId, setSelectedTopicId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<TopicStatus | "all">("all");
  const [tagFilter, setTagFilter] = useState<string | null>(null);
  const [detailTab, setDetailTab] = useState<"all" | "artifacts" | "notes">("all");
  const [mobileShowDetail, setMobileShowDetail] = useState(false);
  const [modal, setModal] = useState<ModalState>({ kind: "none" });
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [fileSession, setFileSession] = useState<FileSession | null>(null);

  const toastTimerRef = useRef<number | null>(null);
  const receivedToolResultRef = useRef(false);
  const appRef = useRef<App | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  const applyWorkspacePayload = useCallback((payload: Partial<ExplorerPayload>) => {
    if (Array.isArray(payload.topics)) {
      const sorted = sortTopics(payload.topics);
      setTopics(sorted);
      setSelectedTopicId((prev) => {
        if (payload.selectedTopicId && sorted.some((t) => t.id === payload.selectedTopicId)) {
          return payload.selectedTopicId;
        }
        if (prev && sorted.some((t) => t.id === prev)) return prev;
        return sorted[0]?.id ?? null;
      });
    }
    if (typeof payload.searchQuery === "string") setSearchQuery(payload.searchQuery);
    if (payload.statusFilter) setStatusFilter(payload.statusFilter);
    if (payload.tagFilter !== undefined) setTagFilter(payload.tagFilter);
    if (payload.openMergeModal) {
      setModal({ kind: "merge", initialTargetId: payload.selectedTopicId });
    }
    setLoading(false);
  }, []);

  const loadResearchFile = useCallback(
    async (mcpApp: App, file: { name: string; resourceUri: string }) => {
      try {
        setLoading(true);
        const hostCtx = mcpApp.getHostContext() as Record<string, unknown> | undefined;
        const resourceCap = hostCtx?.["com.google.antigravity/resources"] as
          | { write?: boolean }
          | undefined;
        setFileSession({
          name: file.name,
          resourceUri: file.resourceUri,
          canWrite: Boolean(resourceCap?.write),
        });

        const res = (await mcpApp.request(
          {
            method: "resources/read",
            params: { uri: file.resourceUri },
          } as never,
          {} as never,
        )) as { contents?: Array<{ text?: string; blob?: string }> };

        const first = res?.contents?.[0];
        const rawText = first?.text ?? (first?.blob ? decodeBase64Utf8(first.blob) : "");
        const parsed = rawText.trim() ? JSON.parse(rawText) : { version: 1, topics: [] };
        const list: ResearchTopic[] = Array.isArray(parsed)
          ? parsed
          : Array.isArray(parsed?.topics)
            ? parsed.topics
            : [];
        applyWorkspacePayload({ topics: list });
      } catch (err) {
        showToast(
          `Failed to read ${file.name}: ${err instanceof Error ? err.message : String(err)}`,
        );
        setLoading(false);
      }
    },
    [applyWorkspacePayload, showToast],
  );

  const { app, isConnected, error } = useApp({
    appInfo: { name: "Technology Research Explorer", version: "1.0.0" },
    capabilities: {},
    onAppCreated: (createdApp) => {
      appRef.current = createdApp;
      createdApp.ontoolresult = (result) => {
        receivedToolResultRef.current = true;
        const payload = extractPayload(result);
        if (payload.fileMode && payload.file?.resourceUri) {
          void loadResearchFile(createdApp, payload.file);
          return;
        }
        applyWorkspacePayload(payload);
      };
      createdApp.onerror = (err) => {
        showToast(err instanceof Error ? err.message : String(err));
      };
    },
  });

  useHostStyles(app, app?.getHostContext());

  const isStandalone = Boolean(error) || (typeof window !== "undefined" && window.parent === window);

  const refreshFromServer = useCallback(async () => {
    if (!app || !isConnected || fileSession) return;
    try {
      setBusy(true);
      const res = await app.callServerTool({ name: "list_topics", arguments: {} });
      applyWorkspacePayload(extractPayload(res));
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to refresh topics");
    } finally {
      setBusy(false);
    }
  }, [app, isConnected, fileSession, applyWorkspacePayload, showToast]);

  // Initial load when opened manually from sidebar/menu or standalone browser
  useEffect(() => {
    if (isStandalone) {
      setTopics(STANDALONE_SEED);
      setSelectedTopicId(STANDALONE_SEED[0]?.id ?? null);
      setLoading(false);
      return;
    }
    if (!isConnected || !app) return;
    const timer = window.setTimeout(() => {
      if (!receivedToolResultRef.current) {
        void refreshFromServer();
      }
    }, 150);
    return () => window.clearTimeout(timer);
  }, [isConnected, app, isStandalone, refreshFromServer]);

  const persistFileIfNeeded = useCallback(
    async (nextTopics: ResearchTopic[]) => {
      if (!fileSession || !app || !fileSession.canWrite) return;
      try {
        await app.request(
          {
            method: "com.google.antigravity/resources/write",
            params: {
              uri: fileSession.resourceUri,
              text: JSON.stringify({ version: 1, topics: nextTopics }, null, 2),
            },
          } as never,
          {} as never,
        );
      } catch (err) {
        showToast(
          `Could not save ${fileSession.name}: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    },
    [fileSession, app, showToast],
  );

  const sortedAllTopics = useMemo(() => sortTopics(topics), [topics]);
  const allTags = useMemo(() => collectAllTags(topics), [topics]);
  const visibleTopics = useMemo(
    () =>
      filterTopics(topics, {
        status: statusFilter,
        tag: tagFilter,
        query: searchQuery,
      }),
    [topics, statusFilter, tagFilter, searchQuery],
  );

  const activeTopic = useMemo(() => {
    if (selectedTopicId) {
      const found = sortedAllTopics.find((t) => t.id === selectedTopicId);
      if (found) return found;
    }
    return sortedAllTopics[0] ?? null;
  }, [sortedAllTopics, selectedTopicId]);

  const totalArtifacts = useMemo(
    () => topics.reduce((sum, t) => sum + t.artifacts.length, 0),
    [topics],
  );
  const totalNotes = useMemo(
    () => topics.reduce((sum, t) => sum + t.notes.length, 0),
    [topics],
  );
  const canMerge = topics.length >= 2;
  const isReadOnlyFile = Boolean(fileSession && !fileSession.canWrite);

  // Best-effort model context sync when active topic changes (ignored in global full-page mode)
  useEffect(() => {
    if (!app || !isConnected || !activeTopic) return;
    void app
      .updateModelContext({
        content: [
          {
            type: "text",
            text: `User is viewing research topic "${activeTopic.title}" (id: ${activeTopic.id}, status: ${activeTopic.status}, ${activeTopic.artifacts.length} artifacts, ${activeTopic.notes.length} notes).`,
          },
        ],
      })
      .catch(() => {
        // Conversation-only capability may be omitted in global full-page mode
      });
  }, [app, isConnected, activeTopic?.id, activeTopic?.updatedAt]);

  const runServerMutation = useCallback(
    async (
      toolName: string,
      args: Record<string, unknown>,
      toastMsg: string,
      localFallback: (prev: ResearchTopic[]) => {
        nextTopics: ResearchTopic[];
        nextSelectedId?: string | null;
      },
    ) => {
      if (isReadOnlyFile) {
        showToast("This .research file is read-only.");
        return;
      }
      if (fileSession || !app || !isConnected) {
        const { nextTopics, nextSelectedId } = localFallback(topics);
        const sorted = sortTopics(nextTopics);
        setTopics(sorted);
        if (nextSelectedId !== undefined) setSelectedTopicId(nextSelectedId);
        await persistFileIfNeeded(sorted);
        showToast(toastMsg);
        return;
      }

      try {
        setBusy(true);
        const res = await app.callServerTool({ name: toolName, arguments: args });
        applyWorkspacePayload(extractPayload(res));
        showToast(toastMsg);
      } catch (err) {
        showToast(err instanceof Error ? err.message : `Action ${toolName} failed`);
      } finally {
        setBusy(false);
      }
    },
    [
      isReadOnlyFile,
      fileSession,
      app,
      isConnected,
      topics,
      persistFileIfNeeded,
      applyWorkspacePayload,
      showToast,
    ],
  );

  // Handlers
  const handleSaveTopic = async (values: TopicFormValues) => {
    const editing = modal.kind === "topic" ? modal.editing : null;
    if (editing) {
      await runServerMutation(
        "update_topic",
        { topicId: editing.id, ...values },
        `Updated "${values.title}"`,
        (prev) => ({
          nextTopics: prev.map((t) =>
            t.id === editing.id ? { ...t, ...values, updatedAt: new Date().toISOString() } : t,
          ),
        }),
      );
    } else {
      const ts = new Date().toISOString();
      const newTopic: ResearchTopic = {
        id: makeClientId("topic"),
        ...values,
        artifacts: [],
        notes: [],
        mergedFrom: [],
        createdAt: ts,
        updatedAt: ts,
      };
      await runServerMutation(
        "create_topic",
        values as unknown as Record<string, unknown>,
        `Created "${values.title}"`,
        (prev) => ({
          nextTopics: [newTopic, ...prev],
          nextSelectedId: newTopic.id,
        }),
      );
      setMobileShowDetail(true);
    }
    setModal({ kind: "none" });
  };

  const handleDeleteTopic = async (topic: ResearchTopic) => {
    await runServerMutation(
      "delete_topic",
      { topicId: topic.id },
      `Deleted "${topic.title}"`,
      (prev) => {
        const remaining = prev.filter((t) => t.id !== topic.id);
        return { nextTopics: remaining, nextSelectedId: remaining[0]?.id ?? null };
      },
    );
    setMobileShowDetail(false);
  };

  const handleSaveArtifact = async (values: ArtifactFormValues) => {
    if (!activeTopic) return;
    const editing = modal.kind === "artifact" ? modal.editing : null;
    const ts = new Date().toISOString();
    if (editing) {
      await runServerMutation(
        "update_artifact",
        {
          topicId: activeTopic.id,
          artifactId: editing.id,
          type: values.type,
          title: values.title,
          url: values.url ?? null,
          summary: values.summary ?? null,
          content: values.content ?? null,
          tags: values.tags,
        },
        `Updated artifact "${values.title}"`,
        (prev) => ({
          nextTopics: prev.map((t) =>
            t.id === activeTopic.id
              ? {
                  ...t,
                  updatedAt: ts,
                  artifacts: t.artifacts.map((a) =>
                    a.id === editing.id ? { ...a, ...values, updatedAt: ts } : a,
                  ),
                }
              : t,
          ),
        }),
      );
    } else {
      const art: ResearchArtifact = {
        id: makeClientId("art"),
        ...values,
        createdAt: ts,
        updatedAt: ts,
      };
      await runServerMutation(
        "add_artifact",
        { topicId: activeTopic.id, ...values },
        `Added artifact "${values.title}"`,
        (prev) => ({
          nextTopics: prev.map((t) =>
            t.id === activeTopic.id
              ? { ...t, updatedAt: ts, artifacts: [art, ...t.artifacts] }
              : t,
          ),
        }),
      );
    }
    setModal({ kind: "none" });
  };

  const handleDeleteArtifact = async (artifact: ResearchArtifact) => {
    if (!activeTopic) return;
    const ts = new Date().toISOString();
    await runServerMutation(
      "delete_artifact",
      { topicId: activeTopic.id, artifactId: artifact.id },
      `Removed "${artifact.title}"`,
      (prev) => ({
        nextTopics: prev.map((t) =>
          t.id === activeTopic.id
            ? {
                ...t,
                updatedAt: ts,
                artifacts: t.artifacts.filter((a) => a.id !== artifact.id),
              }
            : t,
        ),
      }),
    );
  };

  const handleSaveNote = async (values: NoteFormValues) => {
    if (!activeTopic) return;
    const editing = modal.kind === "note" ? modal.editing : null;
    const ts = new Date().toISOString();
    if (editing) {
      await runServerMutation(
        "update_note",
        { topicId: activeTopic.id, noteId: editing.id, ...values },
        `Updated note "${values.title}"`,
        (prev) => ({
          nextTopics: prev.map((t) =>
            t.id === activeTopic.id
              ? {
                  ...t,
                  updatedAt: ts,
                  notes: t.notes
                    .map((n) => (n.id === editing.id ? { ...n, ...values, updatedAt: ts } : n))
                    .sort((a, b) => Number(b.pinned) - Number(a.pinned)),
                }
              : t,
          ),
        }),
      );
    } else {
      const note: ResearchNote = {
        id: makeClientId("note"),
        ...values,
        createdAt: ts,
        updatedAt: ts,
      };
      await runServerMutation(
        "add_note",
        { topicId: activeTopic.id, ...values },
        `Added note "${values.title}"`,
        (prev) => ({
          nextTopics: prev.map((t) =>
            t.id === activeTopic.id
              ? {
                  ...t,
                  updatedAt: ts,
                  notes: [note, ...t.notes].sort((a, b) => Number(b.pinned) - Number(a.pinned)),
                }
              : t,
          ),
        }),
      );
    }
    setModal({ kind: "none" });
  };

  const handleToggleNotePin = async (note: ResearchNote) => {
    if (!activeTopic) return;
    const ts = new Date().toISOString();
    await runServerMutation(
      "update_note",
      { topicId: activeTopic.id, noteId: note.id, pinned: !note.pinned },
      note.pinned ? "Unpinned note" : "Pinned note",
      (prev) => ({
        nextTopics: prev.map((t) =>
          t.id === activeTopic.id
            ? {
                ...t,
                updatedAt: ts,
                notes: t.notes
                  .map((n) => (n.id === note.id ? { ...n, pinned: !n.pinned, updatedAt: ts } : n))
                  .sort((a, b) => Number(b.pinned) - Number(a.pinned)),
              }
            : t,
        ),
      }),
    );
  };

  const handleDeleteNote = async (note: ResearchNote) => {
    if (!activeTopic) return;
    const ts = new Date().toISOString();
    await runServerMutation(
      "delete_note",
      { topicId: activeTopic.id, noteId: note.id },
      `Deleted note "${note.title}"`,
      (prev) => ({
        nextTopics: prev.map((t) =>
          t.id === activeTopic.id
            ? { ...t, updatedAt: ts, notes: t.notes.filter((n) => n.id !== note.id) }
            : t,
        ),
      }),
    );
  };

  const handleMergeSubmit = async (values: MergeFormValues) => {
    const ts = new Date().toISOString();
    await runServerMutation(
      "merge_topics",
      values as unknown as Record<string, unknown>,
      `Merged ${values.sourceTopicIds.length} topic(s) with full provenance`,
      (prev) => {
        const target = prev.find((t) => t.id === values.targetTopicId);
        if (!target) return { nextTopics: prev };
        const sources = prev.filter((t) => values.sourceTopicIds.includes(t.id));
        const urls = new Set(
          target.artifacts.map((a) => a.url?.trim().toLowerCase()).filter(Boolean),
        );
        const nextArtifacts = [...target.artifacts];
        const nextNotes = [...target.notes];
        const nextMergedFrom = [...target.mergedFrom];
        const combinedTags = [...target.tags];
        const summaryParts = target.summary.trim() ? [target.summary.trim()] : [];

        for (const s of sources) {
          combinedTags.push(...s.tags);
          let movedArts = 0;
          for (const art of s.artifacts) {
            const norm = art.url?.trim().toLowerCase();
            if (norm && urls.has(norm)) {
              const existing = nextArtifacts.find((a) => a.url?.trim().toLowerCase() === norm);
              if (existing) existing.tags = normalizeTags([...existing.tags, ...art.tags]);
              continue;
            }
            if (norm) urls.add(norm);
            nextArtifacts.push({
              ...art,
              id: values.keepSources ? makeClientId("art") : art.id,
              originTopicTitle: art.originTopicTitle || s.title,
              updatedAt: ts,
            });
            movedArts += 1;
          }
          for (const note of s.notes) {
            nextNotes.push({
              ...note,
              id: values.keepSources ? makeClientId("note") : note.id,
              originTopicTitle: note.originTopicTitle || s.title,
              updatedAt: ts,
            });
          }
          if (values.appendSummaries && s.summary.trim()) {
            summaryParts.push(`[From ${s.title}] ${s.summary.trim()}`);
          }
          nextMergedFrom.unshift({
            id: makeClientId("merge"),
            sourceTopicId: s.id,
            sourceTopicTitle: s.title,
            mergedAt: ts,
            artifactsMoved: movedArts,
            notesMoved: s.notes.length,
          });
          if (s.mergedFrom.length) nextMergedFrom.push(...s.mergedFrom);
        }

        const updatedTarget: ResearchTopic = {
          ...target,
          title: values.newTitle || target.title,
          summary: values.appendSummaries ? summaryParts.join("\n\n") : target.summary,
          tags: normalizeTags(combinedTags),
          artifacts: nextArtifacts,
          notes: nextNotes.sort((a, b) => Number(b.pinned) - Number(a.pinned)),
          mergedFrom: nextMergedFrom,
          updatedAt: ts,
        };

        const remaining = values.keepSources
          ? prev.map((t) =>
              t.id === updatedTarget.id
                ? updatedTarget
                : values.sourceTopicIds.includes(t.id)
                  ? { ...t, status: "archived" as TopicStatus, updatedAt: ts }
                  : t,
            )
          : prev
              .filter((t) => !values.sourceTopicIds.includes(t.id))
              .map((t) => (t.id === updatedTarget.id ? updatedTarget : t));

        return { nextTopics: remaining, nextSelectedId: updatedTarget.id };
      },
    );
    setModal({ kind: "none" });
    setMobileShowDetail(true);
  };

  const handleOpenLink = (url: string) => {
    if (app && isConnected) {
      void app.openLink({ url }).catch(() => {
        window.open(url, "_blank", "noopener,noreferrer");
      });
    } else {
      window.open(url, "_blank", "noopener,noreferrer");
    }
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1600);
      showToast("Copied to clipboard");
    } catch {
      showToast("Clipboard unavailable in this host");
    }
  };

  const handleSynthesizeInChat = async (topic: ResearchTopic) => {
    if (!app || !isConnected) {
      showToast("Open inside an MCP host conversation to synthesize with AI.");
      return;
    }
    try {
      await app.sendMessage({
        role: "user",
        content: [
          {
            type: "text",
            text: `Synthesize my research topic "${topic.title}" (topicId: ${topic.id}) into an Executive Summary, Key Findings & Evidence, Architectural Trade-offs, and Open Questions & Next Experiments. Then offer to save it as a pinned synthesis note.`,
          },
        ],
      });
      showToast("Sent synthesis request to conversation");
    } catch {
      showToast("Messaging is only available in side panel or inline conversation views");
    }
  };

  const handleExportWorkspace = () => {
    downloadBlob(
      `research-explorer-${new Date().toISOString().slice(0, 10)}.json`,
      "application/json",
      JSON.stringify({ version: 1, topics }, null, 2),
    );
    showToast("Exported workspace JSON backup");
  };

  const handleImportWorkspace = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const list = Array.isArray(parsed) ? parsed : parsed?.topics;
      if (!Array.isArray(list)) throw new Error("Invalid workspace JSON format");
      await runServerMutation(
        "import_workspace",
        { json: text, mode: "replace" },
        `Imported ${list.length} topic(s)`,
        () => ({ nextTopics: list, nextSelectedId: list[0]?.id ?? null }),
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to import JSON");
    }
  };

  const showArtifacts = detailTab === "all" || detailTab === "artifacts";
  const showNotes = detailTab === "all" || detailTab === "notes";

  return (
    <div className="re-shell">
      <header className="re-header">
        <div className="re-brand">
          <div className="re-brand-badge">RE</div>
          <div style={{ minWidth: 0 }}>
            <h1 className="re-brand-title">Technology Research Explorer</h1>
            <p className="re-brand-sub">
              {topics.length} topic{topics.length === 1 ? "" : "s"} · {totalArtifacts} artifacts ·{" "}
              {totalNotes} notes
              {isStandalone && !fileSession ? " · preview mode" : ""}
            </p>
          </div>
        </div>

        <div className="re-search-wrap">
          <Search size={13} className="re-search-icon" />
          <input
            type="search"
            className="re-input re-search-input"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search topics, artifacts, notes, tags…"
          />
        </div>

        <div className="re-actions">
          <button
            type="button"
            className="re-btn"
            disabled={!canMerge || busy || isReadOnlyFile}
            onClick={() =>
              setModal({ kind: "merge", initialTargetId: activeTopic?.id })
            }
          >
            <GitMerge size={13} />
            Merge Topics
          </button>

          <button
            type="button"
            className="re-btn re-btn-primary"
            disabled={busy || isReadOnlyFile}
            onClick={() => setModal({ kind: "topic", editing: null })}
          >
            <Plus size={13} />
            New Topic
          </button>

          {!fileSession && isConnected && (
            <button
              type="button"
              className="re-btn"
              title="Refresh workspace from MCP server"
              disabled={busy}
              onClick={() => void refreshFromServer()}
            >
              <RefreshCw size={13} />
            </button>
          )}

          <button
            type="button"
            className="re-btn"
            title="Backup workspace JSON"
            onClick={handleExportWorkspace}
          >
            <Download size={13} />
            Backup
          </button>

          {!isReadOnlyFile && (
            <label className="re-btn" title="Import workspace JSON">
              <Upload size={13} />
              Import
              <input
                type="file"
                accept="application/json,.research"
                style={{ display: "none" }}
                onChange={(e) => void handleImportWorkspace(e)}
              />
            </label>
          )}
        </div>
      </header>

      {fileSession && (
        <div className="re-file-banner">
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <FileCode2 size={13} />
            Viewing file: <strong>{fileSession.name}</strong>
          </span>
          <span>{fileSession.canWrite ? "Auto-saving edits" : "Read-only view"}</span>
        </div>
      )}

      <div className="re-body">
        <aside className={`re-sidebar ${mobileShowDetail ? "re-hide-mobile" : ""}`}>
          <div className="re-filters">
            <div className="re-pill-row">
              {[{ value: "all" as const, label: "All" }, ...STATUS_OPTIONS].map((s) => (
                <button
                  key={s.value}
                  type="button"
                  className={`re-pill ${statusFilter === s.value ? "re-pill-active" : ""}`}
                  onClick={() => setStatusFilter(s.value)}
                >
                  {s.label}
                </button>
              ))}
            </div>

            {allTags.length > 0 && (
              <div className="re-tag-scroll">
                {allTags.slice(0, 20).map((tg) => {
                  const active = tagFilter?.toLowerCase() === tg.toLowerCase();
                  return (
                    <button
                      key={tg}
                      type="button"
                      className={`re-tag-chip ${active ? "re-tag-chip-active" : ""}`}
                      onClick={() => setTagFilter(active ? null : tg)}
                    >
                      #{tg}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="re-topic-list">
            {loading ? (
              <div className="re-empty">Loading research workspace…</div>
            ) : visibleTopics.length === 0 ? (
              <div className="re-empty">
                <p style={{ margin: "0 0 8px" }}>No topics match your filters.</p>
                <button
                  type="button"
                  className="re-btn re-btn-sm"
                  onClick={() => {
                    setSearchQuery("");
                    setStatusFilter("all");
                    setTagFilter(null);
                  }}
                >
                  Reset filters
                </button>
              </div>
            ) : (
              visibleTopics.map((t) => {
                const isSelected = t.id === activeTopic?.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    className={`re-topic-item ${isSelected ? "re-topic-item-active" : ""}`}
                    onClick={() => {
                      setSelectedTopicId(t.id);
                      setMobileShowDetail(true);
                    }}
                  >
                    <div className="re-topic-item-head">
                      <span className={`re-dot re-dot-${t.status}`} />
                      <span className="re-topic-item-title">{t.title}</span>
                      {t.pinned && (
                        <Pin size={12} style={{ color: "var(--re-warning)", flexShrink: 0 }} />
                      )}
                    </div>
                    {t.summary && <p className="re-topic-item-summary">{t.summary}</p>}
                    <div className="re-topic-item-meta">
                      <span>{t.artifacts.length} artifacts</span>
                      <span>·</span>
                      <span>{t.notes.length} notes</span>
                      {t.mergedFrom.length > 0 && (
                        <span className="re-badge-merge">
                          <GitMerge size={10} /> {t.mergedFrom.length} merged
                        </span>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        <main className={`re-main ${!mobileShowDetail ? "re-hide-mobile" : ""}`}>
          {!activeTopic ? (
            <div className="re-detail">
              <div className="re-empty" style={{ padding: "40px 24px" }}>
                <h2 style={{ margin: "0 0 6px", fontSize: 16, color: "var(--re-fg)" }}>
                  Start your research notebook
                </h2>
                <p style={{ margin: "0 0 14px" }}>
                  Create your first topic to organize papers, repos, snippets, and structured notes.
                </p>
                <button
                  type="button"
                  className="re-btn re-btn-primary"
                  disabled={isReadOnlyFile}
                  onClick={() => setModal({ kind: "topic", editing: null })}
                >
                  <Plus size={13} /> Create Topic
                </button>
              </div>
            </div>
          ) : (
            <div className="re-detail">
              <button
                type="button"
                className="re-btn re-btn-ghost re-btn-sm re-mobile-back"
                onClick={() => setMobileShowDetail(false)}
              >
                <ArrowLeft size={13} /> All Topics
              </button>

              {/* Topic Header Card */}
              <section className="re-card">
                <div className="re-detail-head">
                  <h2 className="re-detail-title">{activeTopic.title}</h2>
                  <div className="re-actions">
                    <select
                      className="re-select"
                      style={{ width: "auto" }}
                      value={activeTopic.status}
                      disabled={busy || isReadOnlyFile}
                      onChange={(e) => {
                        const nextStatus = e.target.value as TopicStatus;
                        void runServerMutation(
                          "update_topic",
                          { topicId: activeTopic.id, status: nextStatus },
                          `Status set to ${nextStatus}`,
                          (prev) => ({
                            nextTopics: prev.map((t) =>
                              t.id === activeTopic.id
                                ? { ...t, status: nextStatus, updatedAt: new Date().toISOString() }
                                : t,
                            ),
                          }),
                        );
                      }}
                    >
                      {STATUS_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      className="re-btn re-btn-sm"
                      disabled={busy || isReadOnlyFile}
                      onClick={() =>
                        void runServerMutation(
                          "update_topic",
                          { topicId: activeTopic.id, pinned: !activeTopic.pinned },
                          activeTopic.pinned ? "Unpinned topic" : "Pinned topic",
                          (prev) => ({
                            nextTopics: prev.map((t) =>
                              t.id === activeTopic.id
                                ? { ...t, pinned: !t.pinned, updatedAt: new Date().toISOString() }
                                : t,
                            ),
                          }),
                        )
                      }
                    >
                      <Pin size={12} />
                      {activeTopic.pinned ? "Pinned" : "Pin"}
                    </button>

                    <button
                      type="button"
                      className="re-btn re-btn-sm"
                      disabled={busy || isReadOnlyFile}
                      onClick={() => setModal({ kind: "topic", editing: activeTopic })}
                    >
                      <Pencil size={12} /> Edit
                    </button>

                    <button
                      type="button"
                      className="re-btn re-btn-sm re-btn-danger"
                      disabled={busy || isReadOnlyFile}
                      onClick={() => void handleDeleteTopic(activeTopic)}
                    >
                      <Trash2 size={12} /> Delete
                    </button>
                  </div>
                </div>

                <p className="re-detail-summary">
                  {activeTopic.summary || (
                    <em>No summary yet — click Edit to record research goals.</em>
                  )}
                </p>

                {activeTopic.tags.length > 0 && (
                  <div className="re-pill-row" style={{ marginTop: 10 }}>
                    {activeTopic.tags.map((tg) => (
                      <button
                        key={tg}
                        type="button"
                        className={`re-tag-chip ${tagFilter?.toLowerCase() === tg.toLowerCase() ? "re-tag-chip-active" : ""}`}
                        onClick={() =>
                          setTagFilter(tagFilter?.toLowerCase() === tg.toLowerCase() ? null : tg)
                        }
                      >
                        #{tg}
                      </button>
                    ))}
                  </div>
                )}

                {activeTopic.mergedFrom.length > 0 && (
                  <details className="re-lineage">
                    <summary>
                      <GitMerge size={13} style={{ color: "var(--re-primary)" }} />
                      Merged lineage ({activeTopic.mergedFrom.length} source topic
                      {activeTopic.mergedFrom.length === 1 ? "" : "s"} consolidated)
                    </summary>
                    <ul>
                      {activeTopic.mergedFrom.map((m) => (
                        <li key={m.id}>
                          <strong>{m.sourceTopicTitle}</strong> — {formatShortDate(m.mergedAt)} (
                          {m.artifactsMoved} artifacts, {m.notesMoved} notes)
                        </li>
                      ))}
                    </ul>
                  </details>
                )}

                <div className="re-detail-footer">
                  <span>
                    Created {formatShortDate(activeTopic.createdAt)} · Updated{" "}
                    {formatShortDate(activeTopic.updatedAt)}
                  </span>
                  <div className="re-actions">
                    {isConnected && !fileSession && (
                      <button
                        type="button"
                        className="re-btn re-btn-sm"
                        onClick={() => void handleSynthesizeInChat(activeTopic)}
                      >
                        <Sparkles size={12} /> Synthesize with AI
                      </button>
                    )}
                    <button
                      type="button"
                      className="re-btn re-btn-sm"
                      disabled={!canMerge || busy || isReadOnlyFile}
                      onClick={() =>
                        setModal({ kind: "merge", initialTargetId: activeTopic.id })
                      }
                    >
                      <GitMerge size={12} /> Merge into this…
                    </button>
                    <button
                      type="button"
                      className="re-btn re-btn-sm"
                      onClick={() => {
                        downloadBlob(
                          `${slugify(activeTopic.title)}.md`,
                          "text/markdown",
                          topicToMarkdown(activeTopic),
                        );
                        showToast(`Exported ${slugify(activeTopic.title)}.md`);
                      }}
                    >
                      <Download size={12} /> Export .md
                    </button>
                  </div>
                </div>
              </section>

              {/* Tabs & Add Buttons */}
              <div className="re-tabs-bar">
                <div className="re-tabs">
                  {[
                    {
                      id: "all" as const,
                      label: `All (${activeTopic.artifacts.length + activeTopic.notes.length})`,
                    },
                    { id: "artifacts" as const, label: `Artifacts (${activeTopic.artifacts.length})` },
                    { id: "notes" as const, label: `Notes (${activeTopic.notes.length})` },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      className={`re-tab ${detailTab === tab.id ? "re-tab-active" : ""}`}
                      onClick={() => setDetailTab(tab.id)}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div className="re-actions">
                  <button
                    type="button"
                    className="re-btn re-btn-primary re-btn-sm"
                    disabled={busy || isReadOnlyFile}
                    onClick={() => setModal({ kind: "artifact", editing: null })}
                  >
                    <Plus size={12} /> Add Artifact
                  </button>
                  <button
                    type="button"
                    className="re-btn re-btn-sm"
                    disabled={busy || isReadOnlyFile}
                    onClick={() => setModal({ kind: "note", editing: null })}
                  >
                    <Plus size={12} /> Add Note
                  </button>
                </div>
              </div>

              {/* Artifacts Section */}
              {showArtifacts && (
                <section className="re-stack">
                  <h3 className="re-section-title">Artifacts ({activeTopic.artifacts.length})</h3>
                  {activeTopic.artifacts.length === 0 ? (
                    <div className="re-empty">
                      No artifacts yet. Attach papers, repositories, specs, benchmarks, or snippets.
                    </div>
                  ) : (
                    activeTopic.artifacts.map((art) => (
                      <article key={art.id} className="re-item-card">
                        <div className="re-item-head">
                          <div className="re-item-title-row">
                            <span className="re-type-badge">{art.type}</span>
                            <h4 className="re-item-title">{art.title}</h4>
                            {art.originTopicTitle && (
                              <span className="re-badge-merge">
                                from: {art.originTopicTitle}
                              </span>
                            )}
                          </div>
                          {!isReadOnlyFile && (
                            <div className="re-actions">
                              <button
                                type="button"
                                className="re-btn re-btn-ghost re-btn-sm"
                                onClick={() => setModal({ kind: "artifact", editing: art })}
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                className="re-btn re-btn-ghost re-btn-sm re-btn-danger"
                                onClick={() => void handleDeleteArtifact(art)}
                              >
                                Delete
                              </button>
                            </div>
                          )}
                        </div>

                        {art.url && (
                          <button
                            type="button"
                            className="re-link"
                            onClick={() => handleOpenLink(art.url!)}
                          >
                            <ExternalLink size={12} /> {art.url}
                          </button>
                        )}

                        {art.summary && (
                          <p style={{ margin: 0, color: "var(--re-muted)", fontSize: 12.5 }}>
                            {art.summary}
                          </p>
                        )}

                        {art.content && (
                          <div className="re-code-box">
                            <button
                              type="button"
                              className="re-btn re-btn-sm re-copy-btn"
                              onClick={() => void handleCopy(art.id, art.content!)}
                            >
                              {copiedId === art.id ? <Check size={11} /> : <Copy size={11} />}
                              {copiedId === art.id ? "Copied" : "Copy"}
                            </button>
                            <pre>{art.content}</pre>
                          </div>
                        )}

                        <div className="re-item-foot">
                          <div className="re-pill-row">
                            {art.tags.map((tg) => (
                              <button
                                key={tg}
                                type="button"
                                className="re-tag-chip"
                                onClick={() => setTagFilter(tg)}
                              >
                                #{tg}
                              </button>
                            ))}
                          </div>
                          <span style={{ fontSize: 11, color: "var(--re-muted)" }}>
                            Updated {formatShortDate(art.updatedAt)}
                          </span>
                        </div>
                      </article>
                    ))
                  )}
                </section>
              )}

              {/* Notes Section */}
              {showNotes && (
                <section className="re-stack">
                  <h3 className="re-section-title">Notes ({activeTopic.notes.length})</h3>
                  {activeTopic.notes.length === 0 ? (
                    <div className="re-empty">
                      No notes yet. Capture findings, architectural trade-offs, or synthesis briefs.
                    </div>
                  ) : (
                    activeTopic.notes.map((note) => (
                      <article
                        key={note.id}
                        className={`re-item-card ${note.pinned ? "re-card-pinned" : ""}`}
                      >
                        <div className="re-item-head">
                          <div className="re-item-title-row">
                            {note.pinned && (
                              <Pin size={12} style={{ color: "var(--re-warning)" }} />
                            )}
                            <h4 className="re-item-title">{note.title}</h4>
                            {note.originTopicTitle && (
                              <span className="re-badge-merge">
                                from: {note.originTopicTitle}
                              </span>
                            )}
                          </div>
                          {!isReadOnlyFile && (
                            <div className="re-actions">
                              <button
                                type="button"
                                className="re-btn re-btn-ghost re-btn-sm"
                                onClick={() => void handleToggleNotePin(note)}
                              >
                                {note.pinned ? "Unpin" : "Pin"}
                              </button>
                              <button
                                type="button"
                                className="re-btn re-btn-ghost re-btn-sm"
                                onClick={() => setModal({ kind: "note", editing: note })}
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                className="re-btn re-btn-ghost re-btn-sm re-btn-danger"
                                onClick={() => void handleDeleteNote(note)}
                              >
                                Delete
                              </button>
                            </div>
                          )}
                        </div>

                        <MarkdownText text={note.body} />

                        <div className="re-item-foot">
                          <div className="re-pill-row">
                            {note.tags.map((tg) => (
                              <button
                                key={tg}
                                type="button"
                                className="re-tag-chip"
                                onClick={() => setTagFilter(tg)}
                              >
                                #{tg}
                              </button>
                            ))}
                          </div>
                          <span style={{ fontSize: 11, color: "var(--re-muted)" }}>
                            Updated {formatShortDate(note.updatedAt)}
                          </span>
                        </div>
                      </article>
                    ))
                  )}
                </section>
              )}
            </div>
          )}
        </main>
      </div>

      {/* Modals */}
      {modal.kind === "topic" && (
        <TopicModal
          editing={modal.editing}
          busy={busy}
          onClose={() => setModal({ kind: "none" })}
          onSubmit={handleSaveTopic}
        />
      )}

      {modal.kind === "artifact" && (
        <ArtifactModal
          editing={modal.editing}
          busy={busy}
          onClose={() => setModal({ kind: "none" })}
          onSubmit={handleSaveArtifact}
        />
      )}

      {modal.kind === "note" && (
        <NoteModal
          editing={modal.editing}
          busy={busy}
          onClose={() => setModal({ kind: "none" })}
          onSubmit={handleSaveNote}
        />
      )}

      {modal.kind === "merge" && (
        <MergeTopicsModal
          topics={sortedAllTopics}
          initialTargetId={modal.initialTargetId ?? activeTopic?.id}
          busy={busy}
          onClose={() => setModal({ kind: "none" })}
          onSubmit={handleMergeSubmit}
        />
      )}

      {toast && <div className="re-toast">{toast}</div>}
    </div>
  );
}
