import type { Scenario } from "../catalog";
import type { Recording } from "../recording";
import checkout from "./checkout.json" with { type: "json" };
import stock from "./stock.json" with { type: "json" };
import queue from "./queue.json" with { type: "json" };
import detour from "./detour.json" with { type: "json" };
import replica from "./replica.json" with { type: "json" };
import midnight from "./midnight.json" with { type: "json" };
import alder from "./alder.json" with { type: "json" };
import birch from "./birch.json" with { type: "json" };
import cedar from "./cedar.json" with { type: "json" };
import drift from "./drift.json" with { type: "json" };
import elm from "./elm.json" with { type: "json" };
import fjord from "./fjord.json" with { type: "json" };
import gale from "./gale.json" with { type: "json" };
import haze from "./haze.json" with { type: "json" };
import iris from "./iris.json" with { type: "json" };
import jade from "./jade.json" with { type: "json" };
import kelp from "./kelp.json" with { type: "json" };
import lunar from "./lunar.json" with { type: "json" };
import mist from "./mist.json" with { type: "json" };
import north from "./north.json" with { type: "json" };
import opal from "./opal.json" with { type: "json" };
import pine from "./pine.json" with { type: "json" };
import quartz from "./quartz.json" with { type: "json" };
import reef from "./reef.json" with { type: "json" };
import slate from "./slate.json" with { type: "json" };
import tide from "./tide.json" with { type: "json" };
import umber from "./umber.json" with { type: "json" };
import vale from "./vale.json" with { type: "json" };
import willow from "./willow.json" with { type: "json" };

// Keep an explicit index so Vite and the offline CLI use the same captures.
const recordings = {
  checkout,
  stock,
  queue,
  detour,
  replica,
  midnight,
  alder,
  birch,
  cedar,
  drift,
  elm,
  fjord,
  gale,
  haze,
  iris,
  jade,
  kelp,
  lunar,
  mist,
  north,
  opal,
  pine,
  quartz,
  reef,
  slate,
  tide,
  umber,
  vale,
  willow,
};

export function recording(incident: Scenario) {
  return recordings[incident] as Recording;
}
