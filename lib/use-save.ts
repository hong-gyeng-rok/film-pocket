"use client";

import { useSyncExternalStore } from "react";
import { getServerSave, loadSave, subscribeSave } from "@/lib/storage";

export function useSave() {
  return useSyncExternalStore(subscribeSave, loadSave, getServerSave);
}
