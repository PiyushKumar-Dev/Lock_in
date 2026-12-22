import { Schema, model } from 'mongoose';

/** "Daily numbers": things you count each day (problems solved, screen time…) with an optional target. */
const metricSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    name: { type: String, required: true, trim: true, maxlength: 40 },
    unit: { type: String, default: '', maxlength: 12 },
    target: { type: Number, default: null },
    better: { type: String, enum: ['higher', 'lower'], default: 'higher' },
    position: { type: Number, default: 0 },
  },
  { timestamps: true },
);
metricSchema.index({ userId: 1, position: 1 });
export const Metric = model('Metric', metricSchema);

/** One date's values: { metricId: value }. */
const metricLogSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    date: { type: String, required: true },
    values: { type: Map, of: Number, default: {} },
  },
  { timestamps: true },
);
metricLogSchema.index({ userId: 1, date: 1 }, { unique: true });
export const MetricLog = model('MetricLog', metricLogSchema);
