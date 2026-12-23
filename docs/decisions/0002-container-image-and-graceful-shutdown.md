# 0002: Container image and graceful shutdown

**Decision:** the image is a multi-stage Docker build on `node:22-alpine`, and the final stage has only production dependencies and compiled code. It runs as the `node` user with `CMD ["node", "dist/server.js"]`. On SIGTERM the server finishes in-flight requests, or exits after 10 seconds.

**Why:** the app doesn't need build tools to run, so leaving them out keeps the image small. Node is started directly, so it gets SIGTERM itself. That way deploys don't cut requests off.

**Other option:** a single-stage image started with `npm start`. We gave up that simplicity. The image would be bigger, and npm doesn't reliably pass on SIGTERM.
