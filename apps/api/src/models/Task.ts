import { Schema, model, type InferSchemaType } from 'mongoose';
import { TASK_SCOPES } from '@lockin/shared';

const taskSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    scope: { type: String, enum: TASK_SCOPES, default: 'day' },
    priority: { type: Number, enum: [1, 2, 3], default: 2 },
    due: { type: String, default: null },
    done: { type: Boolean, default: false },
    doneAt: { type: String, default: null }, // date in the user's time zone
    missed: { type: Boolean, default: false },
    missedOn: { type: String, default: null },
    budget: { type: Number, default: null, min: 0 },
    notes: { type: String, default: '', maxlength: 1000 },
  },
  { timestamps: true },
);
taskSchema.index({ userId: 1, due: 1 });
taskSchema.index({ userId: 1, missedOn: 1 });
taskSchema.index({ userId: 1, scope: 1, done: 1, priority: 1 });

export type TaskAttrs = InferSchemaType<typeof taskSchema>;
export const Task = model('Task', taskSchema);
