import { Schema, model, type InferSchemaType } from 'mongoose';

const itemSchema = new Schema({
  title: { type: String, required: true, maxlength: 200 },
  done: { type: Boolean, default: false },
});

const categorySchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    name: { type: String, required: true, trim: true, maxlength: 30 },
    color: { type: String, required: true, match: /^#[0-9a-fA-F]{6}$/ },
    icon: { type: String, default: '', maxlength: 16 },
    inSidebar: { type: Boolean, default: false },
    position: { type: Number, default: 0 },
    // The category's own page. Private: only GET /categories/:id returns these.
    notes: { type: String, default: '', maxlength: 5000 },
    items: { type: [itemSchema], default: [] },
  },
  { timestamps: true },
);
categorySchema.index({ userId: 1, name: 1 }, { unique: true, collation: { locale: 'en', strength: 2 } });

export type CategoryAttrs = InferSchemaType<typeof categorySchema>;
export const Category = model('Category', categorySchema);
