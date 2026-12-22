import { z } from "zod";
import { USER_ROLES } from "@/domain/entities/user";

export const loginSchema = z.object({
  username: z.string().min(1),
  password: z.string().min(1),
});

export const userCreateSchema = z.object({
  name: z.string().min(1),
  username: z.string().min(3),
  password: z.string().min(8),
  role: z.enum(USER_ROLES),
});

// The admin edits the name and the login; role and password have their own
// actions.
export const userUpdateSchema = z.object({
  name: z.string().trim().min(1, "Escribe el nombre."),
  username: z
    .string()
    .trim()
    .min(3, "El usuario debe tener al menos 3 caracteres.")
    .regex(/^\S+$/, "El usuario no puede tener espacios."),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type UserCreateInput = z.infer<typeof userCreateSchema>;
