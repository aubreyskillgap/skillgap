import { z } from "zod";

export const adminSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string().email(),
  image: z.string().nullable().optional(),
  role: z.string(),
  status: z.enum(["Active", "Inactive", "Pending"]),
  isOnline: z.boolean().optional(),
  lastActive: z.string().nullable().optional(),
});

export const roleSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  userCount: z.number(),
  permissions: z.array(z.string()),
});

export const permissionSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  module: z.string(),
});

export const createAdminSchema = z.object({
  firstName: z.string().min(2, "First name is too short"),
  lastName: z.string().min(2, "Last name is too short"),
  email: z.string().email("Invalid email address"),
  roleName: z.string().min(1, "Please select a role"),
  permissionNames: z.array(z.string()),
  resetPassword: z.boolean().optional(),
  password: z.string().optional(),
  confirmPassword: z.string().optional(),
}).superRefine((data, ctx) => {
  if (data.resetPassword) {
    if (!data.password || data.password.length < 8) {
      ctx.addIssue({
        path: ['password'],
        message: "Password must be at least 8 characters",
        code: z.ZodIssueCode.custom,
      });
    }
    if (data.password !== data.confirmPassword) {
      ctx.addIssue({
        path: ['confirmPassword'],
        message: "Passwords do not match",
        code: z.ZodIssueCode.custom,
      });
    }
  }
});
