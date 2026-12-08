import mongoose from "mongoose";

const topicProgressSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, index: true },
    sessionId: { type: String, required: true, index: true },
    documentId: { type: String, required: true },
    topicId: { type: String, required: true },
    status: {
      type: String,
      enum: ["pending", "in-progress", "completed"],
      default: "pending",
    },
    startedAt: { type: Date, default: Date.now },
    completedAt: { type: Date, default: null },
    timeSpentMinutes: { type: Number, default: 0 },
    confidenceRating: { type: Number, default: 0 },
  },
  { timestamps: true },
);

export const TopicProgressModel =
  (mongoose.models.TopicProgress as any) ||
  mongoose.model("TopicProgress", topicProgressSchema);
