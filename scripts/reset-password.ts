// Issue #10: last-resort recovery for a local installation without an email service, e.g. the only
// Super Admin forgot their password. Run on the computer that runs Orqestra (it needs the database):
//   npm run reset-password -- owner@company.com
// It prints a one-time reset link (the same kind an admin can send) and records the request.
import { createLoginToken, LoginTokenUnavailable, TOKEN_HOURS } from "../src/server/auth-tokens";
import { dbForWorkspace } from "../src/server/db";
import { emit } from "../src/server/events";

async function main() {
  const email = (process.argv[2] ?? "").trim().toLowerCase();
  if (!email) throw new Error("Usage: npm run reset-password -- you@company.com");
  const user = await dbForWorkspace("real").user.findUnique({ where: { email }, select: { id: true } });
  if (!user) throw new Error(`No account uses ${email}.`);
  try {
    const { link } = await createLoginToken("RESET", user.id);
    await emit(null, "user.reset_requested", "User", user.id, { via: "cli" });
    console.log(`One-time reset link for ${email} (expires in ${TOKEN_HOURS.RESET} hours):\n${link}`);
  } catch (error) {
    if (error instanceof LoginTokenUnavailable) throw new Error("That account is not active, so it cannot be reset. Activate it with its invite link first.");
    throw error;
  }
}

main().then(() => process.exit(0), (error) => { console.error(error instanceof Error ? error.message : error); process.exit(1); });
