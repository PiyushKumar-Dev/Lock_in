import { Schema, model, type InferSchemaType } from 'mongoose';

/** One row per user per day with a plan. Always computed on the server; leaderboards aggregate over this. */
const dailyScoreSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    date: { type: String, required: true },
    score: { type: Number, default: null },
    credit: { type: Number, default: 0 },
    missed: { type: Number, default: 0 },
    done: { type: Number, default: 0 },
    total: { type: Number, default: 0 },
    plannedMin: { type: Number, default: 0 },
    qualifies: { type: Boolean, default: false },
    final: { type: Boolean, default: false },
  },
  { timestamps: true },
);
dailyScoreSchema.index({ userId: 1, date: 1 }, { unique: true });
dailyScoreSchema.index({ date: 1, qualifies: 1, userId: 1 });

export type DailyScoreAttrs = InferSchemaType<typeof dailyScoreSchema>;
export const DailyScore = model('DailyScore', dailyScoreSchema);
