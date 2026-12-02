import { db } from "@/lib/db";
import {
  userSubscriptions,
  polarWebhookEvents,
  type UserSubscription,
} from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { getPolarClient } from "./polar";

export type SubscriptionStatus =
  | "active"
  | "trialing"
  | "past_due"
  | "paused"
  | "canceled"
  | "revoked"
  | "refunded"
  | "unpaid"
  | "incomplete";

export const PAID_STATUSES = new Set<string>(["active", "trialing"]);

export function computeIsPaidFromStatus(params: {
  status: string;
  endedAt?: Date | null;
  currentPeriodEnd?: Date | null;
}): boolean {
  const normalized = (params.status || "").toLowerCase();
  const now = Date.now();

  if (params.endedAt && params.endedAt.getTime() <= now) {
    return false;
  }

  if (PAID_STATUSES.has(normalized)) {
    return true;
  }

  // If canceled with period remaining (cancel_at_period_end) and not yet ended/revoked,
  // revoke access once period ends. Explicit revoked/refunded/past_due/paused remove access immediately.
  if (
    normalized === "canceled" &&
    params.currentPeriodEnd &&
    params.currentPeriodEnd.getTime() > now
  ) {
    return true;
  }

  return false;
}

export function parseDateSafe(val: unknown): Date | null {
  if (!val) return null;
  if (val instanceof Date) return Number.isNaN(val.getTime()) ? null : val;
  if (typeof val === "string" || typeof val === "number") {
    const d = new Date(val);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

/**
 * Fetches the canonical subscription record for a Neon Auth user ID from Neon PostgreSQL.
 */
export async function getUserSubscription(
  userId: string
): Promise<UserSubscription | null> {
  if (!db || !userId) return null;
  try {
    const rows = await db
      .select()
      .from(userSubscriptions)
      .where(eq(userSubscriptions.userId, userId));
    return rows[0] ?? null;
  } catch (err) {
    console.error("Failed to query user_subscriptions:", err);
    return null;
  }
}

/**
 * Server-side source of truth for whether a Neon Auth user has active paid access.
 */
export async function hasActivePaidSubscription(userId: string): Promise<boolean> {
  const sub = await getUserSubscription(userId);
  if (!sub) return false;
  if (!sub.isPaid) return false;

  return computeIsPaidFromStatus({
    status: sub.status,
    endedAt: sub.endedAt,
    currentPeriodEnd: sub.currentPeriodEnd,
  });
}

/**
 * Resolves the Stak userId from Polar webhook payload fields or existing DB records.
 */
export async function resolveStakUserId(hints: {
  externalCustomerId?: string | null;
  metadataUserId?: string | null;
  polarSubscriptionId?: string | null;
  polarCustomerId?: string | null;
  email?: string | null;
}): Promise<string | null> {
  if (hints.externalCustomerId?.trim()) {
    return hints.externalCustomerId.trim();
  }
  if (hints.metadataUserId?.trim()) {
    return hints.metadataUserId.trim();
  }

  if (!db) return null;

  if (hints.polarSubscriptionId) {
    const rows = await db
      .select()
      .from(userSubscriptions)
      .where(eq(userSubscriptions.polarSubscriptionId, hints.polarSubscriptionId));
    if (rows[0]?.userId) return rows[0].userId;
  }

  if (hints.polarCustomerId) {
    const rows = await db
      .select()
      .from(userSubscriptions)
      .where(eq(userSubscriptions.polarCustomerId, hints.polarCustomerId));
    if (rows[0]?.userId) return rows[0].userId;
  }

  if (hints.email) {
    const rows = await db
      .select()
      .from(userSubscriptions)
      .where(eq(userSubscriptions.email, hints.email.toLowerCase()));
    if (rows[0]?.userId) return rows[0].userId;
  }

  return null;
}

export interface UpsertSubscriptionInput {
  userId: string;
  email?: string | null;
  polarCustomerId?: string | null;
  polarSubscriptionId?: string | null;
  polarProductId?: string | null;
  polarOrderId?: string | null;
  status: string;
  isPaid: boolean;
  cancelAtPeriodEnd?: boolean;
  currentPeriodStart?: Date | null;
  currentPeriodEnd?: Date | null;
  canceledAt?: Date | null;
  endedAt?: Date | null;
}

/**
 * Idempotently creates or updates a user's subscription record in Neon PostgreSQL.
 */
export async function upsertUserSubscription(
  input: UpsertSubscriptionInput
): Promise<UserSubscription | null> {
  if (!db) {
    throw new Error("DATABASE_URL is not configured.");
  }

  const now = new Date();
  const normalizedEmail = input.email ? input.email.trim().toLowerCase() : null;

  const existing = await getUserSubscription(input.userId);

  if (existing) {
    const [updated] = await db
      .update(userSubscriptions)
      .set({
        email: normalizedEmail ?? existing.email,
        polarCustomerId: input.polarCustomerId ?? existing.polarCustomerId,
        polarSubscriptionId: input.polarSubscriptionId ?? existing.polarSubscriptionId,
        polarProductId: input.polarProductId ?? existing.polarProductId,
        polarOrderId: input.polarOrderId ?? existing.polarOrderId,
        status: input.status,
        isPaid: input.isPaid,
        cancelAtPeriodEnd: input.cancelAtPeriodEnd ?? existing.cancelAtPeriodEnd,
        currentPeriodStart: input.currentPeriodStart ?? existing.currentPeriodStart,
        currentPeriodEnd: input.currentPeriodEnd ?? existing.currentPeriodEnd,
        canceledAt: input.canceledAt !== undefined ? input.canceledAt : existing.canceledAt,
        endedAt: input.endedAt !== undefined ? input.endedAt : existing.endedAt,
        updatedAt: now,
      })
      .where(eq(userSubscriptions.userId, input.userId))
      .returning();
    return updated ?? null;
  }

  const [inserted] = await db
    .insert(userSubscriptions)
    .values({
      userId: input.userId,
      email: normalizedEmail,
      polarCustomerId: input.polarCustomerId ?? null,
      polarSubscriptionId: input.polarSubscriptionId ?? null,
      polarProductId: input.polarProductId ?? null,
      polarOrderId: input.polarOrderId ?? null,
      status: input.status,
      isPaid: input.isPaid,
      cancelAtPeriodEnd: input.cancelAtPeriodEnd ?? false,
      currentPeriodStart: input.currentPeriodStart ?? null,
      currentPeriodEnd: input.currentPeriodEnd ?? null,
      canceledAt: input.canceledAt ?? null,
      endedAt: input.endedAt ?? null,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: userSubscriptions.userId,
      set: {
        email: normalizedEmail,
        polarCustomerId: input.polarCustomerId ?? null,
        polarSubscriptionId: input.polarSubscriptionId ?? null,
        polarProductId: input.polarProductId ?? null,
        polarOrderId: input.polarOrderId ?? null,
        status: input.status,
        isPaid: input.isPaid,
        cancelAtPeriodEnd: input.cancelAtPeriodEnd ?? false,
        currentPeriodStart: input.currentPeriodStart ?? null,
        currentPeriodEnd: input.currentPeriodEnd ?? null,
        canceledAt: input.canceledAt ?? null,
        endedAt: input.endedAt ?? null,
        updatedAt: now,
      },
    })
    .returning();

  return inserted ?? null;
}

/**
 * Checks whether a Polar webhook delivery ID was already processed (idempotency guard).
 */
export async function isWebhookAlreadyProcessed(webhookId: string): Promise<boolean> {
  if (!db || !webhookId) return false;
  const existing = await db
    .select({ id: polarWebhookEvents.id })
    .from(polarWebhookEvents)
    .where(eq(polarWebhookEvents.webhookId, webhookId));
  return existing.length > 0;
}

/**
 * Records a processed Polar webhook delivery ID so duplicate deliveries are ignored.
 */
export async function recordProcessedWebhook(
  webhookId: string,
  eventType: string
): Promise<void> {
  if (!db || !webhookId) return;
  await db
    .insert(polarWebhookEvents)
    .values({
      webhookId,
      eventType,
    })
    .onConflictDoNothing({ target: polarWebhookEvents.webhookId });
}

/**
 * Verifies a Polar checkout session server-side after redirect to /billing/success
 * in case the user returns before the asynchronous Polar webhook arrives.
 */
export async function syncCheckoutForUser(
  checkoutId: string,
  user: { id: string; email: string }
): Promise<boolean> {
  if (!checkoutId) return false;

  try {
    const polar = getPolarClient();
    const checkout = await polar.checkouts.get(checkoutId);
    const externalId = checkout.external_customer_id ?? null;
    const metaUserId =
      typeof checkout.metadata?.stakUserId === "string"
        ? checkout.metadata.stakUserId
        : null;

    const belongsToUser =
      externalId === user.id ||
      metaUserId === user.id ||
      (checkout.customer_email &&
        checkout.customer_email.toLowerCase() === user.email.toLowerCase());

    if (!belongsToUser) {
      return false;
    }

    if (checkout.status === "succeeded" || checkout.status === "confirmed") {
      await upsertUserSubscription({
        userId: user.id,
        email: checkout.customer_email || user.email,
        polarCustomerId: checkout.customer_id ?? null,
        polarProductId: checkout.product_id ?? null,
        status: "active",
        isPaid: true,
      });
      return true;
    }

    return false;
  } catch (err) {
    console.error("Failed to verify Polar checkout status:", err);
    return false;
  }
}
