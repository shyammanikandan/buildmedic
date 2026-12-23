import { z } from "zod";
import { createApp } from "./app.js";
import { createGitHubClient } from "./github.js";
import { createOpenAIClient } from "./llm.js";

const configSchema = z.object({
  OPENAI_API_KEY: z.string().min(1),
  OPENAI_MODEL: z.string().min(1),
  BUILDMEDIC_API_KEY: z.string().min(1),
  GITHUB_WEBHOOK_SECRET: z.string().min(1),
  GITHUB_TOKEN: z.string().min(1),
});

const config = configSchema.parse(process.env);
const port = Number(process.env.PORT) || 3000;

const llm = createOpenAIClient(config.OPENAI_API_KEY, config.OPENAI_MODEL);
const github = createGitHubClient(config.GITHUB_TOKEN);
const app = createApp(llm, github, config.BUILDMEDIC_API_KEY, config.GITHUB_WEBHOOK_SECRET);

const server = app.listen(port, (error) => {
  if (error) throw error;
  console.log(`BuildMedic listening on port ${port}`);
});

// Lets in-flight requests finish, then exits. Forces an exit after 10 seconds.
function shutdown() {
  console.log("Shutting down");
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
