// Vercel serverless entry point.
// All /api/* requests are rewritten here (see vercel.json) and handled
// by the same Express app that runs locally with `npm start`.
// The frontend is served by Vercel from dist/client.
import app from "../server/index.js";

export default app;
