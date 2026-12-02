-- Non-destructive migration for Polar billing subscriptions & webhook idempotency
CREATE TABLE IF NOT EXISTS "user_subscriptions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" text NOT NULL UNIQUE,
  "email" text,
  "polar_customer_id" text,
  "polar_subscription_id" text UNIQUE,
  "polar_product_id" text,
  "polar_order_id" text,
  "status" text DEFAULT 'incomplete' NOT NULL,
  "is_paid" boolean DEFAULT false NOT NULL,
  "cancel_at_period_end" boolean DEFAULT false NOT NULL,
  "current_period_start" timestamp with time zone,
  "current_period_end" timestamp with time zone,
  "canceled_at" timestamp with time zone,
  "ended_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "polar_webhook_events" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "webhook_id" text NOT NULL UNIQUE,
  "event_type" text NOT NULL,
  "processed_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_user_subscriptions_polar_customer_id"
  ON "user_subscriptions" ("polar_customer_id");
CREATE INDEX IF NOT EXISTS "idx_user_subscriptions_email"
  ON "user_subscriptions" ("email");
