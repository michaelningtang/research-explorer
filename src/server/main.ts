import { createMcpExpressApp } from "@modelcontextprotocol/express";
import { NodeStreamableHTTPServerTransport } from "@modelcontextprotocol/node";
import { StdioServerTransport } from "@modelcontextprotocol/server/stdio";
import cors from "cors";
import type { Request, Response } from "express";
import { createResearchExplorerServer, type CreateServerOptions } from "./server.ts";

function parseCliArgs(argv: string[]): {
  stdio: boolean;
  port: number;
  dataDir?: string;
  dataFile?: string;
  seedIfMissing: boolean;
} {
  let stdio = false;
  let port = parseInt(process.env.PORT ?? "3001", 10);
  let dataDir: string | undefined;
  let dataFile: string | undefined;
  let seedIfMissing = process.env.RESEARCH_SEED !== "false";

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--stdio") {
      stdio = true;
    } else if (arg === "--empty") {
      seedIfMissing = false;
    } else if (arg === "--data-dir" && argv[i + 1]) {
      dataDir = argv[++i];
    } else if (arg === "--data" && argv[i + 1]) {
      dataFile = argv[++i];
    } else if (arg === "--port" && argv[i + 1]) {
      port = parseInt(argv[++i], 10);
    }
  }

  return { stdio, port, dataDir, dataFile, seedIfMissing };
}

export async function startStreamableHTTPServer(
  options: CreateServerOptions,
  port: number,
): Promise<void> {
  const app = createMcpExpressApp({ host: "0.0.0.0" });
  app.use(cors());

  app.get("/health", (_req: Request, res: Response) => {
    res.json({ status: "ok", name: "research-explorer", version: "1.0.0" });
  });

  app.all("/mcp", async (req: Request, res: Response) => {
    const { server } = createResearchExplorerServer(options);
    const transport = new NodeStreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
    });

    res.on("close", () => {
      transport.close().catch(() => {});
      server.close().catch(() => {});
    });

    try {
      await server.connect(transport);
      await transport.handleRequest(req, res, req.body);
    } catch (error) {
      console.error("MCP request error:", error);
      if (!res.headersSent) {
        res.status(500).json({
          jsonrpc: "2.0",
          error: { code: -32603, message: "Internal server error" },
          id: null,
        });
      }
    }
  });

  const httpServer = app.listen(port, (err) => {
    if (err) {
      console.error("Failed to start Streamable HTTP MCP server:", err);
      process.exit(1);
    }
    console.error(`Research Explorer MCP server listening on http://localhost:${port}/mcp`);
  });

  const shutdown = () => {
    httpServer.close(() => process.exit(0));
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

export async function startStdioServer(options: CreateServerOptions): Promise<void> {
  const { server } = createResearchExplorerServer(options);
  await server.connect(new StdioServerTransport());
}

async function main(): Promise<void> {
  const cli = parseCliArgs(process.argv.slice(2));
  const options: CreateServerOptions = {
    dataDir: cli.dataDir,
    dataFile: cli.dataFile,
    seedIfMissing: cli.seedIfMissing,
  };

  if (cli.stdio) {
    await startStdioServer(options);
  } else {
    await startStreamableHTTPServer(options, cli.port);
  }
}

main().catch((err) => {
  console.error("Fatal error starting Research Explorer MCP server:", err);
  process.exit(1);
});
