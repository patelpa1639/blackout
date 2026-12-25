import { useEffect, useRef, useState } from "react";
import { Check, Download, FlaskConical, LoaderCircle, X } from "lucide-react";
import { calls, choices, letter } from "../../game/calls";
import { completedCase, type Recap } from "../../game/recap";
import {
  matchesOrder,
  orderPath,
  proofOf,
  reproduceOrder,
} from "../../lab/order";
import { portable } from "../assets";
import { trialBase } from "../session";

type State = "ready" | "busy" | "matched" | "changed" | "unavailable";

export function Verify({ data }: { data: Recap }) {
  const seed = completedCase(data.rows);
  const [proof] = useState(() =>
    proofOf(
      seed,
      data.rows.map((row) => row.test),
    ),
  );
  const [url, setUrl] = useState("");
  const [state, setState] = useState<State>("ready");
  const [local, setLocal] = useState(false);
  const flight = useRef<AbortController | null>(null);
  const endpoint = portable || !trialBase ? null : trialBase + orderPath(seed);

  useEffect(() => {
    const href = URL.createObjectURL(
      new Blob([JSON.stringify(proof, null, 2)], {
        type: "application/json",
      }),
    );
    setUrl(href);
    return () => {
      URL.revokeObjectURL(href);
      flight.current?.abort();
    };
  }, [proof]);

  async function verify(offline = false) {
    if (flight.current) return;
    const controller = new AbortController();
    flight.current = controller;
    setLocal(offline || !endpoint);
    setState("busy");
    const timeout = setTimeout(() => controller.abort(), 7500);
    try {
      let fresh: unknown;
      if (!endpoint || offline) fresh = await reproduceOrder(seed);
      else {
        const response = await fetch(endpoint, {
          signal: controller.signal,
          referrerPolicy: "no-referrer",
          credentials: "omit",
          cache: "no-store",
          redirect: "error",
        });
        if (!response.ok) throw Error("Replay unavailable");
        fresh = await response.json();
      }
      setState(matchesOrder(proof, fresh) ? "matched" : "changed");
    } catch {
      setState("unavailable");
    } finally {
      clearTimeout(timeout);
      flight.current = null;
    }
  }

  return (
    <section className="verify-order">
      <h3>Run both choices again</h3>
      <p>
        {endpoint
          ? "Convex will repeat the tests with the order name alone. No votes or room codes are sent."
          : "Your browser will repeat the tests in a fresh copy of the store. This works offline."}
      </p>
      <table aria-label="Original test results">
        <thead>
          <tr>
            <th scope="col">Stop</th>
            {choices.map((i) => (
              <th scope="col" key={i}>
                Choice {letter[i]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {proof.stops.map(({ test }) => (
            <tr key={test.turn}>
              <th scope="row">{calls[test.turn].place}</th>
              {test.results.map((r, i) => (
                <td key={i} className={r.issue ? "down" : "ok"}>
                  <span>
                    {r.issue ? (
                      <X aria-label="Failed" role="img" />
                    ) : (
                      <Check aria-label="Passed" role="img" />
                    )}
                    {r.value}
                  </span>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="verify-buttons">
        <button
          className="primary"
          onClick={() => verify()}
          disabled={state === "busy"}
        >
          {state === "busy" ? (
            <LoaderCircle className="spin" />
          ) : (
            <FlaskConical />
          )}
          {state === "busy" ? "Checking…" : "Rerun 6 tests"}
        </button>
        {url && (
          <a
            className="secondary"
            href={url}
            download={"blackout-" + proof.sailing + "-tests.json"}
          >
            <Download /> Save test data
          </a>
        )}
      </div>
      <div role="status" className={"rerun-result " + state}>
        {state === "ready" &&
          "Compare the requests, replies, Sentry events and recorded Echo calls."}
        {state === "busy" && "Running both choices on separate copies…"}
        {state === "matched" && (
          <>
            <strong>
              <Check />
              All 6 outcomes match.
            </strong>
            {local ? "Your browser" : "Convex"} reproduced the requests, replies
            and recorded calls. The three failures have new Sentry event IDs.
          </>
        )}
        {state === "changed" &&
          "This run differs from the original. Refresh the game to check for a newer version."}
        {state === "unavailable" && "The tests could not finish. Try again."}
      </div>
      {state === "unavailable" && endpoint && !local && (
        <button className="secondary full" onClick={() => verify(true)}>
          Check in this browser
        </button>
      )}
      <details>
        <summary>Reproduce from source</summary>
        <p>
          After installing dependencies, run this command in the project folder.
        </p>
        <code>npm run reproduce -- order {proof.sailing}</code>
        <p>
          The JSON file contains the original tests and Echo recording. It omits
          votes and room details.
        </p>
      </details>
    </section>
  );
}
