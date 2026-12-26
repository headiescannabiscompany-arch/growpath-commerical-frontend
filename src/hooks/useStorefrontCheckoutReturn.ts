import { useEffect, useMemo, useState } from "react";
import { getLatestProductCheckoutStatus } from "@/api/products";

const unavailable =
  "We couldn't verify your latest checkout. Check your orders before paying again.";

function describeCheckout(status: Awaited<ReturnType<typeof getLatestProductCheckoutStatus>>, id: string) {
  // Older servers ignore the view parameter and return an order from history.
  if (status?.view !== "latest_checkout" || status.productId !== id) return unavailable;
  switch (status.paymentStatus) {
    case "paid":
      return status.fulfillmentStatus === "fulfilled"
        ? "Your latest checkout for this product is paid and fulfilled."
        : "Your latest checkout for this product is paid. Check your order for fulfillment details.";
    case "pending":
      return "Your latest checkout for this product is pending. Wait for confirmation before paying again.";
    case "failed":
      return "Your latest checkout attempt for this product didn't complete. Check your orders before paying again.";
    case "expired":
      return "Your latest checkout for this product expired.";
    case "disputed":
      return "The payment for your latest checkout is disputed.";
    case "refunded":
      return "The payment for your latest checkout was refunded.";
    default:
      return unavailable;
  }
}

export function useStorefrontCheckoutReturn(
  readScope: { isAuthed?: boolean },
  hydrating: boolean | undefined,
  result: string,
  productId: string
) {
  const scope = useMemo(
    () => ({ readScope, hydrating, result, productId }),
    [readScope, hydrating, result, productId]
  );
  const [notice, setNotice] = useState<{ scope: typeof scope; text: string } | null>(null);
  useEffect(() => {
    if (!scope.productId || scope.result !== "success" || scope.hydrating ||
        !scope.readScope.isAuthed) return;
    let active = true;
    void getLatestProductCheckoutStatus(scope.productId)
      .then((status) => {
        if (active) setNotice({ scope, text: describeCheckout(status, scope.productId) });
      })
      .catch(() => {
        if (active) setNotice({ scope, text: unavailable });
      });
    return () => {
      active = false;
    };
  }, [scope]);

  if (!productId) return "";
  if (result === "canceled") return "Checkout canceled. No new payment was confirmed.";
  if (result !== "success" || hydrating) return "";
  if (!readScope.isAuthed) return "Sign in to check your latest checkout for this product.";
  return notice?.scope === scope ? notice.text : "Checking your latest checkout for this product…";
}
