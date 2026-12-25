// Prepare independent packets or merge completed packets into a new reviewable file.
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { blankPacket, mergePackets, type Packet } from "./marking";

const [action, ...args] = process.argv.slice(2);
try {
  if (action === "prepare" && args.length === 2) {
    if (resolve(args[0]) === resolve(args[1])) throw new Error("Choose distinct paths for each reviewer");
    const packet = JSON.stringify(blankPacket(), null, 2) + "\n";
    // Exclusive creation avoids overwriting any review already in progress.
    writeFileSync(args[0], packet, { flag: "wx" });
    try { writeFileSync(args[1], packet, { flag: "wx" }); }
    catch (error) { console.error(`First packet remains at ${args[0]}; remove or reuse it before retrying.`); throw error; }
    console.log("Created two independent blank reviewer packets.");
  } else if (action === "merge" && args.length === 3) {
    if (new Set(args.map((p) => resolve(p))).size !== 3) throw new Error("Use distinct input and output paths");
    const read = (file: string): Packet => JSON.parse(readFileSync(file, "utf8"));
    const merged = mergePackets(read(args[0]), read(args[1]));
    writeFileSync(args[2], JSON.stringify(merged, null, 2) + "\n", { flag: "wx" });
    console.log(`Wrote ${merged.length} complete paired marks for review.`);
  } else {
    throw new Error("Usage: marking-cli.ts prepare <reviewer-a.json> <reviewer-b.json> | merge <reviewer-a.json> <reviewer-b.json> <merged.json>");
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
