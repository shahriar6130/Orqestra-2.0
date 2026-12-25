// Prints the messages saved in the local outbox (issues #54, #32), newest first.
// Use it when no email service is set up: sign-in and password-reset links end up here.
import { listOutbox } from "../src/server/mail-settings";

async function main() {
  const messages = await listOutbox(Number(process.argv[2]) || 10);
  if (!messages.length) console.log("The local outbox is empty.");
  for (const m of messages) {
    console.log(`\n── ${m.at}  to ${m.to}\n   ${m.subject}\n`);
    console.log(m.text.split("\n").map((l) => `   ${l}`).join("\n"));
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Could not read the local outbox.");
  process.exitCode = 1;
});
