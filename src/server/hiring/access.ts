import { redirect } from "next/navigation";
import { homeForRole } from "@/lib/roles";
import { getSignedInUser } from "@/server/current-user";
import { Forbidden } from "@/server/guard";
import { staffEntry } from "@/lib/site-hosts";

/** For pages: a Forbidden error from a server function sends the visitor to the dashboard. */
export async function orRedirect<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof Forbidden) {
      const user = await getSignedInUser();
      redirect(user ? homeForRole(user.role) : staffEntry());
    }
    throw e;
  }
}
