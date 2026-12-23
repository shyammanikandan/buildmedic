# 0008: Call the LLM through a small interface

**Decision:** the app uses an `LLMClient` interface with one method, `complete(systemPrompt, userMessage)`. OpenAI is the only implementation (`src/llm.ts`).

**Why:** tests use a fake instead of calling OpenAI, and another provider can be added in one file.

**Other option:** call the OpenAI SDK directly in the route. Less code, but tests would need network mocks.
