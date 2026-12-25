import { createHash } from "node:crypto";
import { buildDataset, ROLE } from "./dataset";

type Mark = { resume: string; criterion: string; supported: boolean | null };
export type Packet = { datasetHash: string; role: typeof ROLE; resumes: { id: string; text: string }[]; marks: Mark[] };

/** Packets deliberately omit designed labels, existing human marks and model output. */
export function blankPacket(): Packet {
  const resumes = buildDataset().map(({ id, text }) => ({ id, text }));
  const datasetHash = createHash("sha256").update(JSON.stringify({ role: ROLE, resumes })).digest("hex");
  return {
    datasetHash,
    role: ROLE,
    resumes,
    marks: resumes.flatMap((resume) => ROLE.criteria.map((criterion) => ({ resume: resume.id, criterion: criterion.id, supported: null }))),
  };
}

/** Require complete, unique marks for the exact current dataset before combining reviewers. */
export function mergePackets(a: Packet, b: Packet) {
  const expected = blankPacket();
  const keys = expected.marks.map((mark) => `${mark.resume}:${mark.criterion}`);
  const read = (packet: Packet) => {
    if (!packet || packet.datasetHash !== expected.datasetHash || JSON.stringify(packet.role) !== JSON.stringify(expected.role) || JSON.stringify(packet.resumes) !== JSON.stringify(expected.resumes)) throw new Error("Packet does not match the current dataset and role");
    if (!Array.isArray(packet.marks) || packet.marks.length !== keys.length) throw new Error("Packet must contain every mark exactly once");
    const values = new Map<string, boolean>();
    for (const mark of packet.marks) {
      const key = `${mark.resume}:${mark.criterion}`;
      if (!keys.includes(key) || values.has(key) || typeof mark.supported !== "boolean") throw new Error(`Invalid, duplicate or incomplete mark: ${key}`);
      values.set(key, mark.supported);
    }
    return values;
  };
  const first = read(a), second = read(b);
  return expected.marks.map((mark) => ({ resume: mark.resume, criterion: mark.criterion, markerA: first.get(`${mark.resume}:${mark.criterion}`)!, markerB: second.get(`${mark.resume}:${mark.criterion}`)! }));
}
