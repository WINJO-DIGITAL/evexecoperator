"use client";

import { useEffect, useState } from "react";
import { supabase, isConfigured } from "@/lib/supabase";

const NONE = new Set();

/** Ids of drivers who marked themselves unavailable on a date. Advice only, so a failed read shows nothing. */
export function useDaysOff(date) {
  const [found, setFound] = useState({ date: null, ids: NONE });
  useEffect(() => {
    if (!isConfigured || !date) return undefined;
    let live = true;
    supabase.from("driver_unavailable_dates").select("driver_id").eq("date", date).then(({ data }) => {
      if (live && data) setFound({ date, ids: new Set(data.map((r) => r.driver_id)) });
    });
    return () => { live = false; };
  }, [date]);
  return found.date === date ? found.ids : NONE;
}
