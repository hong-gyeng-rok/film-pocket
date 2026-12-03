"use client";

import { useEffect } from "react";
import { loadSave } from "@/lib/storage";

export function SettingsBridge() {
  useEffect(() => {
    loadSave();
  }, []);
  return null;
}
