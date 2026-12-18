import { z } from "zod";
import { validatePasswordPolicy } from "@/lib/password";

export const userRoleSchema = z.enum(["admin", "operator", "audit"]);

export const createUserSchema = z
  .object({
    username: z.string().trim().min(2, "ชื่อผู้ใช้ต้องมีอย่างน้อย 2 ตัวอักษร"),
    password: z.string().min(1, "กรุณาระบุรหัสผ่านเริ่มต้น"),
    full_name: z.string().trim().optional().default(""),
    role: userRoleSchema,
    must_change_password: z.boolean().default(true),
    hospital_codes: z.array(z.string()).optional().default([]),
  })
  .superRefine((data, ctx) => {
    const policy = validatePasswordPolicy(data.password, 8);
    if (!policy.valid) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["password"],
        message: policy.errors[0] || "รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร",
      });
    }
  });

export type CreateUserFormValues = z.infer<typeof createUserSchema>;

export const updateUserSchema = z.object({
  full_name: z.string().trim().optional().default(""),
  role: userRoleSchema,
  is_active: z.boolean().default(true),
  hospital_codes: z.array(z.string()).optional().default([]),
});

export type UpdateUserFormValues = z.infer<typeof updateUserSchema>;

export const resetPasswordSchema = z
  .object({
    new_password: z.string().min(1, "กรุณาระบุรหัสผ่านใหม่"),
    must_change_password: z.boolean().default(true),
  })
  .superRefine((data, ctx) => {
    const policy = validatePasswordPolicy(data.new_password, 8);
    if (!policy.valid) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["new_password"],
        message: policy.errors[0] || "รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร",
      });
    }
  });

export type ResetPasswordFormValues = z.infer<typeof resetPasswordSchema>;
