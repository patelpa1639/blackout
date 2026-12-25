import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import { shift, responder } from "./shapes";
export default defineSchema({
  shifts: defineTable({ state: shift }),
  members: defineTable({
    shift: v.id("shifts"),
    key: v.string(),
    ...responder,
  }).index("by_shift", ["shift"]),
});
