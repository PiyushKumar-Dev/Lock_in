import { Schema, model, type InferSchemaType } from 'mongoose';
import { BLOCK_STATUSES, MAX_BLOCKS_PER_DAY } from '@lockin/shared';

const blockSchema = new Schema({
  title: { type: String, default: '', maxlength: 120 },
  categoryId: { type: Schema.Types.ObjectId, ref: 'Category', default: null },
  plannedMin: { type: Number, default: null, min: 0, max: 1440 },
  actualMin: { type: Number, default: null, min: 0, max: 1440 },
  fixedStart: { type: String, default: null },
  startedAt: { type: String, default: null },
  status: { type: String, enum: BLOCK_STATUSES, default: 'pending' },
  notes: { type: String, default: '', maxlength: 1000 },
  position: { type: Number, default: 0 },
});

const daySchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    notes: { type: String, default: '', maxlength: 5000 },
    blocks: {
      type: [blockSchema],
      default: [],
      validate: {
        validator: (v: unknown[]) => v.length <= MAX_BLOCKS_PER_DAY,
        message: `At most ${MAX_BLOCKS_PER_DAY} blocks per day`,
      },
    },
  },
  { timestamps: true },
);
daySchema.index({ userId: 1, date: 1 }, { unique: true });

export type DayAttrs = InferSchemaType<typeof daySchema>;
export type BlockAttrs = InferSchemaType<typeof blockSchema>;
export const Day = model('Day', daySchema);
