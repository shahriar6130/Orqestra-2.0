import { cache } from "react";
import { primeSettings } from "@/server/blobstore";
import { readSessionAccount } from "@/server/session";

/** Once per request. The session check and the person's details are one database query. */
export const getSignedInUser = cache(async () => {
  // Read the request cookie first: settings priming uses time and may write legacy settings,
  // so it must not run during Next.js prerendering alongside the suspended session read.
  const found = await readSessionAccount();
  await primeSettings(); // settings in the database are read synchronously later in the request
  if (!found) return null;
  return { ...found.user, workspace: found.payload.ws };
});
