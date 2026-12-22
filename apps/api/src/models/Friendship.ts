import { Schema, model, type InferSchemaType } from 'mongoose';

/**
 * One document per pair of people, whoever asked first. `pair` is the two ids sorted and joined, so the
 * same two people can never have two documents (unique index), even if both click "Add friend" at once.
 */
const friendshipSchema = new Schema(
  {
    pair: { type: String, required: true },
    requester: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    addressee: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    status: { type: String, enum: ['pending', 'accepted', 'declined', 'blocked'], required: true },
    /** Who blocked (only when status is "blocked"). */
    blockedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    acceptedAt: { type: Date, default: null },
  },
  { timestamps: true },
);
friendshipSchema.index({ pair: 1 }, { unique: true });
friendshipSchema.index({ requester: 1, status: 1 });
friendshipSchema.index({ addressee: 1, status: 1 });

export const pairKey = (a: string, b: string) => (a < b ? `${a}:${b}` : `${b}:${a}`);

export type FriendshipAttrs = InferSchemaType<typeof friendshipSchema>;
export const Friendship = model('Friendship', friendshipSchema);
