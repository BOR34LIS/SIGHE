"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

// Ante cualquier cambio en repair_tickets vuelve a renderizar la página en el servidor,
// conservando filtros y orden (vienen en la URL) y el estado de los diálogos abiertos.
export function LiveRefresh() {
  const router = useRouter();

  useEffect(() => {
    const supabase = createClient();
    let cancelled = false;
    let channel: ReturnType<typeof supabase.channel> | null = null;

    (async () => {
      // Igual que en floor-canvas.tsx: sin el token, Realtime nos trata como anónimos y RLS bloquea todo.
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (cancelled) return;
      if (session) supabase.realtime.setAuth(session.access_token);

      channel = supabase
        .channel("reportes-live")
        .on("postgres_changes", { event: "*", schema: "public", table: "repair_tickets" }, () =>
          router.refresh()
        )
        .subscribe();
    })();

    return () => {
      cancelled = true;
      if (channel) supabase.removeChannel(channel);
    };
  }, [router]);

  return null;
}
