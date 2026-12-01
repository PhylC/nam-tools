import {
  getRetailListingPackCheckoutConfig,
  parseRetailListingPackSource,
  type RetailListingPackSource,
  retailListingPackAmount,
  retailListingPackPath,
  retailListingPackSku,
} from "../../../../lib/retailListingPackConfig";
import { getStripeClient } from "../../../../lib/stripeBilling";
import { SITE_URL } from "../../../seo";

function packReturnPath(status: string, source: RetailListingPackSource | null) {
  const query = new URLSearchParams({ checkout: status });
  if (source) query.set("source", source);
  return `${retailListingPackPath}?${query}`;
}

function returnToPack(status: string, source: RetailListingPackSource | null = null) {
  return new Response(null, {
    status: 303,
    headers: { Location: packReturnPath(status, source), "Cache-Control": "no-store" },
  });
}

export async function POST(request: Request) {
  const config = getRetailListingPackCheckoutConfig();
  const stripe = getStripeClient();
  if (!config || !stripe) return returnToPack("unavailable");

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return returnToPack("confirm");
  }
  const source = parseRetailListingPackSource(form.get("source"));
  if (form.get("businessAndDelivery") !== "yes") return returnToPack("confirm", source);

  const origin = process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/$/, "") || SITE_URL;
  try {
    const price = await stripe.prices.retrieve(config.priceId);
    if (
      !price.active ||
      price.type !== "one_time" ||
      price.currency !== "gbp" ||
      price.unit_amount !== retailListingPackAmount ||
      (config.automaticTax && price.tax_behavior !== "inclusive") ||
      price.currency_options
    ) {
      console.error("APT retail listing pack price does not match checkout configuration.");
      return returnToPack("unavailable", source);
    }

    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      payment_method_types: ["card"],
      line_items: [{ price: price.id, quantity: 1 }],
      billing_address_collection: "required",
      adaptive_pricing: { enabled: false },
      automatic_tax: { enabled: config.automaticTax },
      metadata: {
        apt_product: retailListingPackSku,
        uk_business_delivery_consent: "yes",
        ...(source ? { apt_pack_source: source } : {}),
      },
      success_url: `${origin}${packReturnPath("complete", source)}`,
      cancel_url: `${origin}${packReturnPath("cancelled", source)}`,
    });

    if (session.url) {
      return new Response(null, {
        status: 303,
        headers: { Location: session.url, "Cache-Control": "no-store" },
      });
    }
  } catch (error) {
    console.error("APT retail listing pack checkout could not start.", {
      name: error instanceof Error ? error.name : "Unknown error",
    });
  }
  return returnToPack("unavailable", source);
}
