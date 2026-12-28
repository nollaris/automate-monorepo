"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { usePathname } from "next/navigation";

interface BreadcrumbOverrideState {
  pathname: string;
  label: string | null;
  isError: boolean;
}

interface BreadcrumbContextValue {
  override: BreadcrumbOverrideState | null;
  setOverride: (next: BreadcrumbOverrideState | null) => void;
}

const BreadcrumbContext = createContext<BreadcrumbContextValue | null>(null);

export function BreadcrumbProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [override, setOverrideState] = useState<BreadcrumbOverrideState | null>(
    null,
  );

  const setOverride = useCallback((next: BreadcrumbOverrideState | null) => {
    setOverrideState((prev) => {
      if (
        prev?.pathname === next?.pathname &&
        prev?.label === next?.label &&
        prev?.isError === next?.isError
      ) {
        return prev;
      }
      return next;
    });
  }, []);

  const value = useMemo(
    () => ({ override, setOverride }),
    [override, setOverride],
  );

  return (
    <BreadcrumbContext.Provider value={value}>
      {children}
    </BreadcrumbContext.Provider>
  );
}

export function useBreadcrumbOverride() {
  const ctx = useContext(BreadcrumbContext);
  const pathname = usePathname();
  if (!ctx || !ctx.override || ctx.override.pathname !== pathname) {
    return null;
  }
  return ctx.override;
}

export function useBreadcrumbLabel(
  label: string | null | undefined,
  options?: { isError?: boolean },
) {
  const ctx = useContext(BreadcrumbContext);
  const pathname = usePathname();
  const isError = Boolean(options?.isError);
  const setOverride = ctx?.setOverride;

  useEffect(() => {
    if (!setOverride) return;
    if (label || isError) {
      setOverride({
        pathname,
        label: label ?? null,
        isError,
      });
    } else {
      setOverride(null);
    }

    return () => {
      setOverride(null);
    };
  }, [setOverride, pathname, label, isError]);
}

export function BreadcrumbLabel({
  label,
  isError = false,
}: {
  label: string | null | undefined;
  isError?: boolean;
}) {
  useBreadcrumbLabel(label, { isError });
  return null;
}
