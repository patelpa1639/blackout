import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import { shift, responder, board } from "./shapes";
import { room, answers } from "./voteShapes";
export default defineSchema({
  voteRooms: defineTable(room)
    .index("by_code", ["code"])
    .index("by_host", ["host"]),
  voteBallots: defineTable(answers)
    .index("by_room_key", ["room", "key"])
    .index("by_room_seat", ["room", "seat"]),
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
