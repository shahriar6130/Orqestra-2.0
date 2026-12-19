"use server";
import { demoLock } from "@/lib/demo-site";
// Super Admin sets up the FTP server from Settings. Saving needs the person's password again;
// the FTP password is stored server-side and never sent back.
import { revalidatePath } from "next/cache";
import { rolesFor } from "@/lib/roles";
import { confirmPassword } from "@/server/confirm-password";
import { emit } from "@/server/events";
import { Forbidden, requireRole } from "@/server/guard";
import { checkFtpServer, uploadToFtp } from "@/server/ftp";
import { readFtpSettings, saveFtpSettings } from "@/server/ftp-settings";
import { exportEmployeesCsv } from "@/server/hr/transfer";

export type FtpFormState = { error?: string; ok?: string };

export async function saveFtpAction(_prev: FtpFormState, form: FormData): Promise<FtpFormState> {
  { const locked = demoLock(); if (locked) return { error: locked } as never; }
  try {
    const actor = await requireRole(...rolesFor("data.manage"));
    const check = await confirmPassword(form.get("password"));
    if (!check.ok) return { error: check.error };
    const old = readFtpSettings();
    const user = String(form.get("user") ?? "").trim() || undefined;
    const typed = String(form.get("ftpPassword") ?? "");
    const secure = ["explicit", "implicit"].includes(String(form.get("secure"))) ? (String(form.get("secure")) as "explicit" | "implicit") : "no";
    await saveFtpSettings({
      host: String(form.get("host") ?? ""), port: Number(form.get("port")), user,
      pass: user ? (typed || old?.pass) : undefined, folder: String(form.get("folder") ?? "/") || "/", secure,
    });
    await emit(actor.id, "settings.updated", "Settings", "ftp", { ftp: true });
    revalidatePath("/settings");
    return { ok: "FTP server saved. Use Test connection to check it." };
  } catch (error) {
    if (error instanceof Forbidden) return { error: "Only a Super Admin can change FTP settings." };
    if (error instanceof Error && error.name === "ZodError") return { error: "Check the host, port and folder." };
    throw error;
  }
}

export async function testFtpAction(): Promise<FtpFormState> {
  { const locked = demoLock(); if (locked) return { error: locked } as never; }
  try { await requireRole(...rolesFor("data.manage")); } catch { return { error: "Only a Super Admin can test FTP." }; }
  const r = await checkFtpServer();
  return r.ok ? { ok: r.detail } : { error: r.detail };
}

export async function uploadEmployeesAction(): Promise<FtpFormState> {
  { const locked = demoLock(); if (locked) return { error: locked } as never; }
  try { await requireRole(...rolesFor("data.manage")); } catch { return { error: "Only a Super Admin can upload exports." }; }
  const { csv } = await exportEmployeesCsv();
  const r = await uploadToFtp(`orqestra-employees-${new Date().toISOString().slice(0, 10)}.csv`, `\uFEFF${csv}`);
  return r.ok ? { ok: r.detail } : { error: r.detail };
}
