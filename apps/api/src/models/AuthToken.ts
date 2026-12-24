import { Schema, model, type InferSchemaType } from 'mongoose';

/** One-time 6-digit codes for email verification and password reset. Only an HMAC of the code is stored. */
const authTokenSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    type: { type: String, enum: ['verify', 'reset'], required: true },
    tokenHash: { type: String, required: true },
    expiresAt: { type: Date, required: true },
    usedAt: { type: Date, default: null },
    /** Guesses made against this code; it stops working after MAX_CODE_TRIES. */
    attempts: { type: Number, default: 0 },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

authTokenSchema.index({ tokenHash: 1 }, { unique: true });
authTokenSchema.index({ userId: 1, type: 1 });
authTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export type AuthTokenAttrs = InferSchemaType<typeof authTokenSchema>;
export const AuthToken = model('AuthToken', authTokenSchema);
