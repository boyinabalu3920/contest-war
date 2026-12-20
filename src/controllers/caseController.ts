import type { Request, Response } from "express";
import { caseService } from "../services/caseService";
import { currentUserId } from "../middleware/auth";

export const caseController = {
  async list(req: Request, res: Response) {
    res.json(await caseService.list(currentUserId(req), req.query as never));
  },

  async stats(req: Request, res: Response) {
    res.json(await caseService.stats(currentUserId(req)));
  },

  async get(req: Request, res: Response) {
    res.json(await caseService.getById(currentUserId(req), req.params.caseId));
  },

  async create(req: Request, res: Response) {
    res.status(201).json(await caseService.create(currentUserId(req), req.body));
  },

  async update(req: Request, res: Response) {
    res.json(await caseService.update(currentUserId(req), req.params.caseId, req.body));
  },

  async duplicate(req: Request, res: Response) {
    res.status(201).json(await caseService.duplicate(currentUserId(req), req.params.caseId));
  },

  async remove(req: Request, res: Response) {
    res.json(await caseService.remove(currentUserId(req), req.params.caseId));
  },
};
