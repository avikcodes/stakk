import { NextRequest, NextResponse } from "next/server";
import { webhooks } from "@polar-sh/sdk/2026-10";
import { getPolarWebhookSecret } from "@/lib/billing/polar";
import {
  computeIsPaidFromStatus,
  isWebhookAlreadyProcessed,
  parseDateSafe,
  recordProcessedWebhook,
  resolveStakUserId,
  upsertUserSubscription,
} from "@/lib/billing/subscription-service";

interface PolarCustomerLike {
  id?: string | null;
  external_id?: string | null;
  email?: string | null;
}

interface PolarSubscriptionLike {
  id?: string | null;
  status?: string | null;
  customer_id?: string | null;
  product_id?: string | null;
  cancel_at_period_end?: boolean | null;
  current_period_start?: string | Date | null;
  current_period_end?: string | Date | null;
  canceled_at?: string | Date | null;
  ended_at?: string | Date | null;
  customer?: PolarCustomerLike | null;
  metadata?: Record<string, unknown> | null;
}

interface PolarOrderLike {
  id?: string | null;
  status?: string | null;
  paid?: boolean | null;
  customer_id?: string | null;
  product_id?: string | null;
  subscription_id?: string | null;
  customer?: PolarCustomerLike | null;
  metadata?: Record<string, unknown> | null;
}

async function handleSubscriptionEvent(
  eventType: string,
  sub: PolarSubscriptionLike,
  overrideStatus?: string,
  forcePaid?: boolean
) {
  const metadataUserId =
    typeof sub.metadata?.stakUserId === "string" ? sub.metadata.stakUserId : null;

  const userId = await resolveStakUserId({
    externalCustomerId: sub.customer?.external_id,
    metadataUserId,
    polarSubscriptionId: sub.id,
    polarCustomerId: sub.customer_id || sub.customer?.id,
    email: sub.customer?.email,
  });

  if (!userId) {
    console.warn(
      `Polar webhook ${eventType}: unable to map subscription ${sub.id} to a Stak userId`
    );
    return;
  }

  const status = (overrideStatus || sub.status || "incomplete").toLowerCase();
  const currentPeriodStart = parseDateSafe(sub.current_period_start);
  const currentPeriodEnd = parseDateSafe(sub.current_period_end);
  const canceledAt = parseDateSafe(sub.canceled_at);
  const endedAt = parseDateSafe(sub.ended_at);

  const isPaid =
    typeof forcePaid === "boolean"
      ? forcePaid
      : computeIsPaidFromStatus({
          status,
          endedAt,
          currentPeriodEnd,
        });

  await upsertUserSubscription({
    userId,
    email: sub.customer?.email ?? null,
    polarCustomerId: sub.customer_id || sub.customer?.id || null,
    polarSubscriptionId: sub.id ?? null,
    polarProductId: sub.product_id ?? null,
    status,
    isPaid,
    cancelAtPeriodEnd: Boolean(sub.cancel_at_period_end),
    currentPeriodStart,
    currentPeriodEnd,
    canceledAt,
    endedAt,
  });
}

async function handleOrderEvent(
  eventType: "order.paid" | "order.refunded",
  order: PolarOrderLike
) {
  const metadataUserId =
    typeof order.metadata?.stakUserId === "string"
      ? order.metadata.stakUserId
      : null;

  const userId = await resolveStakUserId({
    externalCustomerId: order.customer?.external_id,
    metadataUserId,
    polarSubscriptionId: order.subscription_id,
    polarCustomerId: order.customer_id || order.customer?.id,
    email: order.customer?.email,
  });

  if (!userId) {
    console.warn(
      `Polar webhook ${eventType}: unable to map order ${order.id} to a Stak userId`
    );
    return;
  }

  if (eventType === "order.paid") {
    await upsertUserSubscription({
      userId,
      email: order.customer?.email ?? null,
      polarCustomerId: order.customer_id || order.customer?.id || null,
      polarSubscriptionId: order.subscription_id ?? null,
      polarProductId: order.product_id ?? null,
      polarOrderId: order.id ?? null,
      status: "active",
      isPaid: true,
    });
  } else {
    await upsertUserSubscription({
      userId,
      email: order.customer?.email ?? null,
      polarCustomerId: order.customer_id || order.customer?.id || null,
      polarSubscriptionId: order.subscription_id ?? null,
      polarProductId: order.product_id ?? null,
      polarOrderId: order.id ?? null,
      status: "refunded",
      isPaid: false,
      endedAt: new Date(),
    });
  }
}

