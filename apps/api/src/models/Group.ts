import { Schema, model, type InferSchemaType } from 'mongoose';
import { MAX_GROUP_MEMBERS } from '@lockin/shared';

const memberSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    role: { type: String, enum: ['owner', 'member'], default: 'member' },
    joinedAt: { type: Date, default: () => new Date() },
  },
  { _id: false },
);

/** A small group (up to 50 people) that shares a leaderboard and a feed. Joined with an invite code. */
const groupSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 40 },
    description: { type: String, default: '', maxlength: 200 },
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    inviteCode: { type: String, required: true },
    members: {
      type: [memberSchema],
      validate: [(v: unknown[]) => v.length <= MAX_GROUP_MEMBERS, `At most ${MAX_GROUP_MEMBERS} members`],
    },
  },
  { timestamps: true },
);
groupSchema.index({ inviteCode: 1 }, { unique: true });
groupSchema.index({ 'members.userId': 1 });

export type GroupAttrs = InferSchemaType<typeof groupSchema>;
export const Group = model('Group', groupSchema);
