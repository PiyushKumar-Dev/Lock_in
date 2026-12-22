import { Schema, model, type InferSchemaType } from 'mongoose';

const templateBlockSchema = new Schema(
  {
    title: { type: String, default: '', maxlength: 120 },
    categoryId: { type: Schema.Types.ObjectId, ref: 'Category', default: null },
    plannedMin: { type: Number, default: null, min: 0, max: 1440 },
    fixedStart: { type: String, default: null },
    notes: { type: String, default: '', maxlength: 1000 },
  },
  { _id: false },
);

const templateSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    name: { type: String, required: true, trim: true, maxlength: 60 },
    blocks: { type: [templateBlockSchema], default: [] },
  },
  { timestamps: true },
);
templateSchema.index({ userId: 1, name: 1 }, { unique: true, collation: { locale: 'en', strength: 2 } });

export type TemplateAttrs = InferSchemaType<typeof templateSchema>;
export const Template = model('Template', templateSchema);
