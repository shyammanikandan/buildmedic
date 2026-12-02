// Entry point: loads config, builds the app, and starts a real HTTP server.
// Note the ".js" endings: with ESM, imports name the compiled file.
import { createApp } from "./app.js";
import { loadConfig, type AppConfig } from "./config.js";

let config: AppConfig;
try {
  config = loadConfig(process.env);
} catch (error) {
  // Fail at startup with a clear message instead of a long stack trace.
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}

const app = createApp(config);

app.listen(config.port, () => {
  console.log(`BuildMedic listening on http://localhost:${config.port}`);
});
