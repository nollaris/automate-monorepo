import { Metadata } from "next";
import { LoginForm } from "./_components/login-form";

export const metadata: Metadata = {
  title: "Sign In",
};

export default function LoginPage() {
  return (
    <main className="min-h-dvh w-full flex items-center justify-center p-4 bg-[#f6f6f3] dark:bg-[#11151c]">
      <LoginForm />
    </main>
  );
}
