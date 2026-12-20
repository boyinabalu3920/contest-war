import type { Request, Response } from "express";
import { authService } from "../services/authService";
import { currentUserId } from "../middleware/auth";

export const authController = {
  async register(req: Request, res: Response) {
    const result = await authService.register(req.body);
    res.status(201).json(result);
  },

  async login(req: Request, res: Response) {
    res.json(await authService.login(req.body));
  },

  async bootstrap(_req: Request, res: Response) {
    res.json(await authService.bootstrap());
  },

  async logout(_req: Request, res: Response) {
    // JWT is stateless: the client discards the token. This endpoint exists for a clear contract.
    res.json({ loggedOut: true });
  },

  async me(req: Request, res: Response) {
    res.json(await authService.me(currentUserId(req)));
  },

  async updateProfile(req: Request, res: Response) {
    res.json(await authService.updateProfile(currentUserId(req), req.body.name));
  },

  async changePassword(req: Request, res: Response) {
    const { currentPassword, newPassword } = req.body;
    res.json(await authService.changePassword(currentUserId(req), currentPassword, newPassword));
  },
};
