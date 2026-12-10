import { Octokit } from "@octokit/rest";
import { pino } from "pino";
import { createApp } from "./app.js";
import { loadConfig, type AppConfig } from "./config.js";
import { createGithubClient } from "./github/client.js";
import { createOpenaiClient } from "./openai/client.js";
import { explainFailure } from "./openai/explain.js";

const logger = pino();

let config: AppConfig;
try {
  config = loadConfig(process.env);
} catch (error) {
  logger.fatal(error instanceof Error ? error.message : error);
  process.exit(1);
}

const github = createGithubClient(new Octokit({ auth: config.githubToken }));
const openai = createOpenaiClient(config);
const explain = (log: string) => explainFailure(openai, config.openaiModel, log);

const app = createApp(config, { github, explain, logger });

app.listen(config.port, () => {
  logger.info(`BuildMedic listening on http://localhost:${config.port}`);
});
