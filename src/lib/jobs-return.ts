import { safeLocalPath } from "@/lib/demo-site";

/** Where a visitor may be sent back to after signing in: the jobs site or their interview. Anything else goes to their applications. */
export const jobsReturn = (to: string | null | undefined): string => safeLocalPath(to ?? null, ["/jobs", "/interview"]) ?? "/jobs/me";
