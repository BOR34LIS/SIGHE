import type { SparePart } from "../inventario/types";
export type TicketStatus = "pendiente" | "en_revision" | "resuelto" | "cancelado";

// El tipo TicketRow representa una fila de ticket de reparacion, con sus campos principales y
//  relaciones a equipo, quien reportó y a quien está asignado el ticket.
export type TicketRow = {
  id: string;
  problem_type: string;
  description: string | null;
  status: TicketStatus;
  created_at: string;
  resolved_at: string | null;
  resolution_notes: string | null;
  equipment: {
    id: string;
    label: string;
    type: string;
    floors: { name: string } | null;
  } | null;
  reporter: { full_name: string | null; email: string } | null;
  assignee: { full_name: string | null; email: string } | null;
  used_parts: {
    id: string;
    quantity: number;
    created_at: string;
    spare_parts: { name: string; unit: string } | null;
    registered_by: { full_name: string | null; email: string } | null;
  }[];
};

// status labels y clases de badge para cada estado de ticket, para usarse en la UI.
// Se usan en ticket-card.tsx y en reportes/page.tsx.
export const STATUS_LABELS: Record<TicketStatus, string> = {
  pendiente: "Pendiente",
  en_revision: "En revisión",
  resuelto: "Resuelto",
  cancelado: "Cancelado",
};
// Clases de badge (Tailwind) para cada estado de ticket, para usarse en la UI.
export const STATUS_BADGE_CLASSES: Record<TicketStatus, string> = {
  pendiente: "bg-warning/15 text-warning",
  en_revision: "bg-primary/15 text-primary",
  resuelto: "bg-success/15 text-success",
  cancelado: "bg-text-subtle/15 text-text-subtle",
};
export function formatDate(iso: string) {
  return new Date(iso).toLocaleString("es-CL", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

// Datos mínimos de un repuesto para el selector del modal "¿Se usaron repuestos?".
export type SparePartOption = Pick<SparePart, "id" | "name" | "unit" | "stock">;
