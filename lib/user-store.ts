import "server-only";

import { readFile } from "node:fs/promises";
import path from "node:path";
import type { AppRole } from "@/lib/roles";

export type StoredUser = {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: AppRole;
};

const usersFile = path.join(process.cwd(), "data", "users.json");

export async function getUserByEmail(email: string): Promise<StoredUser | null> {
  let content: string;
  try {
    content = await readFile(usersFile, "utf8");
  } catch {
    return null;
  }

  const users = JSON.parse(content) as StoredUser[];
  const normalizedEmail = email.trim().toLowerCase();

  return users.find((user) => user.email.trim().toLowerCase() === normalizedEmail) ?? null;
}
