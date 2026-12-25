import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import { shift, responder, board } from "./shapes";
export default defineSchema({
  shifts: defineTable({ state: shift }),
  feeds: defineTable({ shift: v.id("shifts") }).index("by_shift", ["shift"]),
  boards: defineTable(board).index("by_day", ["day"]),
  members: defineTable({
    shift: v.id("shifts"),
    key: v.string(),
    focusTurn: v.optional(v.number()),
    ...responder,
  }).index("by_shift", ["shift"]),
});
