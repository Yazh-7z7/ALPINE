import mongoose from "mongoose";

const documentAnalysisSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, index: true },
    sessionId: { type: String, required: true, index: true },
    documentId: { type: String, required: true },
    documentName: { type: String, required: true },
    topics: [
      {
        id: String,
        title: String,
        description: String,
        difficulty: String,
        estimatedMinutes: Number,
        pageRange: { start: Number, end: Number },
        keyConceptsList: [String],
        suggestedPrompts: [String],
        prerequisites: [String],
      },
    ],
    totalEstimatedMinutes: { type: Number, default: 0 },
    analyzedAt: { type: Date, default: Date.now },
  },
  { timestamps: true },
);

export const DocumentAnalysisModel =
  (mongoose.models.DocumentAnalysis as any) ||
  mongoose.model("DocumentAnalysis", documentAnalysisSchema);
