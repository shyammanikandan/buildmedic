# 0009: Structured output with one retry

**Decision:** `POST /explain` returns `category`, `cause`, `fix` and `confidence`; one Zod schema defines them for OpenAI's structured outputs and for our own check in `explainLog()`. If the call fails or the answer is invalid, we try once more, then return 502. The OpenAI client's own retries are off, so one request makes at most two calls.

**Why:** plain text has no fixed fields, so code can't reliably pick out the cause or the fix. In a live test, the model put "Fix:" in the middle of the text even though the prompt asked for its own line. An answer can also be empty or cut off, so we check it ourselves before returning it.

**Other option:** keep the plain text answer. We gave up simpler code with no schema, parsing or retry. Callers would have to search the text for the cause and the fix.
