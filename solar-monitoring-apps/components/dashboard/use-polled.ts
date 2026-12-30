"use client";

import { useEffect, useState } from "react";

type Result<T> = { url: string; data: T | null; failed: boolean };

/**
 * Reads `url` now and every `intervalMs` while the tab is visible. Data of another URL is never
 * returned; after a failed read the last good data stays, with `failed` set.
 */
export function usePolled<T>(url: string, intervalMs: number, initial: { url: string; data: T | null }) {
  const [result, setResult] = useState<Result<T>>({ ...initial, failed: false });

  useEffect(() => {
    let controller: AbortController | null = null;

    const read = async () => {
      if (document.hidden) return;
      controller?.abort();
      const { signal } = (controller = new AbortController());
      try {
        const res = await fetch(url, { cache: "no-store", signal });
        if (!res.ok) throw new Error(String(res.status));
        const data = (await res.json()) as T;
        if (!signal.aborted) setResult({ url, data, failed: false });
      } catch {
        if (signal.aborted) return;
        setResult((prev) => ({ url, data: prev.url === url ? prev.data : null, failed: true }));
      }
    };

    void read();
    const id = window.setInterval(read, intervalMs);
    document.addEventListener("visibilitychange", read);
    return () => {
      controller?.abort();
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", read);
    };
  }, [url, intervalMs]);

  const current = result.url === url ? result : null;
  return { data: current?.data ?? null, failed: current?.failed ?? false, loading: !current };
}
