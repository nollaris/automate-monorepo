"use client";

import React, { createContext, useContext } from "react";

interface SyncControlsContextValue {
  hasCredentials: boolean;
  openSettings: () => void;
}

const SyncControlsContext = createContext<SyncControlsContextValue>({
  hasCredentials: true,
  openSettings: () => {},
});

export function SyncControlsProvider({
  value,
  children,
}: {
  value: SyncControlsContextValue;
  children: React.ReactNode;
}) {
  return (
    <SyncControlsContext.Provider value={value}>
      {children}
    </SyncControlsContext.Provider>
  );
}

export function useSyncControls() {
  return useContext(SyncControlsContext);
}
