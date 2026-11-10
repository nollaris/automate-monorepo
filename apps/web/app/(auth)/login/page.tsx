import { Metadata } from "next";
import { LoginForm } from "./_components/login-form";

export const metadata: Metadata = {
  title: 'Login'
}

export default function LoginPage() {
  return <div className="min-h-dvh w-full flex items-center justify-center p-4 bg-linear-to-tr from-slate-100 via-white to-blue-50/40 dark:from-slate-950 dark:via-slate-900 dark:to-blue-950/20">
    <LoginForm />
  </div>
}