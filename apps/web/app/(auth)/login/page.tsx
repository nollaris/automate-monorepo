import { Suspense } from "react";
import { Metadata } from "next";
import { LoginForm } from "@/features/auth/components/login-form";
import { LoginSkeleton } from "@/features/auth/components/login-skeleton";

export const metadata: Metadata = {
  title: "เข้าสู่ระบบ",
};

export default function LoginPage() {
  return (
    <main className="flex min-h-svh w-full flex-col items-center justify-center gap-6 bg-muted p-6 md:p-10">
      <div className="flex w-full max-w-sm flex-col gap-6">
        <Suspense fallback={<LoginSkeleton />}>
          <LoginForm />
        </Suspense>
      </div>
    </main>
  );
}
