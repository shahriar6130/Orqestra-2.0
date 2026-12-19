// Run by the Vercel build when DEMO_SITE=1: fills an empty database with the sample company.
import { createClient } from "../src/server/db";
import { ensureDemoSite } from "../src/server/demo/site";

async function main() {
  const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  const client = createClient(url);
  try { console.log(`Demo site data: ${await ensureDemoSite(client)}`); } finally { await client.$disconnect(); }
}

main().catch((e) => { console.error(e); process.exit(1); });
