"use client";

import { EmbeddedCheckout, EmbeddedCheckoutProvider } from "@stripe/react-stripe-js";
import { loadStripe, type Stripe } from "@stripe/stripe-js";
import { useEffect, useMemo, useState } from "react";
import type { CheckoutStart } from "./actions";

let stripe: Promise<Stripe | null> | null = null;

/** Stripe's own checkout, inside the page. Card details go straight to Stripe, never through Proofline. */
export function TrialCheckout({ publishableKey, planId, start }: { publishableKey: string; planId: string; start: (planId: string) => Promise<CheckoutStart> }) {
  const stripePromise = useMemo(() => (stripe ??= loadStripe(publishableKey)), [publishableKey]);
  const [opened, setOpened] = useState<{ planId: string; result: CheckoutStart } | null>(null);

  useEffect(() => {
    let current = true;
    start(planId)
      .catch((): CheckoutStart => ({ ok: false, message: "The card form didn't open. Check your connection and try again. Nothing was charged." }))
      .then((result) => {
        if (current) setOpened({ planId, result });
      });
    return () => {
      current = false;
    };
  }, [start, planId]);

  const result = opened?.planId === planId ? opened.result : null;
  if (result && !result.ok)
    return (
      <div id="checkout" role="alert" className="grid min-h-[320px] place-items-center rounded-[18px] bg-card px-8 text-center shadow-lift">
        <div>
          <p className="mx-auto max-w-sm text-ink-2">{result.message}</p>
          <a href="/subscribe" className="btn-primary mt-5">
            See today&apos;s prices
          </a>
        </div>
      </div>
    );
  return (
    <div id="checkout" className="min-h-[560px] overflow-hidden rounded-[18px] bg-white shadow-lift">
      {result ? (
        <EmbeddedCheckoutProvider key={result.clientSecret} stripe={stripePromise} options={{ clientSecret: result.clientSecret }}>
          <EmbeddedCheckout />
        </EmbeddedCheckoutProvider>
      ) : (
        <p role="status" className="grid min-h-[560px] place-items-center text-sm text-ink-3">
          Opening the card form…
        </p>
      )}
    </div>
  );
}
