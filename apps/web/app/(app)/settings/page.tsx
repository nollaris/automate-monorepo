"use client";

import React from 'react';

export default function SettingPage() {
  return (
    <div className="space-y-6 w-full">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
          System Settings
        </h1>
        <p className="text-xs sm:text-sm text-slate-400 dark:text-slate-500 mt-1">
          Configure application preferences and system defaults.
        </p>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-100 dark:border-slate-800 shadow-sm p-6 text-slate-500 dark:text-slate-400 text-sm">
        System settings and configurations will appear here.
      </div>
    </div>
  );
}

