# 0002: Container image and graceful shutdown

**Decision:** a multi-stage Docker build on `node:22-alpine` that runs as the `node` user with `CMD ["node", "dist/server.js"]`. On SIGTERM the server finishes in-flight requests, or exits after 10 seconds.

**Why:** a small image with no build tools. Node gets SIGTERM directly, so deploys don't cut requests off.

**Other option:** a single-stage image started with `npm start`. Simpler, but bigger, and npm doesn't reliably pass on SIGTERM.
