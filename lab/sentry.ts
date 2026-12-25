import {
  Client,
  Scope,
  createStackParser,
  eventFromUnknownInput,
  eventFromMessage,
  type Event,
  type EventHint,
  type SeverityLevel,
  type ParameterizedString,
} from "@sentry/core";
import type { Hop } from "./store";

export type IncidentEvent = {
  id: string;
  type: string;
  message: string;
  release: string;
  fingerprint: string;
  trail: string[];
};

// Capture only the synthetic exception. No global error handler, session data,
// browser history, IPs, external DSN or user-supplied values enter this client.
const parser = createStackParser();
class DrillClient extends Client {
  constructor(events: Event[], release: string) {
    super({
      // A DSN enables the SDK event pipeline. The transport never opens a socket.
      dsn: "https://local@blackout.invalid/1",
      environment: "training",
      release,
      integrations: [],
      stackParser: parser,
      sendClientReports: false,
      transport: () => ({
        send: async ([, items]) => {
          for (const [header, payload] of items) {
            if (header.type === "event") events.push(payload as Event);
          }
          return { statusCode: 200 };
        },
        flush: async () => true,
      }),
    });
  }
  async eventFromException(error: unknown, hint?: EventHint) {
    return eventFromUnknownInput(this, parser, error, hint);
  }
  async eventFromMessage(
    message: ParameterizedString,
    level?: SeverityLevel,
    hint?: EventHint,
  ) {
    return eventFromMessage(parser, message, level, hint);
  }
}

// Turn the scoped Sentry envelope into a deliberately small, shareable exhibit.
// Each probe gets its own client and scope even when many rooms run at once.
export async function captureFailure(
  error: Error,
  hops: Hop[],
  release: string,
): Promise<IncidentEvent> {
  const events: Event[] = [];
  const client = new DrillClient(events, release);
  const scope = new Scope();
  scope.setClient(client);
  const failed = hops.at(-1)!;
  scope.setTags({ service: failed.district, step: failed.stage });
  scope.setFingerprint([failed.district, error.name]);
  for (const hop of hops) {
    scope.addBreadcrumb({
      category: "http",
      message: hop.method + " " + hop.path + " · " + hop.status,
      data: { status_code: hop.status },
      // The last check also fails on a successful but empty catalog reply.
      level: hop === failed || hop.status >= 400 ? "error" : "info",
    });
  }
  scope.captureException(error);
  await client.close(1000);
  const event = events[0];
  const exception = event?.exception?.values?.[0];
  if (!event?.event_id || !exception?.type || !exception.value)
    throw Error("No drill event captured");
  return {
    id: event.event_id,
    type: exception.type,
    message: exception.value,
    release: event.release ?? release,
    fingerprint: event.fingerprint?.join("/") ?? "",
    trail: event.breadcrumbs?.map((b) => b.message ?? "") ?? [],
  };
}
