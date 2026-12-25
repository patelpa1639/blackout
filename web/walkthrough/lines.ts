import { calls, letter, type Choice, type Turn } from "../../game/calls";

export type Tip = {
  label: string;
  headline: string;
  why: string;
  action: string;
  say: string;
};

export const opening: Tip = {
  label: "01 / 03 · Checkout",
  headline: "Save one order.",
  why: "You and Echo, a recorded AI, face the same problem. Try B first. You can change your mind.",
  action: "B · Charge again",
  say: "A shopper taps Pay. The screen freezes. Would you charge them again?",
};

const questions = [
  [
    "The payment froze again.",
    "Try the other order. You still need one receipt for one payment.",
    "Did this customer pay, or did the request fail?",
  ],
  [
    "Find one item.",
    "The warehouse has stock. The packers see empty shelves. Pick a source before the audit.",
    "We have 12,402 items. Why can’t we pack even one?",
  ],
  [
    "Get it on a ship.",
    "The docks have eight lanes. Every lane is busy. Which fix would you try?",
    "The order is paid and packed. Now we need one free lane.",
  ],
];
export function district(turn: Turn) {
  return "0" + (turn + 1) + " / 03 · " + calls[turn].place;
}
export function question(turn: Turn): Tip {
  const [headline, why, say] = questions[turn];
  return {
    label: district(turn),
    headline,
    why,
    action: "Pick A or B. The first pick is free.",
    say,
  };
}

// Explain the decision only after the player can see the evidence.
const explanations = [
  [
    [
      "They paid already.",
      "The ledger shows one payment. Look up its receipt to avoid charging twice.",
      "One payment went through. Only the reply was lost.",
    ],
    [
      "Nothing was charged.",
      "The first attempt closed unpaid. Nothing is pending. This test store needs a new payment.",
      "Same freeze. This time there is no receipt to find.",
    ],
  ],
  [
    [
      "The copy is current.",
      "The nearby copy has all 12,402 items. The warehouse is unavailable.",
      "We can pack this order using the nearby copy.",
    ],
    [
      "The copy is empty.",
      "A refresh from zero still gives zero. The warehouse is open and has the stock.",
      "The packers have a stale copy. We can ask the warehouse directly.",
    ],
  ],
  [
    [
      "The lanes are idle.",
      "Nothing is shipping. Restarting the workers clears their idle connections.",
      "All eight connections are idle. A restart frees them.",
    ],
    [
      "Big jobs are in the way.",
      "Active jobs return after a restart. Pausing them lets the order through.",
      "All eight lanes are doing real work. We can pause the bulk jobs.",
    ],
  ],
];
export function decision(turn: Turn, correct: Choice, first: Choice): Tip {
  const [headline, why, say] = explanations[turn][correct];
  return {
    label: district(turn),
    headline,
    why,
    action:
      (first === correct ? "Keep " : "Switch to ") +
      letter[correct] +
      " · " +
      calls[turn].fixes[correct].name,
    say,
  };
}

const summaries = [
  ["One receipt or two?", "No receipt or one?"],
  ["The warehouse was closed.", "The original count worked."],
  ["A restart freed a lane.", "The bulk jobs paused."],
];
export function receipt(
  turn: Turn,
  answer: Choice,
  miss: boolean,
  tried: boolean,
  replayed: boolean,
): Tip {
  const headline = summaries[turn][answer];
  const result = miss
    ? "Your pick missed. The working fix carries the order forward."
    : "You picked the working fix.";
  const next =
    turn === 2 ? "See results" : "Next · " + calls[turn === 0 ? 1 : 2].place;
  if (turn === 0) {
    const charged = answer === 0;
    const cost = charged
      ? "A found $12.99. B took $25.98."
      : "A found $0. B paid $12.99.";
    return {
      label: district(turn),
      headline,
      why:
        cost +
        " " +
        (miss
          ? "Your final pick missed. The store keeps the working fix."
          : "Your final pick earned a point."),
      action: !tried ? "Open What if?" : !replayed ? "Replay votes" : next,
      say: tried
        ? "The same screen can hide two different problems."
        : "Blackout runs both fixes on copies of this order. We can see what the other choice would have cost.",
    };
  }
  const say =
    turn === 1
      ? "We tested whether a packer could actually get an item."
      : "Ticket B-417 proves the order got out.";
  return { label: district(turn), headline, why: result, action: next, say };
}

