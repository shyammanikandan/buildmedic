import { readFileSync } from "node:fs";
import { z } from "zod";
import { explainLog } from "./explain.js";
import { createOpenAIClient } from "./llm.js";

const expected: Record<string, string> = JSON.parse(readFileSync("eval/expected.json", "utf8"));

if (Object.values(expected).includes("")) {
  console.log("Fill in every category in eval/expected.json first.");
  process.exit(1);
}

const configSchema = z.object({
  OPENAI_API_KEY: z.string().min(1),
  OPENAI_MODEL: z.string().min(1),
});
const config = configSchema.parse(process.env);
const llm = createOpenAIClient(config.OPENAI_API_KEY, config.OPENAI_MODEL);

const files = Object.keys(expected).sort();
let correct = 0;

for (const file of files) {
  const log = readFileSync(`eval/logs/${file}`, "utf8");

  try {
    const { category, confidence, cause } = await explainLog(llm, log);
    const isCorrect = category === expected[file];
    if (isCorrect) correct++;

    console.log(
      `${file}  expected: ${expected[file]}  actual: ${category}  confidence: ${confidence}  ${isCorrect ? "correct" : "wrong"}`,
    );
    if (!isCorrect) console.log(`  cause: ${cause}`);
  } catch {
    console.log(`${file}  expected: ${expected[file]}  actual: call failed  confidence: -  wrong`);
  }
}

console.log(`${correct} out of ${files.length} correct`);
