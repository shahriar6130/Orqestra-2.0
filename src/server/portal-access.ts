import { redirect } from "next/navigation";
import { ADMIN_ROLES, type RoleName } from "@/lib/roles";

/** Issue #51: Super Admin and HR Admin manage the company; they have no personal employee portal. */
export function keepAdminsOutOfPortal(role: RoleName): void {
  if ((ADMIN_ROLES as readonly string[]).includes(role)) redirect("/dashboard");
}
