import { Schema, model, type InferSchemaType } from 'mongoose';
import { EVENT_TYPES, NOTIFICATION_TYPES, REACTIONS } from '@lockin/shared';

/**
 * Something worth celebrating, shown in friends' and groups' feeds. Created by the server only
 * (never by the client). `dedupeKey` is unique so the hourly job can run twice without double-posting.
 */
const activityEventSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    type: { type: String, enum: EVENT_TYPES, required: true },
    payload: { type: Schema.Types.Mixed, default: {} },
    /** Set for "joined a group" so it shows in that group's feed only. */
    groupId: { type: Schema.Types.ObjectId, ref: 'Group', default: null },
    dedupeKey: { type: String, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);
activityEventSchema.index({ userId: 1, createdAt: -1 });
activityEventSchema.index({ groupId: 1, createdAt: -1 });
activityEventSchema.index({ dedupeKey: 1 }, { unique: true });

/** One reaction per person per event (changing it replaces the old one). */
const reactionSchema = new Schema(
  {
    eventId: { type: Schema.Types.ObjectId, ref: 'ActivityEvent', required: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    emoji: { type: String, enum: REACTIONS, required: true },
  },
  { timestamps: true },
);
reactionSchema.index({ eventId: 1, userId: 1 }, { unique: true });
reactionSchema.index({ userId: 1 });

/** The bell. Deleted automatically after 90 days (TTL index). */
const notificationSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    type: { type: String, enum: NOTIFICATION_TYPES, required: true },
    actorId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    payload: { type: Schema.Types.Mixed, default: {} },
    read: { type: Boolean, default: false },
    dedupeKey: { type: String, default: undefined },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);
notificationSchema.index({ userId: 1, read: 1, createdAt: -1 });
notificationSchema.index({ createdAt: 1 }, { expireAfterSeconds: 90 * 24 * 3600 });
notificationSchema.index({ dedupeKey: 1 }, { unique: true, sparse: true });
notificationSchema.index({ actorId: 1 });

export type ActivityEventAttrs = InferSchemaType<typeof activityEventSchema>;
export const ActivityEvent = model('ActivityEvent', activityEventSchema);
export const Reaction = model('Reaction', reactionSchema);
export const Notification = model('Notification', notificationSchema);
