import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/lib/get-current-profile";
import { CreateUserForm } from "./create-user-form";
import { JoinCodeCard } from "./join-code-card";
import { MembersList } from "./members-list";

export const metadata: Metadata = {
  title: "Usuarios · SIGHE",
};

export default async function AdminUsuariosPage() {
  const profile = await getCurrentProfile();
  const supabase = await createClient();
  const [{ data: company }, { data: profiles }, { data: openTickets }] = await Promise.all([
    supabase.from("companies").select("join_code").eq("id", profile!.company_id!).single(),
    supabase
      .from("profiles")
      .select("id, full_name, email, role")
      .eq("company_id", profile!.company_id!)
      .is("deleted_at", null)
      .order("created_at"),
    supabase
      .from("repair_tickets")
      .select("assigned_to")
      .eq("company_id", profile!.company_id!)
      .eq("status", "en_revision")
      .not("assigned_to", "is", null),
  ]);

  const members = (profiles ?? []).map((member) => ({
    ...member,
    openTicketCount: (openTickets ?? []).filter((t) => t.assigned_to === member.id).length,
  }));

  return (
    <div className="flex flex-1 flex-col items-center px-4 py-8">
      <div className="w-full max-w-xl">
        <JoinCodeCard initialJoinCode={company?.join_code ?? ""} />
        <MembersList members={members}currentUserId={profile!.id} />

        <div className="mb-6">
          <h1 className="text-lg font-semibold text-text">Crear usuario con el rol de técnico</h1>
          <p className="text-sm text-text-muted">
            Se crea la cuenta con una contraseña temporal que deberá cambiarse en el primer
            inicio de sesión.
          </p>
        </div>
        <CreateUserForm />
      </div>
    </div>
  );
}
