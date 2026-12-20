import express from "express";
import cors from "cors";
import helmet from "helmet";
import pinoHttp from "pino-http";
import { apiRouter } from "./routes";
import { apiLimiter } from "./middleware/security";
import { errorHandler, notFoundHandler } from "./middleware/error";
import { logger } from "./utils/logger";
import { env } from "./config/env";
import { prisma } from "./config/prisma";

export function createApp() {
  const app = express();

  app.disable("x-powered-by");
  app.set("trust proxy", 1);

  app.use(express.json({ limit: "2mb" }));
  app.use(express.urlencoded({ extended: true, limit: "2mb" }));
  app.use(helmet({ contentSecurityPolicy: false }));
  app.use(
    cors({
      origin: env.CORS_ORIGIN.split(",").map((o) => o.trim()),
      credentials: true,
      allowedHeaders: ["Content-Type", "Authorization", "If-Match", "X-API-Key"],
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    })
  );
  app.use(
    pinoHttp({
      logger,
      autoLogging: { ignore: (req) => req.url === "/api/health" },
      redact: { paths: ["req.headers.authorization", "req.headers.cookie", "req.body.password"], censor: "[REDACTED]" },
    })
  );

  app.get("/api/health", async (_req, res) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      res.json({ ok: true, database: "connected", timestamp: new Date().toISOString() });
    } catch {
      res.status(503).json({ ok: false, database: "unavailable" });
    }
  });

  app.use("/api", apiLimiter, apiRouter);
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
