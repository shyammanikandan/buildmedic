/**
 * Entry point. Fails fast on missing or invalid configuration, before accepting any traffic,
 * reporting all problems together by variable name only. Listen errors (e.g. port in use) are
 * rethrown so the process crashes visibly.
 */
import { createApp } from "./app.js";
import { loadServerConfig, type ServerConfig } from "./config/server-config.js";
import { createOpenAIClient } from "./llm/openai-client.js";

const SHUTDOWN_TIMEOUT_MS = 10_000;

const port = Number(process.env.PORT) || 3000;

let config: ServerConfig;
try {
  config = loadServerConfig(process.env);
} catch (error) {
  console.error(error instanceof Error ? error.message : "Invalid configuration");
  process.exit(1);
}

const llmClient = createOpenAIClient(config.openAI);

const server = createApp({ llmClient, apiKey: config.apiKey }).listen(port, (error) => {
  if (error) throw error;
  console.log(`BuildMedic listening on port ${port}`);
});

let shuttingDown = false;

/**
 * Graceful shutdown: stops accepting new connections and exits once in-flight requests have
 * finished, or forces an exit if they don't finish within SHUTDOWN_TIMEOUT_MS.
 */
function shutdown(signal: NodeJS.Signals): void {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`${signal} received, shutdown started`);

  setTimeout(() => {
    console.error(`Shutdown did not finish within ${SHUTDOWN_TIMEOUT_MS / 1000}s, forcing exit`);
    process.exit(1);
  }, SHUTDOWN_TIMEOUT_MS).unref();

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
