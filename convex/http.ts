import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import { serveTrial } from "../lab/http";
const http = httpRouter();
http.route({
  method: "GET",
  pathPrefix: "/trial/",
  handler: httpAction(async (_, request) => serveTrial(request)),
});
export default http;
