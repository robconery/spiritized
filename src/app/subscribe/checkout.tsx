"use client";

import { EmbeddedCheckout, EmbeddedCheckoutProvider } from "@stripe/react-stripe-js";
import { loadStripe, type Stripe } from "@stripe/stripe-js";
import { useCallback, useMemo } from "react";

let stripe: Promise<Stripe | null> | null = null;

/** Stripe's own checkout, inside the page. Card details go straight to Stripe, never through Proofline. */
export function TrialCheckout({ publishableKey, planId, start }: { publishableKey: string; planId: string; start: (planId: string) => Promise<string> }) {
  const stripePromise = useMemo(() => (stripe ??= loadStripe(publishableKey)), [publishableKey]);
  const fetchClientSecret = useCallback(() => start(planId), [start, planId]);
  return (
    <div id="checkout" className="min-h-[560px] overflow-hidden rounded-[18px] bg-white shadow-lift">
      <EmbeddedCheckoutProvider key={planId} stripe={stripePromise} options={{ fetchClientSecret }}>
        <EmbeddedCheckout />
      </EmbeddedCheckoutProvider>
    </div>
  );
}
