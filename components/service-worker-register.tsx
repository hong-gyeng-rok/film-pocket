"use client";

import { useEffect } from "react";

function postResources() {
  const worker = navigator.serviceWorker?.controller;
  if (!worker) return;
  const urls = performance.getEntriesByType("resource").map((entry) => entry.name);
  worker.postMessage({ type: "CACHE_URLS", urls });
}

export function ServiceWorkerRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;

    let observer: PerformanceObserver | null = null;
    navigator.serviceWorker
      .register("/sw.js", { scope: "/", updateViaCache: "none" })
      .then(() => postResources())
      .catch(() => undefined);

    navigator.serviceWorker.addEventListener("controllerchange", postResources);

    if ("PerformanceObserver" in window) {
      observer = new PerformanceObserver((list) => {
        const worker = navigator.serviceWorker.controller;
        if (!worker) return;
        worker.postMessage({
          type: "CACHE_URLS",
          urls: list.getEntries().map((entry) => entry.name),
        });
      });
      observer.observe({ type: "resource", buffered: true });
    }

    return () => {
      navigator.serviceWorker.removeEventListener("controllerchange", postResources);
      observer?.disconnect();
    };
  }, []);

  return null;
}
