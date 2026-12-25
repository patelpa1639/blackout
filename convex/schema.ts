import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import { shift, responder, board } from "./shapes";
export default defineSchema({
  shifts: defineTable({ state: shift }).index("by_board_phase_team", [
    "state.contest.id",
    "state.phase",
    "state.contest.team",
  ]),
  feeds: defineTable({ shift: v.id("shifts") }).index("by_shift", ["shift"]),
  boards: defineTable({
    ...board.fields,
    startKey: v.optional(v.string()),
  }).index("by_day", ["day"]),
  members: defineTable({
    shift: v.id("shifts"),
    key: v.string(),
    focusTurn: v.optional(v.number()),
    ...responder,
  }).index("by_shift", ["shift"]),
});
