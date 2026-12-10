import { Octokit } from "@octokit/rest";
import { createApp } from "./app.js";
import { loadConfig, type AppConfig } from "./config.js";
import { createGithubClient } from "./github/client.js";
import { createOpenaiClient } from "./openai/client.js";

let config: AppConfig;
try {
  config = loadConfig(process.env);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}

const github = createGithubClient(new Octokit({ auth: config.githubToken }));
const openai = createOpenaiClient(config);

const app = createApp(config, { github, openai });

app.listen(config.port, () => {
  console.log(`BuildMedic listening on http://localhost:${config.port}`);
});
