import { Router } from "express";
import { authRouter } from "./auth";
import { caseRouter } from "./cases";
import { documentRouter } from "./documents";
import { analysisRouter } from "./analysis";
import { dataRouter } from "./data";
import { recruitmentRouter } from "./recruitment";

export const apiRouter = Router();

apiRouter.use("/auth", authRouter);
apiRouter.use("/cases", caseRouter);
apiRouter.use("/documents", documentRouter);
apiRouter.use("/analysis", analysisRouter);
apiRouter.use("/data", dataRouter);
apiRouter.use("/recruitment", recruitmentRouter);