export async function POST(request: NextRequest) {
  const requestBody = await request.text();
  const webhookId = request.headers.get("webhook-id") ?? "";
  const webhookHeaders = {
    "webhook-id": webhookId,
    "webhook-timestamp": request.headers.get("webhook-timestamp") ?? "",
    "webhook-signature": request.headers.get("webhook-signature") ?? "",
  };

  let webhookSecret: string;
  try {
    webhookSecret = getPolarWebhookSecret();
  } catch (err) {
    console.error("Polar webhook misconfigured:", err);
    return NextResponse.json(
      { received: false, error: "Webhook secret not configured" },
      { status: 500 }
    );
  }

  let payload: webhooks.WebhookPayload;
  try {
    payload = await webhooks.validateEvent(
      requestBody,
      webhookHeaders,
      webhookSecret
    );
  } catch (error) {
    if (error instanceof webhooks.PolarWebhookVerificationError) {
      return NextResponse.json({ received: false }, { status: 403 });
    }
    if (error instanceof webhooks.PolarWebhookUnknownTypeError) {
      return NextResponse.json(
        { received: error.eventType !== null },
        { status: error.eventType !== null ? 200 : 400 }
      );
    }
    if (error instanceof webhooks.PolarWebhookError) {
      return NextResponse.json({ received: false }, { status: 400 });
    }
    console.error("Unexpected Polar webhook validation error:", error);
    return NextResponse.json({ received: false }, { status: 500 });
  }

  // Idempotency check: prevent duplicate webhook deliveries from creating duplicate state
  if (webhookId && (await isWebhookAlreadyProcessed(webhookId))) {
    return NextResponse.json({ received: true, duplicate: true });
  }

  try {
    const eventType = payload.type;
    const data = payload.data as unknown;

    switch (eventType) {
      case "order.paid":
        await handleOrderEvent("order.paid", data as PolarOrderLike);
        break;
      case "order.refunded":
        await handleOrderEvent("order.refunded", data as PolarOrderLike);
        break;
      case "subscription.created":
        await handleSubscriptionEvent(eventType, data as PolarSubscriptionLike);
        break;
      case "subscription.active":
        await handleSubscriptionEvent(
          eventType,
          data as PolarSubscriptionLike,
          "active",
          true
        );
        break;
      case "subscription.updated":
        await handleSubscriptionEvent(eventType, data as PolarSubscriptionLike);
        break;
      case "subscription.cycled":
        await handleSubscriptionEvent(
          eventType,
          data as PolarSubscriptionLike,
          "active",
          true
        );
        break;
      case "subscription.canceled":
        await handleSubscriptionEvent(
          eventType,
          data as PolarSubscriptionLike,
          "canceled"
        );
        break;
      case "subscription.uncanceled":
        await handleSubscriptionEvent(
          eventType,
          data as PolarSubscriptionLike,
          "active",
          true
        );
        break;
      case "subscription.past_due":
        await handleSubscriptionEvent(
          eventType,
          data as PolarSubscriptionLike,
          "past_due",
          false
        );
        break;
      case "subscription.paused":
        await handleSubscriptionEvent(
          eventType,
          data as PolarSubscriptionLike,
          "paused",
          false
        );
        break;
      case "subscription.resumed":
        await handleSubscriptionEvent(
          eventType,
          data as PolarSubscriptionLike,
          "active",
          true
        );
        break;
      case "subscription.revoked":
        await handleSubscriptionEvent(
          eventType,
          data as PolarSubscriptionLike,
          "revoked",
          false
        );
        break;
      default:
        break;
    }

    if (webhookId) {
      await recordProcessedWebhook(webhookId, eventType);
    }

    return NextResponse.json({ received: true });
  } catch (err) {
    console.error("Error processing Polar webhook event:", err);
    return NextResponse.json(
      { received: false, error: "Webhook processing failed" },
      { status: 500 }
    );
  }
}
