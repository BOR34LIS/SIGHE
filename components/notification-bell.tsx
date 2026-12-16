"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { mapStaffNotifications, type StaffNotifications } from "@/lib/staff-notifications";

function formatDate(iso: string) {
  return new Date(iso).toLocaleString("es-CL", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

type NewReportToast = {
  id: string;
  equipmentLabel: string;
  problemType: string;
  soundBlocked?: boolean;
};

const TOAST_DURATION_MS = 6000;
const SOUND_URL = "/sounds/nuevo-reporte.mp3";

type DesktopPermission = NotificationPermission | "unsupported";
const noopSubscribe = () => () => {};

// Notificación del sistema operativo: se ve y suena aunque el técnico esté en otra app
// (Slack, etc.) y no depende de que haya hecho clic en la pestaña. Solo si SIGHE no tiene el foco.
function showDesktopNotification(id: string, body: string, silent: boolean, onOpen: () => void) {
  if (!("Notification" in window) || Notification.permission !== "granted" || document.hasFocus()) {
    return;
  }
  // tag = id del ticket: con varias pestañas abiertas el sistema muestra una sola.
  const notification = new Notification("Nuevo reporte en SIGHE", { body, tag: id, silent });
  notification.onclick = () => {
    window.focus();
    onOpen();
    notification.close();
  };
}

export function NotificationBell({
  initial,
  alertUserId,
}: {
  initial: StaffNotifications;
  // id del técnico o admin logueado: activa aviso en pantalla + sonido por cada reporte nuevo.
  // null = solo campanita.
  alertUserId: string | null;
}) {
  const router = useRouter();
  const [data, setData] = useState(initial);
  const [isOpen, setIsOpen] = useState(false);
  const [toasts, setToasts] = useState<NewReportToast[]>([]);
  // null en el servidor (ahí no existe Notification); en el navegador, el permiso actual.
  const browserPermission = useSyncExternalStore<DesktopPermission | null>(
    noopSubscribe,
    () => ("Notification" in window ? Notification.permission : "unsupported"),
    () => null
  );
  const [requestedPermission, setRequestedPermission] = useState<DesktopPermission | null>(null);
  const permission = requestedPermission ?? browserPermission;
  const [bannerDismissed, setBannerDismissed] = useState(false);

  async function enableAlerts() {
    if ("Notification" in window) setRequestedPermission(await Notification.requestPermission());
    // Este clic además desbloquea el audio de la pestaña; se reproduce como muestra.
    new Audio(SOUND_URL).play().catch(() => {});
  }
  // Para detectar un click afuera del dropdown y cerrarlo.
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Mismo patron que el mapa (ver floor-canvas.tsx): se asegura el token de
  // la sesion antes de suscribirse (si no, Realtime puede tratarnos como
  // anonimos y RLS nos bloquea todo en silencio), y ante cualquier cambio en
  // repair_tickets o spare_parts se vuelve a pedir todo de nuevo — las
  // listas son chicas, no vale la pena actualizar parcialmente.
  useEffect(() => {
    const supabase = createClient();
    let cancelled = false;
    let channel: ReturnType<typeof supabase.channel> | null = null;

    const sound = alertUserId ? new Audio(SOUND_URL) : null;
    const openReports = () => router.push("/reportes");

    async function refetch() {
      const [{ data: tickets }, { data: parts }] = await Promise.all([
        supabase
          .from("repair_tickets")
          .select("id, created_at, equipment(label)")
          .eq("status", "pendiente")
          .order("created_at", { ascending: false }),
        supabase.from("spare_parts").select("id, name, stock, min_stock").order("name"),
      ]);
      if (cancelled) return null;

      const mapped = mapStaffNotifications(
        tickets as unknown as
          | { id: string; created_at: string; equipment: { label: string } | null }[]
          | null,
        parts
      );
      setData(mapped);
      return mapped;
    }

    async function onNewReport(payload: { new: Record<string, unknown> }) {
      const ticket = payload.new as { id: string; problem_type: string };
      const mapped = await refetch();
      if (!mapped || !alertUserId) return;

      const equipmentLabel =
        mapped.pendingTickets.find((t) => t.id === ticket.id)?.equipmentLabel ?? "Equipo";
      setToasts((current) => [
        ...current,
        { id: ticket.id, equipmentLabel, problemType: ticket.problem_type },
      ]);
      setTimeout(
        () => setToasts((current) => current.filter((t) => t.id !== ticket.id)),
        TOAST_DURATION_MS
      );

      if (sound) {
        const body = `${equipmentLabel} · ${ticket.problem_type}`;
        sound.currentTime = 0;
        sound
          .play()
          // Ya sonó nuestro MP3: la notificación del sistema va en silencio para no sonar doble.
          .then(() => showDesktopNotification(ticket.id, body, true, openReports))
          // El navegador bloquea el audio si nunca se hizo clic en esta pestaña: suena la del sistema.
          .catch(() => {
            showDesktopNotification(ticket.id, body, false, openReports);
            setToasts((current) =>
              current.map((t) => (t.id === ticket.id ? { ...t, soundBlocked: true } : t))
            );
          });
      }
    }

    (async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (cancelled) return;
      if (session) supabase.realtime.setAuth(session.access_token);

      channel = supabase
        .channel("staff-notifications")
        .on("postgres_changes", { event: "INSERT", schema: "public", table: "repair_tickets" }, onNewReport)
        .on("postgres_changes", { event: "UPDATE", schema: "public", table: "repair_tickets" }, refetch)
        .on("postgres_changes", { event: "DELETE", schema: "public", table: "repair_tickets" }, refetch)
        .on("postgres_changes", { event: "*", schema: "public", table: "spare_parts" }, refetch)
        .subscribe();
    })();

    return () => {
      cancelled = true;
      if (channel) supabase.removeChannel(channel);
    };
  }, [alertUserId, router]);

  const hasNotifications = data.pendingTickets.length > 0 || data.lowStockParts.length > 0;

  const showBanner =
    !!alertUserId && !bannerDismissed && (permission === "default" || permission === "denied");

  return (
    <div className="relative" ref={containerRef}>
      {showBanner && (
        <div
          className="fixed bottom-4 right-4 z-[60] flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-3 rounded-2xl border border-border bg-surface p-4 shadow-lg"
          role="region"
          aria-label="Activar avisos"
        >
          {permission === "default" ? (
            <>
              <p className="text-sm text-text">
                <span className="block font-semibold">Activa los avisos de reportes</span>
                Para ver y escuchar los reportes nuevos aunque estés en otra aplicación.
              </p>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setBannerDismissed(true)}
                  className="h-9 rounded-lg border border-border px-3 text-sm font-medium text-text transition-colors hover:bg-surface-muted"
                >
                  Ahora no
                </button>
                <button
                  type="button"
                  onClick={enableAlerts}
                  className="h-9 rounded-lg bg-primary px-3 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary-hover"
                >
                  Activar avisos
                </button>
              </div>
            </>
          ) : (
            <>
              <p className="text-sm text-text">
                <span className="block font-semibold">Avisos bloqueados en este navegador</span>
                Para recibirlos estando en otra aplicación, permite las notificaciones desde el ícono
                a la izquierda de la dirección del sitio.
              </p>
              <button
                type="button"
                onClick={() => setBannerDismissed(true)}
                className="h-9 self-end rounded-lg border border-border px-3 text-sm font-medium text-text transition-colors hover:bg-surface-muted"
              >
                Entendido
              </button>
            </>
          )}
        </div>
      )}

      {toasts.length > 0 && (
        <div
          className="fixed right-4 top-16 z-[60] flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2"
          role="status"
          aria-live="polite"
        >
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className="flex items-start gap-3 rounded-2xl border border-border bg-surface p-4 shadow-lg"
            >
              <Bell className="mt-0.5 h-5 w-5 shrink-0 text-danger" aria-hidden />
              <Link
                href="/reportes"
                onClick={() => setToasts((current) => current.filter((t) => t.id !== toast.id))}
                className="min-w-0 flex-1 text-sm text-text"
              >
                <span className="block font-semibold">Nuevo reporte</span>
                <span className="block truncate">{toast.equipmentLabel}</span>
                <span className="block truncate text-text-muted">{toast.problemType}</span>
                {toast.soundBlocked && (
                  <span className="mt-1 block text-xs text-text-muted">
                    Sonido bloqueado por el navegador: haz clic en la página para activarlo.
                  </span>
                )}
              </Link>
              <button
                type="button"
                onClick={() => setToasts((current) => current.filter((t) => t.id !== toast.id))}
                aria-label="Cerrar aviso"
                className="shrink-0 rounded-lg px-1.5 text-text-muted transition-colors hover:bg-surface-muted hover:text-text"
              >
                ×
              </button>
            </div>
          ))}
        </div>
      )}

      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-label="Notificaciones"
        className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border text-text-muted transition-colors hover:bg-surface-muted hover:text-text"
      >
        <Bell className="h-4.5 w-4.5" />
        {/* Circulo rojo: solo presencia, no cuenta — "hay algo que mirar". */}
        {hasNotifications && (
          <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full border-2 border-surface bg-danger" />
        )}
      </button>

      {isOpen && (
        <div className="absolute right-0 top-11 z-50 w-80 max-w-[85vw] rounded-2xl border border-border bg-surface shadow-lg">
          <div className="max-h-96 overflow-y-auto p-2">
            {!hasNotifications && (
              <p className="px-3 py-6 text-center text-sm text-text-subtle">
                No hay notificaciones por ahora.
              </p>
            )}

            {data.pendingTickets.length > 0 && (
              <div className="mb-2">
                <p className="px-2 py-1 text-xs font-semibold uppercase tracking-wide text-text-subtle">
                  Reportes pendientes
                </p>
                <div className="flex flex-col gap-2">
                  {data.pendingTickets.map((ticket) => (
                    <Link
                      key={ticket.id}
                      href="/reportes"
                      onClick={() => setIsOpen(false)}
                      className="block rounded-lg border border-border px-3 py-2.5 text-sm text-text transition-colors hover:bg-surface-muted"
                    >
                      <span className="font-medium">{ticket.equipmentLabel}</span>
                      <span className="block text-xs text-text-subtle">
                        {formatDate(ticket.createdAt)}
                      </span>
                    </Link>
                  ))}
                </div>
              </div>
            )}

            {data.lowStockParts.length > 0 && (
              <div>
                <p className="px-2 py-1 text-xs font-semibold uppercase tracking-wide text-text-subtle">
                  Stock bajo
                </p>
                <div className="flex flex-col gap-2">
                  {data.lowStockParts.map((part) => (
                    <Link
                      key={part.id}
                      href="/inventario"
                      onClick={() => setIsOpen(false)}
                      className="block rounded-lg border border-border px-3 py-2.5 text-sm text-text transition-colors hover:bg-surface-muted"
                    >
                      <span className="font-medium">{part.name}</span>
                      <span className="block text-xs text-text-subtle">
                        Quedan {part.stock} (mínimo {part.minStock})
                      </span>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
