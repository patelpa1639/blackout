import { httpRouter } from "convex/server";
import { registerStaticRoutes } from "@convex-dev/static-hosting";
import { components } from "./_generated/api";
import { httpAction } from "./_generated/server";
import { serveTrial } from "../lab/http";
const http = httpRouter();
http.route({
  method: "GET",
  pathPrefix: "/trial/",
  handler: httpAction(async (_, request) => serveTrial(request)),
});
// A more specific path prefix wins over the static fallback at the root.
registerStaticRoutes(http, components.staticHosting);
export default http;
