import type { APIRoute } from "astro";

// W3C TDM Reservation Protocol: text and data mining, AI training included,
// is reserved for every path on the site (docs/security.md).
export const GET: APIRoute = () =>
  new Response(JSON.stringify([{ location: "/", "tdm-reservation": 1 }]), {
    headers: { "Content-Type": "application/json" },
  });
