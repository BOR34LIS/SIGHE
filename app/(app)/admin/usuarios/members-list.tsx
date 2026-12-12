"use client";

import { useState, useTransition } from "react";
import { deleteMember, updateMemberRole, type MemberActionResult } from "./actions";

export type Member = {
  id: string;
  full_name: string | null;
  email: string;
  role: string;
  openTicketCount: number;
};

const ROLE_OPTIONS = [
  { value: "usuario", label: "Usuario" },
  { value: "tecnico", label: "Técnico" },
  { value: "admin", label: "Administrador" },
];

function MemberRow({ member, isSelf }: { member: Member; isSelf: boolean }) {
  const [error, setError] = useState<string | null>(null);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const name = member.full_name ?? member.email;
  // Roles fuera de la lista (ej. super_admin) y la propia cuenta no se pueden tocar.
  const locked = isSelf || !ROLE_OPTIONS.some((option) => option.value === member.role);

  function run(action: () => Promise<MemberActionResult>) {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (result.error) setError(result.error);
    });
  }

  return (
    <li className="flex flex-col gap-2 py-3">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium text-text">
            {name}
            {isSelf && <span className="text-text-muted"> (tú)</span>}
          </p>
          {member.full_name && <p className="truncate text-sm text-text-muted">{member.email}</p>}
        </div>

        {locked ? (
          <span className="text-sm text-text-muted">
            {ROLE_OPTIONS.find((option) => option.value === member.role)?.label ?? member.role}
          </span>
        ) : (
          <>
            <select
              aria-label={`Rol de ${name}`}
              value={member.role}
              disabled={isPending}
              onChange={(event) => {
                const role = event.target.value;
                run(() => updateMemberRole(member.id, role));
              }}
              className="h-9 rounded-lg border border-border bg-surface px-2 text-sm text-text disabled:opacity-60"
            >
              {ROLE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={isPending}
              onClick={() => setIsConfirmOpen(true)}
              className="h-9 rounded-lg border border-border px-3 text-sm font-medium text-danger transition-colors hover:bg-surface-muted disabled:opacity-60"
            >
              Eliminar
            </button>
          </>
        )}
      </div>

      {error && (
        <p className="text-sm text-danger" role="alert">
          {error}
        </p>
      )}

      {isConfirmOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby={`delete-title-${member.id}`}
        >
          <div className="flex w-full max-w-md flex-col gap-4 rounded-2xl border border-border bg-surface p-6">
            <h2 id={`delete-title-${member.id}`} className="font-semibold text-text">
              Eliminar cuenta
            </h2>
            <p className="text-sm text-text-muted">
              ¿Eliminar la cuenta de <span className="font-medium text-text">{name}</span>? Ya no
              podrá iniciar sesión. Sus reportes y los tickets que resolvió se conservan con su
              nombre.
            </p>

            {member.openTicketCount > 0 && (
              <div className="rounded-lg border border-danger p-3 text-sm text-danger" role="alert">
                <p className="font-semibold">Atención: aún tiene tickets asociados</p>
                <p>
                  {member.openTicketCount === 1
                    ? "Tiene 1 ticket en revisión asignado."
                    : `Tiene ${member.openTicketCount} tickets en revisión asignados.`}{" "}
                  Seguirán a su nombre y otro técnico tendrá que resolverlos.
                </p>
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsConfirmOpen(false)}
                disabled={isPending}
                className="h-10 rounded-lg border border-border px-4 text-sm font-medium text-text transition-colors hover:bg-surface-muted disabled:opacity-60"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsConfirmOpen(false);
                  run(() => deleteMember(member.id));
                }}
                disabled={isPending}
                className="h-10 rounded-lg bg-danger px-4 text-sm font-medium text-primary-foreground transition-colors hover:opacity-90 disabled:opacity-60"
              >
                Eliminar cuenta
              </button>
            </div>
          </div>
        </div>
      )}
    </li>
  );
}

export function MembersList({ members, currentUserId }: { members: Member[]; currentUserId: string }) {
  return (
    <div className="mb-6 rounded-2xl border border-border bg-surface p-4">
      <h2 className="font-semibold text-text">Usuarios de la empresa ({members.length})</h2>
      <ul className="divide-y divide-border">
        {members.map((member) => (
          <MemberRow key={member.id} member={member} isSelf={member.id === currentUserId} />
        ))}
      </ul>
    </div>
  );
}
