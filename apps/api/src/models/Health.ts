import { Schema, model } from 'mongoose';
import { MEALS } from '@lockin/shared';

/** Health data (nutrition, workouts, body). Private to its owner: never shown to friends or in feeds. */

const owner = { type: Schema.Types.ObjectId, ref: 'User', required: true } as const;
const num = (max: number) => ({ type: Number, default: null, min: 0, max });

// ---- foods: the quick-add list ----
const foodSchema = new Schema(
  {
    userId: owner,
    name: { type: String, required: true, trim: true, maxlength: 60 },
    protein: { type: Number, default: 0, min: 0, max: 500 },
    kcal: { type: Number, default: 0, min: 0, max: 10000 },
  },
  { timestamps: true },
);
foodSchema.index({ userId: 1, name: 1 }, { unique: true, collation: { locale: 'en', strength: 2 } });
export const Food = model('Food', foodSchema);

// ---- one day of eating ----
const dietEntrySchema = new Schema({
  meal: { type: String, enum: MEALS, default: 'Other' },
  name: { type: String, default: '', maxlength: 100 },
  protein: num(500),
  kcal: num(10000),
});
const dietDaySchema = new Schema(
  {
    userId: owner,
    date: { type: String, required: true },
    /** Litres. */
    water: num(20),
    entries: { type: [dietEntrySchema], default: [] },
  },
  { timestamps: true },
);
dietDaySchema.index({ userId: 1, date: 1 }, { unique: true });
export const DietDay = model('DietDay', dietDaySchema);

// ---- routines: reusable lists of exercises ----
const exerciseItemSchema = new Schema({
  name: { type: String, default: '', maxlength: 80 },
  detail: { type: String, default: '', maxlength: 80 },
});
const routineSchema = new Schema(
  {
    userId: owner,
    name: { type: String, required: true, trim: true, maxlength: 60 },
    items: { type: [exerciseItemSchema], default: [] },
  },
  { timestamps: true },
);
routineSchema.index({ userId: 1, name: 1 }, { unique: true, collation: { locale: 'en', strength: 2 } });
export const Routine = model('Routine', routineSchema);

// ---- one day's workout ----
const workoutEntrySchema = new Schema({
  name: { type: String, default: '', maxlength: 80 },
  detail: { type: String, default: '', maxlength: 80 },
  minutes: num(1440),
  done: { type: Boolean, default: false },
});
const workoutDaySchema = new Schema(
  {
    userId: owner,
    date: { type: String, required: true },
    entries: { type: [workoutEntrySchema], default: [] },
  },
  { timestamps: true },
);
workoutDaySchema.index({ userId: 1, date: 1 }, { unique: true });
export const WorkoutDay = model('WorkoutDay', workoutDaySchema);

// ---- body measurements, at most one per date ----
const bodySchema = new Schema(
  {
    userId: owner,
    date: { type: String, required: true },
    waist: num(400),
    weight: num(700),
  },
  { timestamps: true },
);
bodySchema.index({ userId: 1, date: 1 }, { unique: true });
export const BodyMeasurement = model('BodyMeasurement', bodySchema);
