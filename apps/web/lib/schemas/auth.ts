import { z } from "zod";
import { validatePasswordPolicy } from "@/lib/password";

export const loginSchema = z.object({
  username: z.string().trim().min(1, "กรุณาระบุชื่อผู้ใช้"),
  password: z.string().min(1, "กรุณาระบุรหัสผ่าน"),
});

export type LoginFormValues = z.infer<typeof loginSchema>;

export const changePasswordSchema = z
  .object({
    newPassword: z.string().min(1, "กรุณาระบุรหัสผ่านใหม่"),
    confirmPassword: z.string().min(1, "กรุณายืนยันรหัสผ่านใหม่"),
  })
  .superRefine((data, ctx) => {
    const policy = validatePasswordPolicy(data.newPassword, 8);
    if (!policy.valid) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["newPassword"],
        message: policy.errors[0] || "รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร",
      });
    }
    if (data.newPassword !== data.confirmPassword) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["confirmPassword"],
        message: "รหัสผ่านใหม่และการยืนยันรหัสผ่านไม่ตรงกัน",
      });
    }
  });

export type ChangePasswordFormValues = z.infer<typeof changePasswordSchema>;
