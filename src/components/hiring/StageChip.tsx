import { StatusPill } from "@/components/ui/Status";
import { stageLabel } from "@/server/hiring/stages";

export function StageChip({ stage }: { stage: string }) {
  const tone = stage === "HIRED" ? "success" : stage === "REJECTED" ? "danger" : "neutral";
  return <StatusPill tone={tone}>{stageLabel(stage)}</StatusPill>;
}

export function JobStatusPill({ status }: { status: string }) {
  if (status === "OPEN") return <StatusPill tone="success">Open</StatusPill>;
  if (status === "CLOSED") return <StatusPill tone="danger">Closed</StatusPill>;
  return <StatusPill tone="neutral">Hidden</StatusPill>;
}
