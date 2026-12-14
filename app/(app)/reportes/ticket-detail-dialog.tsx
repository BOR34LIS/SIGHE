"use client";

import { useRef } from "react";
import { STATUS_BADGE_CLASSES, STATUS_LABELS, formatDate, type TicketRow } from "./types";

function personName(person: { full_name: string | null; email: string } | null) {
  return person?.full_name ?? person?.email ?? "—";
}

function formatDuration(fromIso: string, toIso: string) {
  const minutes = Math.round((new Date(toIso).getTime() - new Date(fromIso).getTime()) / 60000);
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const mins = minutes % 60;
  return [days && `${days} d`, hours && `${hours} h`, (mins || minutes === 0) && `${mins} min`]
    .filter(Boolean)
    .join(" ");
}

// La tarjeta (children) se renderiza en el servidor; este componente solo la
// vuelve clickeable y abre el detalle con un <dialog> nativo (Esc y foco incluidos).
export function TicketDetailDialog({
  ticket,
  children,
}: {
  ticket: TicketRow;
  children: React.ReactNode;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const close = () => dialogRef.current?.close();
  const titleId = `ticket-detail-${ticket.id}`;
  const totalUnits = ticket.used_parts.reduce((sum, part) => sum + part.quantity, 0);

  return (
    <>
      <button
        type="button"
        onClick={() => dialogRef.current?.showModal()}
        aria-haspopup="dialog"
        className="rounded-2xl text-left transition-colors hover:[&>div]:border-primary focus-visible:outline-2 focus-visible:outline-primary"
      >
        {children}
      </button>

      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        // Click en el fondo oscuro (fuera del contenido) cierra el modal.
        onClick={(e) => e.target === e.currentTarget && close()}
        className="m-auto max-h-[90vh] w-[calc(100%-2rem)] max-w-lg rounded-2xl border border-border bg-surface p-0 text-text backdrop:bg-black/50"
      >
        <div className="flex flex-col gap-6 p-6">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 id={titleId} className="text-lg font-semibold">
                {ticket.equipment?.label ?? "Equipo eliminado"}
                <span className="ml-2 text-sm font-normal text-text-muted">{ticket.equipment?.type}</span>
              </h2>
              <p className="text-sm text-text-muted">Piso: {ticket.equipment?.floors?.name ?? "—"}</p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <span
                className={`rounded-full px-2.5 py-1 text-xs font-medium ${STATUS_BADGE_CLASSES[ticket.status]}`}
              >
                {STATUS_LABELS[ticket.status]}
              </span>
              <button
                type="button"
                onClick={close}
                aria-label="Cerrar"
                className="h-9 w-9 rounded-lg text-xl leading-none text-text-muted transition-colors hover:bg-surface-muted"
              >
                ×
              </button>
            </div>
          </div>

          <section className="flex flex-col gap-1">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-text-subtle">
              Problema reportado
            </h3>
            <p className="font-medium">{ticket.problem_type}</p>
            {ticket.description && <p className="text-sm text-text-muted">{ticket.description}</p>}
          </section>

          {ticket.resolution_notes && (
            <section className="flex flex-col gap-1">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-text-subtle">
                Trabajo realizado
              </h3>
              <p className="whitespace-pre-line text-sm">{ticket.resolution_notes}</p>
              <p className="text-xs text-text-subtle">Escrito por {personName(ticket.assignee)}</p>
            </section>
          )}

          <section className="flex flex-col gap-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-text-subtle">
              Trazabilidad
            </h3>
            <dl className="divide-y divide-border rounded-lg border border-border text-sm">
              <div className="grid grid-cols-[7rem_1fr] gap-3 px-3 py-2.5">
                <dt className="text-text-muted">Reportado</dt>
                <dd>
                  {formatDate(ticket.created_at)}
                  <span className="block text-xs text-text-subtle">por {personName(ticket.reporter)}</span>
                </dd>
              </div>
              {ticket.resolved_at && (
                <>
                  <div className="grid grid-cols-[7rem_1fr] gap-3 px-3 py-2.5">
                    <dt className="text-text-muted">Resuelto</dt>
                    <dd>
                      {formatDate(ticket.resolved_at)}
                      <span className="block text-xs text-text-subtle">por {personName(ticket.assignee)}</span>
                    </dd>
                  </div>
                  <div className="grid grid-cols-[7rem_1fr] gap-3 px-3 py-2.5">
                    <dt className="text-text-muted">Duración</dt>
                    <dd className="font-semibold">{formatDuration(ticket.created_at, ticket.resolved_at)}</dd>
                  </div>
                </>
              )}
            </dl>
          </section>

          <section className="flex flex-col gap-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-text-subtle">
              Repuestos utilizados
            </h3>
            {ticket.used_parts.length === 0 ? (
              <p className="text-sm text-text-muted">No se usaron repuestos en esta reparación.</p>
            ) : (
              <>
                <ul className="divide-y divide-border rounded-lg border border-border">
                  {ticket.used_parts.map((part) => (
                    <li key={part.id} className="flex items-start justify-between gap-3 px-3 py-2.5">
                      <div className="min-w-0">
                        <p className="text-sm font-medium">
                          {part.spare_parts?.name ?? "Repuesto eliminado"}
                        </p>
                        <p className="text-xs text-text-subtle">
                          Registrado por {personName(part.registered_by)} el {formatDate(part.created_at)}
                        </p>
                      </div>
                      <span className="shrink-0 text-sm font-semibold tabular-nums">× {part.quantity}</span>
                    </li>
                  ))}
                </ul>
                <p className="text-right text-sm text-text-muted">
                  Total: <span className="font-semibold text-text">{totalUnits}</span>{" "}
                  {totalUnits === 1 ? "unidad" : "unidades"} descontadas del inventario
                </p>
              </>
            )}
          </section>
        </div>
      </dialog>
    </>
  );
}
