// Entry point: loads config, builds the app, and starts a real HTTP server.
// Note the ".js" endings: with ESM, imports name the compiled file.
import { Octokit } from "@octokit/rest";
import { createApp } from "./app.js";
import { loadConfig, type AppConfig } from "./config.js";
import { createGithubClient } from "./github/client.js";

let config: AppConfig;
try {
  config = loadConfig(process.env);
} catch (error) {
  // Fail at startup with a clear message instead of a long stack trace.
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}

// The ONLY place the GitHub token is used: Octokit sends it with every API request.
const github = createGithubClient(new Octokit({ auth: config.githubToken }));

const app = createApp(config, { github });

app.listen(config.port, () => {
  console.log(`BuildMedic listening on http://localhost:${config.port}`);
});
