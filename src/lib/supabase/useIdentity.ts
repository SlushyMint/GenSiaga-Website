"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

export interface Identity {
  loading: boolean;
  isLoggedIn: boolean;
  displayName: string | null;
}

const INITIAL: Identity = { loading: true, isLoggedIn: false, displayName: null };

// Real account identity (Supabase auth + profiles.full_name), as opposed to
// GameContext's guestName which is just locally-typed text and says nothing
// about whether the visitor is actually logged in.
export function useIdentity(): Identity {
  const [identity, setIdentity] = useState<Identity>(INITIAL);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        if (!cancelled) setIdentity({ loading: false, isLoggedIn: false, displayName: null });
        return;
      }

      const { data: profile } = await supabase
        .from("profiles")
        .select("full_name")
        .eq("user_id", user.id)
        .maybeSingle();

      if (!cancelled) {
        setIdentity({ loading: false, isLoggedIn: true, displayName: profile?.full_name || user.email || "Agent" });
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, []);

  return identity;
}
