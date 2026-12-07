# Technology Research Explorer

An interactive **MCP App** and **Antigravity Plugin** for organizing technology research topics, papers, repositories, specifications, benchmarks, code snippets, and structured Markdown notes — featuring interactive **Topic Merging with URL deduplication and provenance lineage** and one-click **AI Synthesis**.

Built on the open [Model Context Protocol Apps (`@modelcontextprotocol/ext-apps`)](https://modelcontextprotocol.io/extensions/apps/overview) specification and Antigravity's `com.google.antigravity/ui` entrypoints.

---

## Features

- **Multi-Surface MCP App UI** (100% single-file bundled, zero external CDN dependencies, strict CSP compliant, automatic host light/dark theme integration):
  - **Side Panel (`aux_pane`) & Full Page (`global`)**: Full two-pane notebook via `open_research_explorer` with search, status/tag filters, full CRUD modals, code snippet copy, Markdown `.md` export, and JSON backup/restore.
  - **Inline Chat Card**: Compact interactive summary card rendered directly in the conversation via `view_research_topic`.
  - **Custom `.research` File Viewer (`file`)**: Open and edit `.research` JSON workspace files directly in Antigravity with auto-save via `antigravity-file://`.
- **Merge Topics with Full Provenance**:
  - Consolidate one or more overlapping source topics into a target topic with live preview.
  - Automatically deduplicates artifacts with matching URLs (merging their tags).
  - Stamps `from: <Source Topic>` provenance badges onto every moved artifact and note.
  - Preserves complete merge lineage (including transitive merges) in `mergedFrom`.
  - Option to delete or archive source topics after merging.
- **AI Research Synthesis**:
  - Click **Synthesize with AI** inside any topic view (or use the `synthesize-topic` MCP prompt) to generate an Executive Summary, Key Findings & Evidence, Architectural Trade-offs, and Open Questions — then save it back as a pinned note.
- **Zero-Setup Plugin Installation**:
  - Pre-bundled standalone `dist/main.mjs` + `dist/explorer.html` + `dist/topic-card.html` run directly with Node.js (`"command": "node"`), no `npm install` required after installing the plugin.
- **Dual Transport + Zero-Dependency CLI**:
  - Runs over `--stdio` (Antigravity, Claude Desktop, MCP clients) or Streamable HTTP (`/mcp`), plus includes a zero-dependency CLI fallback in `skills/tech-research-explorer/scripts/explorer-cli.mjs`.

---

## Install as an Antigravity Plugin

```bash
git clone https://github.com/michaelningtang/research-explorer.git
agy plugin validate --strict ./research-explorer
agy plugin install ./research-explorer
```

Once installed, open Antigravity and try any starter prompt:
- *"Open my Technology Research Explorer workspace"*
- *"Research WebGPU compute shaders and save key specs, repos, and notes to a new topic"*
- *"Review my research topics for overlaps and merge related topics with provenance tracking"*

Workspace data is stored atomically in `${PLUGIN_DATA}/research-explorer.json` (or `RESEARCH_DATA_PATH` / `~/.research-explorer/research-explorer.json`). On first launch, three starter topics are seeded so you can explore artifacts, snippets, notes, and topic merging right away.

---

## MCP Tools & Prompts

### UI Entrypoint Tools

| Tool | Surface | Description |
| --- | --- | --- |
| `open_research_explorer` | Side Panel (`aux_pane`) & Full Page (`global`) | Opens or updates the full multi-pane Research Explorer UI (`ui://research-explorer/explorer.html`). |
| `view_research_topic` | Inline in Chat | Renders a compact interactive card for a single topic (`ui://research-explorer/topic-card.html`). |
| `open_research_file` | Custom File Viewer (`file`) | Opens `.research` JSON notebook files directly in the Research Explorer UI. |

### Data & Workflow Tools

| Tool | Description |
| --- | --- |
| `list_topics` | List and filter topics by `status`, `tag`, or full-text `query`. |
| `get_topic` | Retrieve a single topic with all artifacts, snippets, notes, and merge lineage. |
| `create_topic` / `update_topic` / `delete_topic` | Full CRUD lifecycle for research topics. |
| `add_artifact` / `update_artifact` / `delete_artifact` | Manage `paper`, `article`, `repo`, `doc`, `benchmark`, `snippet`, `video`, and `other` references. |
| `add_note` / `update_note` / `delete_note` | Manage structured Markdown notes with pinning support. |
| `merge_topics` | Consolidate source topics into a target topic with URL deduplication, provenance badges, and lineage tracking. |
| `export_topic_markdown` | Export a topic dossier as clean Markdown. |
| `export_workspace` / `import_workspace` | Backup or restore the full workspace JSON snapshot (`replace` or `merge` mode). |

### MCP Prompts

- `synthesize-topic` — Generates a structured engineering synthesis for a given `topicId`.
- `suggest-merges` — Audits the workspace for overlapping topics and proposes a merge plan.

---

## Running Standalone (Streamable HTTP or Stdio)

```bash
# Stdio transport (for Antigravity / Claude Desktop / MCP clients)
node dist/main.mjs --stdio --data-dir ./my-data

# Streamable HTTP transport (listens on http://localhost:3001/mcp)
node dist/main.mjs --port 3001 --data-dir ./my-data
```

### Zero-Dependency CLI Fallback

```bash
node skills/tech-research-explorer/scripts/explorer-cli.mjs list
node skills/tech-research-explorer/scripts/explorer-cli.mjs create-topic --title "WebGPU Compute" --tags "gpu,wgsl"
node skills/tech-research-explorer/scripts/explorer-cli.mjs merge --target <targetId> --sources <id1,id2>
```

---

## Project Structure

```text
research-explorer/
├── plugin.json                     # Antigravity plugin manifest
├── mcp_config.json                 # Local stdio MCP server config (${PLUGIN_ROOT} / ${PLUGIN_DATA})
├── assets/logo.svg                 # 1:1 square plugin icon (light + dark legible)
├── skills/tech-research-explorer/  # Bundled Antigravity skill + zero-dependency CLI
├── src/
│   ├── shared/                     # Domain types, filtering, merge preview, Markdown export
│   ├── server/                     # ResearchStore (atomic JSON), MCP App server, stdio/HTTP entrypoint
│   └── ui/                         # React + @modelcontextprotocol/ext-apps Views & modals
├── dist/                           # Pre-built standalone server bundle & single-file CSP-clean HTML views
└── tests/                          # Unit tests + stdio MCP client-server e2e tests
```

---

## Development

```bash
npm install
npm run build   # Typecheck + Vite single-file HTML bundles + esbuild server bundle
npm test        # Unit tests + end-to-end stdio MCP client-server integration tests
```

## License

MIT
