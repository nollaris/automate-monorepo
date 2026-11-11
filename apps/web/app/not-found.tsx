import Link from "next/link";

export default function NotFound() {
  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-[#f8fafc] dark:bg-[#0b0f19]">
      <div className="text-center">
        <h2 className="text-4xl font-extrabold text-slate-800 dark:text-slate-100">
          404
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-2">
          Page not found
        </p>
        <Link
          href="/"
          className="mt-4 inline-block px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 transition"
        >
          Return Home
        </Link>
      </div>
    </div>
  );
}
