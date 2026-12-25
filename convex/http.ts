import { httpRouter } from "convex/server";
import { registerStaticRoutes } from "@convex-dev/static-hosting";
import { components } from "./_generated/api";
import { httpAction } from "./_generated/server";
import { serveCode } from "../hosting/code";
import { serveTrial } from "../lab/http";
import { serveOrder } from "../lab/order";
const http = httpRouter();
http.route({
  method: "GET",
  pathPrefix: "/order/",
  handler: httpAction(async (_, request) => serveOrder(request)),
});
http.route({
  method: "GET",
  pathPrefix: "/trial/",
  handler: httpAction(async (_, request) => serveTrial(request)),
});
// Only immutable, hashed JS and CSS use the compressed lane. Keep images,
// fonts and the HTML entry point on the standard component route.
http.route({
  method: "GET",
  pathPrefix: "/code/",
  handler: httpAction((ctx, request) =>
    serveCode(request, (path) =>
      ctx.runQuery(components.staticHosting.lib.resolveAssetForHttp, {
        path,
        spaFallback: false,
      }),
    ),
  ),
});
// A more specific path prefix wins over the static fallback at the root.
registerStaticRoutes(http, components.staticHosting);
export default http;
