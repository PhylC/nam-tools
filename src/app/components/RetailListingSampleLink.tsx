"use client";

import { trackEvent } from "../../lib/analytics";

type Placement = "workbook_page" | "retail_price_result" | "retail_price_next_steps";
const samplePath = "/downloads/retail-listing-decision-sample.xlsx";

export function RetailListingSampleLink({ placement, className }: { placement: Placement; className?: string }) {
  return (
    <a href={samplePath} download className={className}
      onClick={() => trackEvent("retail_listing_sample_download", { placement })}
    >
      Download the free Excel sample
    </a>
  );
}
