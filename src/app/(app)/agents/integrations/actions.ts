"use server";
import { demoLock } from "@/lib/demo-site";

import { revalidatePath } from "next/cache";
import { Forbidden } from "@/server/guard";
import { ApiKeyError, createApiKey, revokeApiKey } from "@/server/agents/api-keys";
import { createWebhook, disableWebhook, WebhookError } from "@/server/agents/webhooks";

export type IntegrationState = { error?: string; key?: string };

function message(error: unknown, fallback: string) {
  if (error instanceof ApiKeyError || error instanceof WebhookError) return error.message;
  if (error instanceof Forbidden) return "You do not have access to manage integrations.";
  return fallback;
}

export async function createApiKeyAction(_state: IntegrationState, form: FormData): Promise<IntegrationState> {
  { const locked = demoLock(); if (locked) return { error: locked } as never; }
  try {
    const key = await createApiKey({ name: form.get("name"), scopes: form.getAll("scopes") });
    revalidatePath("/agents/integrations");
    return { key };
  } catch (error) {
    return { error: message(error, "Could not create the API key. Try again.") };
  }
}

export async function revokeApiKeyAction(keyId: string): Promise<IntegrationState> {
  try {
    await revokeApiKey(keyId);
    revalidatePath("/agents/integrations");
    return {};
  } catch (error) {
    return { error: message(error, "Could not revoke the API key. Try again.") };
  }
}

export async function createWebhookAction(_state: IntegrationState, form: FormData): Promise<IntegrationState> {
  { const locked = demoLock(); if (locked) return { error: locked } as never; }
  try {
    const key = await createWebhook({ url: form.get("url"), verbs: form.getAll("verbs") });
    revalidatePath("/agents/integrations");
    return { key };
  } catch (error) {
    return { error: message(error, "Could not create the webhook. Try again.") };
  }
}

export async function disableWebhookAction(id: string): Promise<IntegrationState> {
  try {
    await disableWebhook(id);
    revalidatePath("/agents/integrations");
    return {};
  } catch (error) {
    return { error: message(error, "Could not disable the webhook. Try again.") };
  }
}
