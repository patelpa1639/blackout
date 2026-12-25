import { Crown, Circle, Check } from "lucide-react";
import type { Responder } from "../../game/engine";
import { callsigns, districts } from "../../game/catalog";
export type Seats = { roster: Responder[]; seat: number };
export function CrewGrid({
  roster,
  seat,
  waiting = false,
}: Seats & { waiting?: boolean }) {
  return (
    <div
      className="crew-grid"
      role="group"
      aria-label="Crew seats"
      aria-live="polite"
    >
      {callsigns.map((name, i) => {
        const person = roster.find((p) => p.seat === i);
        return (
          <div key={name} className={person ? "occupied" : ""}>
            <span>{person ? name[0] : "+"}</span>
            <section>
              <b>
                {person ? name + (i === seat ? " (you)" : "") : "Open seat"}
              </b>
              {person && (
                <small>
                  {waiting ? (
                    i === 0 ? (
                      <>
                        <Crown /> Host
                      </>
                    ) : person.ready ? (
                      <>
                        <Check /> Ready
                      </>
                    ) : (
                      <>
                        <Circle /> Joined
                      </>
                    )
                  ) : person.focus ? (
                    districts[person.focus].name
                  ) : (
                    "Joined"
                  )}
                </small>
              )}
            </section>
          </div>
        );
      })}
    </div>
  );
}
