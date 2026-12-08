import mongoose from "mongoose";

const lmrHistorySchema = new mongoose.Schema(
  {
    fileId: { type: String, required: true, index: true },
    fileName: { type: String, required: true },
    userId: { type: String, default: "anonymous" },
    sessionId: { type: String, default: "" },
    language: { type: String, default: "english" },
    tone: { type: String, default: "professional" },
    summary: { type: String, default: "" },
    questions: { type: [String], default: [] },
    notes: { type: [String], default: [] },
    hasSummary: { type: Boolean, default: false },
    hasQuestions: { type: Boolean, default: false },
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now },
  },
  { timestamps: true },
);

export const LMRHistoryModel =
  (mongoose.models.LMRHistory as any) ||
  mongoose.model("LMRHistory", lmrHistorySchema);
