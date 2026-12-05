"use client";

import { useEffect } from "react";

export function ServiceWorkerRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;

    const sent = new Set<string>();
    const pending = new Set<string>();
    let timer: number | null = null;
    let observer: PerformanceObserver | null = null;

    const flush = () => {
      timer = null;
      const worker = navigator.serviceWorker?.controller;
      if (!worker || pending.size === 0) return;
      const urls = [...pending];
      pending.clear();
      worker.postMessage({ type: "CACHE_URLS", urls });
    };

    const enqueue = (urls: string[]) => {
      let added = false;
      for (const raw of urls) {
        if (!raw || sent.has(raw)) continue;
        try {
          const abs = new URL(raw, window.location.origin);
          if (abs.origin !== window.location.origin || abs.pathname === "/sw.js") continue;
        } catch {
          continue;
        }
        sent.add(raw);
        pending.add(raw);
        added = true;
      }
      if (added && timer === null) {
        timer = window.setTimeout(flush, 1500);
      }
    };

    const onControllerChange = () => {
      sent.clear();
      enqueue(performance.getEntriesByType("resource").map((entry) => entry.name));
    };

    navigator.serviceWorker
      .register("/sw.js", { scope: "/", updateViaCache: "none" })
      .then(() => {
        if (!("PerformanceObserver" in window)) {
          enqueue(performance.getEntriesByType("resource").map((entry) => entry.name));
        }
      })
      .catch(() => undefined);

    navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);

    if ("PerformanceObserver" in window) {
      observer = new PerformanceObserver((list) => {
        enqueue(list.getEntries().map((entry) => entry.name));
      });
      observer.observe({ type: "resource", buffered: true });
    }

    return () => {
      if (timer !== null) window.clearTimeout(timer);
      navigator.serviceWorker.removeEventListener("controllerchange", onControllerChange);
      observer?.disconnect();
    };
  }, []);

  return null;
}
