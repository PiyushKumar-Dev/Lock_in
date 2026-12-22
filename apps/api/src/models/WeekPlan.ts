import { Schema, model, type InferSchemaType } from 'mongoose';

const goalSchema = new Schema({
  title: { type: String, default: '', maxlength: 200 },
  done: { type: Boolean, default: false },
});
/** Per-day checklist items; `day` is 0 = Monday … 6 = Sunday. */
const itemSchema = new Schema({
  day: { type: Number, required: true, min: 0, max: 6 },
  title: { type: String, default: '', maxlength: 200 },
  done: { type: Boolean, default: false },
});

const weekPlanSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    monday: { type: String, required: true },
    goals: { type: [goalSchema], default: [] },
    items: { type: [itemSchema], default: [] },
  },
  { timestamps: true },
);
weekPlanSchema.index({ userId: 1, monday: 1 }, { unique: true });

export type WeekPlanAttrs = InferSchemaType<typeof weekPlanSchema>;
export const WeekPlan = model('WeekPlan', weekPlanSchema);
