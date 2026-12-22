import { cache } from "react";
import { primeSettings } from "@/server/blobstore";
import { readSessionAccount } from "@/server/session";

/** Once per request. The session check and the person's details are one database query. */
export const getSignedInUser = cache(async () => {
  const [found] = await Promise.all([readSessionAccount(), primeSettings()]); // settings that live in the database are read synchronously later in the request
  if (!found) return null;
  return { ...found.user, workspace: found.payload.ws };
});
