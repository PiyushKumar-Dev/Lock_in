import { Schema, model, type InferSchemaType } from 'mongoose';
import { MONTH_GOAL_STATUSES } from '@lockin/shared';

const monthGoalSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    month: { type: String, required: true, match: /^\d{4}-\d{2}$/ },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    categoryId: { type: Schema.Types.ObjectId, ref: 'Category', default: null },
    target: { type: String, default: '', maxlength: 200 },
    deadline: { type: String, default: null },
    status: { type: String, enum: MONTH_GOAL_STATUSES, default: 'not_started' },
    progress: { type: Number, default: 0, min: 0, max: 100 },
  },
  { timestamps: true },
);
monthGoalSchema.index({ userId: 1, month: 1 });

export type MonthGoalAttrs = InferSchemaType<typeof monthGoalSchema>;
export const MonthGoal = model('MonthGoal', monthGoalSchema);
