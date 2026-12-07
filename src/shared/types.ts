export type TopicStatus = "exploring" | "active" | "synthesizing" | "archived";

export type ArtifactType =
  | "paper"
  | "article"
  | "repo"
  | "doc"
  | "benchmark"
  | "snippet"
  | "video"
  | "other";

export interface ResearchArtifact {
  id: string;
  type: ArtifactType;
  title: string;
  url?: string;
  summary?: string;
  content?: string;
  tags: string[];
  /** Set when this artifact was merged in from another topic */
  originTopicTitle?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ResearchNote {
  id: string;
  title: string;
  body: string;
  pinned: boolean;
  tags: string[];
  /** Set when this note was merged in from another topic */
  originTopicTitle?: string;
  createdAt: string;
  updatedAt: string;
}

export interface MergeRecord {
  id: string;
  sourceTopicId: string;
  sourceTopicTitle: string;
  mergedAt: string;
  artifactsMoved: number;
  notesMoved: number;
}

export interface ResearchTopic {
  id: string;
  title: string;
  summary: string;
  status: TopicStatus;
  tags: string[];
  pinned: boolean;
  artifacts: ResearchArtifact[];
  notes: ResearchNote[];
  mergedFrom: MergeRecord[];
  createdAt: string;
  updatedAt: string;
}

export interface WorkspaceSnapshot {
  version: 1;
  topics: ResearchTopic[];
}

export interface WorkspaceStats {
  totalTopics: number;
  totalArtifacts: number;
  totalNotes: number;
  byStatus: Record<TopicStatus, number>;
}

export interface ExplorerPayload {
  topics: ResearchTopic[];
  stats: WorkspaceStats;
  selectedTopicId?: string;
  searchQuery?: string;
  statusFilter?: TopicStatus | "all";
  tagFilter?: string | null;
  openMergeModal?: boolean;
  dataPath?: string;
}

export interface TopicCardPayload {
  topic: ResearchTopic;
  totalTopics: number;
}

export interface MergeResult {
  targetTopic: ResearchTopic;
  artifactsMoved: number;
  artifactsDeduplicated: number;
  notesMoved: number;
  sourcesArchived: number;
  sourcesDeleted: number;
}

export const STATUS_OPTIONS: ReadonlyArray<{ value: TopicStatus; label: string }> = [
  { value: "exploring", label: "Exploring" },
  { value: "active", label: "Active" },
  { value: "synthesizing", label: "Synthesizing" },
  { value: "archived", label: "Archived" },
];

export const ARTIFACT_TYPE_OPTIONS: ReadonlyArray<{ value: ArtifactType; label: string }> = [
  { value: "paper", label: "Paper" },
  { value: "article", label: "Article" },
  { value: "repo", label: "Repository" },
  { value: "doc", label: "Documentation" },
  { value: "benchmark", label: "Benchmark" },
  { value: "snippet", label: "Code Snippet" },
  { value: "video", label: "Video / Talk" },
  { value: "other", label: "Other" },
];
