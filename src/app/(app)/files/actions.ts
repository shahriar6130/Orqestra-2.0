"use server";
import { revalidatePath } from "next/cache";
import { removeSharedFile } from "@/server/file-share";

export async function removeFileAction(id: string): Promise<void> {
  await removeSharedFile(id);
  revalidatePath("/files");
}
