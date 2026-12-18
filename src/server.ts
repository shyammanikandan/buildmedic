import { createApp } from "./app.js";
import { loadServerConfig, type ServerConfig } from "./config/server-config.js";
import { createOpenAIClientFromConfig } from "./llm/openai-client.js";

const SHUTDOWN_TIMEOUT_MS = 10_000;

const port = Number(process.env.PORT) || 3000;

// Fail fast on missing or invalid configuration, before accepting any traffic.
// All problems are reported together, by variable name only.
let config: ServerConfig;
try {
  config = loadServerConfig(process.env);
} catch (error) {
  console.error(error instanceof Error ? error.message : "Invalid configuration");
  process.exit(1);
}

const llmClient = createOpenAIClientFromConfig(config.openAI);

const server = createApp({ llmClient, apiKey: config.apiKey }).listen(port, (error) => {
  // Express 5 passes listen errors (e.g. port in use) here; rethrow so the process crashes visibly.
  if (error) throw error;
  console.log(`BuildMedic listening on port ${port}`);
});

let shuttingDown = false;

function shutdown(signal: NodeJS.Signals): void {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`${signal} received, shutdown started`);

  // Force exit if in-flight requests don't finish in time.
  setTimeout(() => {
    console.error(`Shutdown did not finish within ${SHUTDOWN_TIMEOUT_MS / 1000}s, forcing exit`);
    process.exit(1);
  }, SHUTDOWN_TIMEOUT_MS).unref();

  // Stop accepting new connections; the callback runs once in-flight requests have finished.
  server.close((error) => {
    if (error) {
      console.error("Error during shutdown", error);
      process.exit(1);
    }
    console.log("Shutdown complete");
    process.exit(0);
  });
}

process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
