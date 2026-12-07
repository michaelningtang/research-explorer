import type { ResearchTopic, TopicStatus, WorkspaceStats } from "./types.ts";

export function normalizeTags(raw: string[] | string | undefined | null): string[] {
  if (!raw) return [];
  const items = Array.isArray(raw) ? raw : String(raw).split(/[,\n]/);
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of items) {
    const cleaned = String(item).trim().replace(/^#/, "");
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(cleaned);
    }
  }
  return out;
}

export function sortTopics(topics: ResearchTopic[]): ResearchTopic[] {
  return [...topics].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    if (a.status === "archived" && b.status !== "archived") return 1;
    if (a.status !== "archived" && b.status === "archived") return -1;
    return (b.updatedAt || "").localeCompare(a.updatedAt || "");
  });
}

export function collectAllTags(topics: ResearchTopic[]): string[] {
  const seen = new Map<string, string>();
  for (const t of topics) {
    for (const tg of t.tags) {
      const k = tg.toLowerCase();
      if (!seen.has(k)) seen.set(k, tg);
    }
    for (const a of t.artifacts) {
      for (const tg of a.tags) {
        const k = tg.toLowerCase();
        if (!seen.has(k)) seen.set(k, tg);
      }
    }
    for (const n of t.notes) {
      for (const tg of n.tags) {
        const k = tg.toLowerCase();
        if (!seen.has(k)) seen.set(k, tg);
      }
    }
  }
  return [...seen.values()].sort((a, b) => a.localeCompare(b));
}

export function filterTopics(
  topics: ResearchTopic[],
  opts: {
    status?: TopicStatus | "all";
    tag?: string | null;
    query?: string;
  },
): ResearchTopic[] {
  const q = (opts.query ?? "").trim().toLowerCase();
  const targetTag = opts.tag ? opts.tag.trim().replace(/^#/, "").toLowerCase() : "";
  const status = opts.status && opts.status !== "all" ? opts.status : undefined;

  return sortTopics(topics).filter((t) => {
    if (status && t.status !== status) return false;
    if (targetTag) {
      const hasTag =
        t.tags.some((tg) => tg.toLowerCase() === targetTag) ||
        t.artifacts.some((a) => a.tags.some((tg) => tg.toLowerCase() === targetTag)) ||
        t.notes.some((n) => n.tags.some((tg) => tg.toLowerCase() === targetTag));
      if (!hasTag) return false;
    }
    if (q) {
      const haystack = JSON.stringify({
        title: t.title,
        summary: t.summary,
        tags: t.tags,
        artifacts: t.artifacts.map((a) => ({
          type: a.type,
          title: a.title,
          url: a.url,
          summary: a.summary,
          content: a.content,
          tags: a.tags,
        })),
        notes: t.notes.map((n) => ({ title: n.title, body: n.body, tags: n.tags })),
      }).toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });
}

export function computeWorkspaceStats(topics: ResearchTopic[]): WorkspaceStats {
  const byStatus: Record<TopicStatus, number> = {
    exploring: 0,
    active: 0,
    synthesizing: 0,
    archived: 0,
  };
  let totalArtifacts = 0;
  let totalNotes = 0;
  for (const t of topics) {
    byStatus[t.status] = (byStatus[t.status] ?? 0) + 1;
    totalArtifacts += t.artifacts.length;
    totalNotes += t.notes.length;
  }
  return {
    totalTopics: topics.length,
    totalArtifacts,
    totalNotes,
    byStatus,
  };
}

export interface MergePreviewStats {
  incomingArtifacts: number;
  duplicateArtifacts: number;
  incomingNotes: number;
  unifiedTagCount: number;
}

export function computeMergePreview(
  target: ResearchTopic | undefined,
  sources: ResearchTopic[],
): MergePreviewStats {
  const urls = new Set<string>(
    (target?.artifacts ?? [])
      .map((a) => a.url?.trim().toLowerCase())
      .filter((u): u is string => Boolean(u)),
  );
  const unifiedTags = new Set<string>((target?.tags ?? []).map((x) => x.toLowerCase()));
  let incomingArtifacts = 0;
  let duplicateArtifacts = 0;
  let incomingNotes = 0;

  for (const src of sources) {
    incomingNotes += src.notes.length;
    for (const tg of src.tags) unifiedTags.add(tg.toLowerCase());
    for (const art of src.artifacts) {
      const normUrl = art.url?.trim().toLowerCase();
      if (normUrl && urls.has(normUrl)) {
        duplicateArtifacts += 1;
      } else {
        if (normUrl) urls.add(normUrl);
        incomingArtifacts += 1;
      }
    }
  }

  return {
    incomingArtifacts,
    duplicateArtifacts,
    incomingNotes,
    unifiedTagCount: unifiedTags.size,
  };
}

export function topicToMarkdown(topic: ResearchTopic): string {
  const lines: string[] = [
    `# ${topic.title}`,
    "",
    `- **Status**: ${topic.status}`,
    `- **Tags**: ${topic.tags.length ? topic.tags.map((x) => `#${x}`).join(", ") : "None"}`,
    `- **Created**: ${topic.createdAt.slice(0, 10)}`,
    `- **Updated**: ${topic.updatedAt.slice(0, 10)}`,
    "",
    topic.summary || "_No summary yet._",
    "",
    `## Artifacts (${topic.artifacts.length})`,
    "",
  ];

  if (topic.artifacts.length === 0) {
    lines.push("_No artifacts attached._", "");
  } else {
    for (const a of topic.artifacts) {
      const origin = a.originTopicTitle ? ` _(merged from ${a.originTopicTitle})_` : "";
      lines.push(`- **[${a.type.toUpperCase()}] ${a.title}**${origin}`);
      if (a.url) lines.push(`  - URL: ${a.url}`);
      if (a.summary) lines.push(`  - ${a.summary}`);
      if (a.tags.length) lines.push(`  - Tags: ${a.tags.map((tg) => `#${tg}`).join(", ")}`);
      if (a.content) {
        lines.push("", "```", a.content, "```", "");
      }
    }
    lines.push("");
  }

  lines.push(`## Notes (${topic.notes.length})`, "");
  if (topic.notes.length === 0) {
    lines.push("_No notes recorded._", "");
  } else {
    for (const n of topic.notes) {
      const origin = n.originTopicTitle ? ` _(merged from ${n.originTopicTitle})_` : "";
      const pin = n.pinned ? " ★" : "";
      lines.push(`### ${n.title}${pin}${origin}`, "", n.body || "_Empty note._", "");
    }
  }

  if (topic.mergedFrom.length > 0) {
    lines.push("## Merge Lineage", "");
    for (const m of topic.mergedFrom) {
      lines.push(
        `- Merged **${m.sourceTopicTitle}** on ${m.mergedAt.slice(0, 10)} (${m.artifactsMoved} artifacts, ${m.notesMoved} notes)`,
      );
    }
    lines.push("");
  }

  return lines.join("\n");
}

export function formatShortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function slugify(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 64) || "topic"
  );
}
