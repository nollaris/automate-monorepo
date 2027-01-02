import { Suspense } from "react";
import { Metadata } from "next";
import { redirect } from "next/navigation";
import { getServerCurrentUser } from "@/lib/api/server-auth";
import { AuthProvider } from "@/providers/auth-provider";
import { LoginForm } from "./_components/login-form";
import { LoginSkeleton } from "./_components/login-skeleton";

export const metadata: Metadata = {
  title: "เข้าสู่ระบบ",
};

export default async function LoginPage() {
  const user = await getServerCurrentUser();
  if (user) {
    redirect("/");
  }

  return (
    <main className="flex min-h-svh w-full flex-col items-center justify-center gap-6 bg-muted p-6 md:p-10">
      <div className="flex w-full max-w-sm flex-col gap-6">
        <AuthProvider initialUser={null}>
          <Suspense fallback={<LoginSkeleton />}>
            <LoginForm />
          </Suspense>
        </AuthProvider>
      </div>
    </main>
  );
}
