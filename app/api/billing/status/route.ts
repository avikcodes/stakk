import { NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth/server";
import {
  getUserSubscription,
  hasActivePaidSubscription,
} from "@/lib/billing/subscription-service";

export async function GET() {
  try {
    const user = await getAuthenticatedUser();
    if (!user) {
      return NextResponse.json({
        authenticated: false,
        isPaid: false,
        status: null,
      });
    }

    const [isPaid, sub] = await Promise.all([
      hasActivePaidSubscription(user.id),
      getUserSubscription(user.id),
    ]);

    return NextResponse.json({
      authenticated: true,
      isPaid,
      status: sub?.status ?? null,
      cancelAtPeriodEnd: sub?.cancelAtPeriodEnd ?? false,
      currentPeriodEnd: sub?.currentPeriodEnd ?? null,
    });
  } catch (err) {
    console.error("GET /api/billing/status error:", err);
    return NextResponse.json(
      { error: "Failed to check billing status" },
      { status: 500 }
    );
  }
}
