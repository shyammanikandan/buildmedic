// Entry point: takes the app and starts a real HTTP server on a port.
// Note the ".js" ending: with ESM, imports name the compiled file.
import { app } from "./app.js";

// Use the PORT environment variable if set (hosting platforms set it), else 3000.
const PORT = Number(process.env.PORT ?? 3000);

app.listen(PORT, () => {
  console.log(`BuildMedic listening on http://localhost:${PORT}`);
});
