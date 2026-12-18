-- DNS checks were removed; the company only keeps its email domain.
ALTER TABLE "Organisation" DROP COLUMN IF EXISTS "dnsServer";
