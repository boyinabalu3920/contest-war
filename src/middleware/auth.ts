import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { env } from "../config/env";
import { ForbiddenError, UnauthorizedError } from "../utils/errors";

export interface AuthUser {
  id: string;
  email: string;
  role: "ADMIN" | "REVIEWER" | "VIEWER";
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      authUser?: AuthUser;
    }
  }
}

export function issueToken(user: AuthUser): string {
  return jwt.sign(
    { sub: user.id, email: user.email, role: user.role },
    env.JWT_SECRET,
    { expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions["expiresIn"] }
  );
}

export function verifyToken(token: string): AuthUser {
  try {
    const decoded = jwt.verify(token, env.JWT_SECRET) as jwt.JwtPayload;
    if (!decoded.sub || typeof decoded.sub !== "string") {
      throw new UnauthorizedError("Invalid authentication token");
    }
    return {
      id: decoded.sub,
      email: typeof decoded.email === "string" ? decoded.email : "",
      role:
        decoded.role === "ADMIN" || decoded.role === "REVIEWER" || decoded.role === "VIEWER"
          ? decoded.role
          : "VIEWER",
    };
  } catch (error) {
    if (error instanceof UnauthorizedError) throw error;
    throw new UnauthorizedError("Invalid or expired authentication token");
  }
}

export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  const header = req.header("authorization") ?? "";
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  if (!match?.[1]) {
    next(new UnauthorizedError("Authentication required"));
    return;
  }
  try {
    req.authUser = verifyToken(match[1]);
    next();
  } catch (error) {
    next(error);
  }
}

export function requireRole(...roles: AuthUser["role"][]): (req: Request, res: Response, next: NextFunction) => void {
  return (req, _res, next) => {
    if (!req.authUser) {
      next(new UnauthorizedError());
      return;
    }
    if (!roles.includes(req.authUser.role)) {
      next(new ForbiddenError("Your role cannot perform this action"));
      return;
    }
    next();
  };
}

export function currentUserId(req: Request): string {
  if (!req.authUser) throw new UnauthorizedError();
  return req.authUser.id;
}
