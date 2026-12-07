import { asc, eq } from "drizzle-orm";
import type { User, UserWithCredentials } from "@/domain/entities/user";
import type {
  CreateUserData,
  UpdateUserData,
  UserRepository,
} from "@/domain/repositories/user-repository";
import { db } from "@/infrastructure/db/client";
import { users } from "@/infrastructure/db/schema";

function toUser(row: typeof users.$inferSelect): UserWithCredentials {
  return {
    id: row.id,
    name: row.name,
    username: row.username,
    role: row.role,
    isActive: row.isActive,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    passwordHash: row.passwordHash,
  };
}

export class DrizzleUserRepository implements UserRepository {
  async findById(id: number): Promise<User | null> {
    const [row] = await db
      .select({
        id: users.id,
        name: users.name,
        username: users.username,
        role: users.role,
        isActive: users.isActive,
      })
      .from(users)
      .where(eq(users.id, id))
      .limit(1);

    return row ?? null;
  }

  async findByUsername(username: string): Promise<UserWithCredentials | null> {
    const [row] = await db
      .select()
      .from(users)
      .where(eq(users.username, username))
      .limit(1);

    return row ? toUser(row) : null;
  }

  async findAll(): Promise<UserWithCredentials[]> {
    const rows = await db.select().from(users).orderBy(asc(users.name));
    return rows.map(toUser);
  }

  async create(data: CreateUserData): Promise<void> {
    await db.insert(users).values({
      name: data.name,
      username: data.username,
      passwordHash: data.passwordHash,
      role: data.role,
    });
  }

  async update(id: number, data: UpdateUserData): Promise<void> {
    await db
      .update(users)
      .set({ name: data.name, username: data.username, updatedAt: new Date() })
      .where(eq(users.id, id));
  }

  async setPasswordHash(id: number, passwordHash: string): Promise<void> {
    await db
      .update(users)
      .set({ passwordHash, updatedAt: new Date() })
      .where(eq(users.id, id));
  }

  async setActive(id: number, isActive: boolean): Promise<void> {
    await db
      .update(users)
      .set({ isActive, updatedAt: new Date() })
      .where(eq(users.id, id));
  }
}
