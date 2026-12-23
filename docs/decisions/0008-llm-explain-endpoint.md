# 0008: Call the LLM through a small interface

**Decision:** the app uses an `LLMClient` interface with one method, `complete(systemPrompt, userMessage)`. OpenAI is the only implementation (`src/llm.ts`).

**Why:** tests shouldn't call OpenAI, and the interface lets them use a fake. Another provider can also be added in one file.

**Other option:** call the OpenAI SDK directly in the route. We gave up having less code. Tests would need network mocks.
