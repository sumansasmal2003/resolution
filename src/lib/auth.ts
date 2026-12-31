import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import {
  AUTH_COOKIE_NAME,
  signSessionToken,
  verifySessionToken,
  type AdminPermission,
  type SessionPayload,
  type UserRole,
} from "./jwt";

export type { AdminPermission, SessionPayload, UserRole };

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, 12);
}

export async function verifyPassword(
  plain: string,
  hash: string
): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

export async function createSessionCookie(
  payload: Omit<SessionPayload, "iat" | "exp">
): Promise<string> {
  const token = await signSessionToken(payload);
  const cookieStore = await cookies();

  cookieStore.set(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7, // 7 days
  });

  return token;
}

export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(AUTH_COOKIE_NAME, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}

export async function getSession(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(AUTH_COOKIE_NAME)?.value;
  if (!token) return null;
  return verifySessionToken(token);
}

export function hasAdminPermission(
  session: SessionPayload,
  permission: AdminPermission
): boolean {
  if (session.role === "super_admin") return true;
  if (session.role === "admin") {
    return session.permissions.includes(permission);
  }
  return false;
}
