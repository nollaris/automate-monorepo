import { Metadata } from "next";
import { LoginForm } from "./_components/login-form";

export const metadata: Metadata = {
  title: "Sign In",
};

export default function LoginPage() {
  return (
    <main className="min-h-dvh w-full flex items-center justify-center p-4 bg-background">
      <LoginForm />
    </main>
  );
}
