"use client";

import { useEffect } from "react";
import { applyTheme, readTheme } from "@/lib/dmg";
import { loadSave } from "@/lib/storage";

export function SettingsBridge() {
  useEffect(() => {
    loadSave();
    applyTheme(readTheme(typeof localStorage === "undefined" ? null : localStorage));
  }, []);
  return null;
}
