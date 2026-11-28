"use server";

import type { ActionState } from "@/lib/form";
import { getT } from "@/lib/i18n/server";
import { requireUser } from "@/lib/session";

async function unavailable(): Promise<ActionState> {
  await requireUser();
  const { t } = await getT();
  return { error: t.network.removed };
}

export async function sendConnectionRequest() {
  return unavailable();
}

export async function respondToRequest() {
  return unavailable();
}

export async function removeConnection() {
  return unavailable();
}
