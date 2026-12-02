import { NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth/server";
import {
  getAppBaseUrl,
  getPolarClient,
  getPolarProductId,
} from "@/lib/billing/polar";
import { hasActivePaidSubscription } from "@/lib/billing/subscription-service";

async function createCheckoutForAuthenticatedUser() {
  const user = await getAuthenticatedUser();
  if (!user) {
    return { status: "unauthenticated" as const };
  }

  const alreadyPaid = await hasActivePaidSubscription(user.id);
  if (alreadyPaid) {
    return { status: "already_paid" as const };
  }

  const polar = getPolarClient();
  const productId = getPolarProductId();
  const appUrl = getAppBaseUrl();

  const checkout = await polar.checkouts.create({
    products: [productId],
    external_customer_id: user.id,
    customer_email: user.email,
    customer_name: user.name ?? undefined,
    success_url: `${appUrl}/app?checkout_id={CHECKOUT_ID}`,
    return_url: `${appUrl}/pricing`,
    metadata: {
      stakUserId: user.id,
    },
  });

  if (!checkout?.url) {
    return { status: "no_url" as const };
  }

  return {
    status: "created" as const,
    url: checkout.url,
    checkoutId: checkout.id,
  };
}

export async function POST() {
  try {
    const result = await createCheckoutForAuthenticatedUser();

    if (result.status === "unauthenticated") {
      return NextResponse.json(
        { error: "Please sign in before subscribing.", redirectTo: "/auth/sign-in" },
        { status: 401 }
      );
    }

    if (result.status === "already_paid") {
      return NextResponse.json({
        alreadySubscribed: true,
        url: "/app",
      });
    }

    if (result.status === "no_url") {
      return NextResponse.json(
        { error: "Polar did not return a checkout URL. Please try again." },
        { status: 502 }
      );
    }

    return NextResponse.json({
      url: result.url,
      checkoutId: result.checkoutId,
    });
  } catch (err) {
    console.error("POST /api/polar/checkout error:", err);
    return NextResponse.json(
      { error: "Unable to start Polar checkout. Please try again." },
      { status: 500 }
    );
  }
}

export async function GET() {
  const appUrl = getAppBaseUrl();
  try {
    const result = await createCheckoutForAuthenticatedUser();

    if (result.status === "unauthenticated") {
      return NextResponse.redirect(`${appUrl}/auth/sign-up?redirectTo=%2Fpricing`, 303);
    }

    if (result.status === "already_paid") {
      return NextResponse.redirect(`${appUrl}/app`, 303);
    }

    if (result.status === "no_url") {
      return NextResponse.redirect(`${appUrl}/pricing`, 303);
    }

    return NextResponse.redirect(result.url, 303);
  } catch (err) {
    console.error("GET /api/polar/checkout error:", err);
    return NextResponse.redirect(`${appUrl}/pricing`, 303);
  }
}
