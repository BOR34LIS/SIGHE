import { takeTicket } from "./actions";
import { ResolveTicketDialog } from "./resolve-ticket-dialog";
import { TicketDetailDialog } from "./ticket-detail-dialog";
import {
  STATUS_BADGE_CLASSES,
  STATUS_LABELS,
  formatDate,
  type SparePartOption,
  type TicketRow,
} from "./types";

export function TicketCard({
  ticket,
  spareParts,
}: {
  ticket: TicketRow;
  spareParts: SparePartOption[];
}) {
  const takeTicketWithId = takeTicket.bind(null, ticket.id);

  const card = (
    <div className="flex h-full flex-col gap-4 rounded-2xl border border-border bg-surface p-5 transition-colors">
      <div className="flex items-start justify-between gap-2">
        {/* min-w-0 es necesario para que este bloque SI pueda achicarse y
            dejar que el texto haga wrap, sin esto, un label largo empuja
            la burbuja de estado fuera de la tarjeta en vez de envolver. */}
        <div className="min-w-0 flex-1">
          <p className="font-medium text-text">
            {ticket.equipment?.label ?? "Equipo eliminado"}
            <span className="ml-2 text-sm font-normal text-text-muted">
              {ticket.equipment?.type}
            </span>
          </p>
          <p className="text-sm text-text-muted">
            Piso: {ticket.equipment?.floors?.name ?? "—"}
          </p>
        </div>
        <span
          className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${STATUS_BADGE_CLASSES[ticket.status]}`}
        >
          {STATUS_LABELS[ticket.status]}
        </span>
      </div>

      <div className="text-sm text-text">
        <span className="font-medium">{ticket.problem_type}</span>
        {ticket.description && <p className="mt-1 text-text-muted">{ticket.description}</p>}
      </div>

      <div className="flex flex-col gap-1.5 border-t border-border pt-3 text-xs text-text-subtle">
        <span>Reportado por {ticket.reporter?.full_name ?? ticket.reporter?.email ?? "—"}</span>
        <span>Recibido: {formatDate(ticket.created_at)}</span>
        {ticket.resolved_at && <span>Resuelto: {formatDate(ticket.resolved_at)}</span>}
        {ticket.assignee && (
          <span>Asignado a {ticket.assignee.full_name ?? ticket.assignee.email}</span>
        )}
      </div>

      {ticket.status === "pendiente" && (
        <form action={takeTicketWithId}>
          <button
            type="submit"
            className="h-9 rounded-lg bg-primary px-3 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary-hover"
          >
            Tomar
          </button>
        </form>
      )}

      {ticket.status === "en_revision" && (
        <ResolveTicketDialog ticketId={ticket.id} spareParts={spareParts} />
      )}

      {ticket.status === "resuelto" && (
        <div className="mt-auto flex items-center justify-between text-xs">
          <span className="font-medium text-primary">Ver detalle</span>
          {ticket.used_parts.length > 0 && (
            <span className="text-text-subtle">
              {ticket.used_parts.length}{" "}
              {ticket.used_parts.length === 1 ? "repuesto usado" : "repuestos usados"}
            </span>
          )}
        </div>
      )}
    </div>
  );

  // Solo los resueltos son clickeables: los otros estados ya tienen botones dentro.
  return ticket.status === "resuelto" ? (
    <TicketDetailDialog ticket={ticket}>{card}</TicketDetailDialog>
  ) : (
    card
  );
}
