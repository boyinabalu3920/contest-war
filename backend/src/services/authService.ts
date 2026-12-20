import bcrypt from "bcryptjs";
import { prisma } from "../config/prisma";
import { env } from "../config/env";
import { ConflictError, NotFoundError, UnauthorizedError, ValidationError } from "../utils/errors";
import { issueToken } from "../middleware/auth";
import type { AuthUser } from "../middleware/auth";

const SALT_ROUNDS = 12;

function toAuthUser(user: { id: string; email: string; role: string }): AuthUser {
  return {
    id: user.id,
    email: user.email,
    role: user.role === "ADMIN" || user.role === "REVIEWER" || user.role === "VIEWER" ? user.role : "VIEWER",
  };
}

export const authService = {
  async register(input: { email: string; password: string; name: string; role?: "ADMIN" | "REVIEWER" | "VIEWER" }) {
    const email = input.email.trim().toLowerCase();
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) throw new ConflictError("An account with this email already exists");

    const user = await prisma.user.create({
      data: {
        email,
        name: input.name.trim(),
        passwordHash: await bcrypt.hash(input.password, SALT_ROUNDS),
        role: input.role ?? "REVIEWER",
      },
      select: { id: true, email: true, name: true, role: true, createdAt: true },
    });
    return { user, token: issueToken(toAuthUser(user)) };
  },

  async login(input: { email: string; password: string }) {
    const email = input.email.trim().toLowerCase();
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) throw new UnauthorizedError("Invalid email or password");
    const valid = await bcrypt.compare(input.password, user.passwordHash);
    if (!valid) throw new UnauthorizedError("Invalid email or password");
    return {
      user: { id: user.id, email: user.email, name: user.name, role: user.role },
      token: issueToken(toAuthUser(user)),
    };
  },

  /** Creates (once) and signs in the local identity used by the unchanged UI. */
  async bootstrap() {
    const email = env.BOOTSTRAP_EMAIL.trim().toLowerCase();
    let user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      user = await prisma.user.create({
        data: {
          email,
          name: env.BOOTSTRAP_NAME,
          passwordHash: await bcrypt.hash(env.BOOTSTRAP_PASSWORD, SALT_ROUNDS),
          role: "REVIEWER",
        },
      });
    }
    return {
      user: { id: user.id, email: user.email, name: user.name, role: user.role },
      token: issueToken(toAuthUser(user)),
    };
  },

  async me(userId: string) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, name: true, role: true, createdAt: true, updatedAt: true },
    });
    if (!user) throw new NotFoundError("Account not found");
    return user;
  },

  async updateProfile(userId: string, name: string) {
    const trimmed = name.trim();
    if (trimmed.length < 2) throw new ValidationError("Name must be at least 2 characters");
    return prisma.user.update({
      where: { id: userId },
      data: { name: trimmed },
      select: { id: true, email: true, name: true, role: true },
    });
  },

  async changePassword(userId: string, currentPassword: string, newPassword: string) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundError("Account not found");
    const valid = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!valid) throw new UnauthorizedError("Current password is incorrect");
    await prisma.user.update({
      where: { id: userId },
      data: { passwordHash: await bcrypt.hash(newPassword, SALT_ROUNDS) },
    });
    return { changed: true };
  },
};
