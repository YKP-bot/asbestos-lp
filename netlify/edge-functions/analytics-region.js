export const config = { path: "/analytics/region" };

const cacheHeaders = {
  "Cache-Control": "no-store",
  "CDN-Cache-Control": "no-store",
  "Netlify-CDN-Cache-Control": "no-store",
};

export default function analyticsRegion(request, context) {
  if (request.method !== "GET") {
    return new Response(null, {
      status: 405,
      headers: { ...cacheHeaders, Allow: "GET" },
    });
  }

  const domestic = context?.geo?.country?.code === "JP";
  return Response.json({ domestic }, { headers: cacheHeaders });
}