export const experiment: Tip = {
  label: "Checkout · Extra test",
  headline: "Change one clue.",
  why: "The screen froze both times. Only one customer paid. Try the same fix on both orders.",
  action: "Try Charge again. Then go back to your order.",
  say: "When nothing was charged, a new payment works. When the shopper already paid, it charges them twice.",
};
export function taps(paid: boolean, count: number): Tip {
  if (!count)
    return {
      label: "Checkout · Tap test",
      headline: "What will it cost?",
      why: "One store remembers the first payment ID. Its copy uses a new ID for every tap.",
      action: "Try 7 at once",
      say: "Both stores get the same taps. How much will each bill show?",
    };
  return {
    label: "Checkout · Tap test",
    headline: paid ? "One ID, one payment." : "This ID is closed.",
    why: paid
      ? "The first payment went through. A fresh ID tells this store to charge again."
      : "The first attempt closed unpaid. This store needs exactly one new payment.",
    action: paid ? "Try Closed unpaid" : "Back to your order",
    say: paid
      ? "The same ID finds the first receipt. Every new ID creates a new charge."
      : "We have to check the first attempt before we can decide what to do next.",
  };
}
export const switches: Tip = {
  label: "64 scripted voters",
  headline: "Follow the switches.",
  why: "Each light is a vote. Moving lights show a change. The replay uses a real room test. It leaves your choice out of the counts.",
  action: "Try First. Select Play.",
  say: "Some voters switched to the working fix. Others switched away. A final total hides both moves.",
};

export const evidence: Tip = {
  label: "Behind the result",
  headline: "Check the evidence.",
  why: "Each fix has a request and a reply. The Echo tab shows the exact prompt the AI saw.",
  action: "Try Echo. Close the panel to return.",
  say: "Echo saw the same report. Its two decisions were recorded in advance.",
};
export function finish(paired: boolean): Tip {
  return paired
    ? {
        label: "Two orders · Results",
        headline: "Compare the clues.",
        why: "The same problems needed opposite fixes. Open the comparison to see where you and Echo disagreed.",
        action: "Compare orders",
        say: "The symptoms were identical. The evidence changed the right answer.",
      }
    : {
        label: "Order B-417 · Results",
        headline: "Follow the delivery.",
        why: "Only your final decisions scored. Watch the working fixes carry your order to the ship.",
        action: "Watch delivery",
        say: "One payment. One item. One package at sea. How did we do against Echo?",
      };
}
export const voyage: Tip = {
  label: "Delivery replay",
  headline: "The whole journey.",
  why: "The replay follows your decisions. Failed tests still appear. The working fix lets the package move on.",
  action: "Finish the replay or close it.",
  say: "Every building is one part of the store. The lights come back as the order moves.",
};
export const rematch: Tip = {
  label: "Next challenge",
  headline: "Can you beat Echo?",
  why: "Try the same three problems with different clues. Hide the guide for an extra challenge.",
  action: "Play the flip side",
  say: "The symptoms look familiar. This time, all three answers change.",
};
export const done: Tip = {
  label: "Two orders",
  headline: "What changed?",
  why: "Compare your calls with Echo’s. At Checkout, spot which order had no receipt to find.",
  action: "Choose a stop to review it.",
  say: "A timeout is a question. We need one more piece of evidence before we act.",
};
export const other: Tip = {
  label: "Free play",
  headline: "Explore the city.",
  why: "Play on your own here. Restart the guide whenever you want to return to the sample payment.",
  action: "Hide guide for more space.",
  say: "The same store also supports longer repair games.",
};
