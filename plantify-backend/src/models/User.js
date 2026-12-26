import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import { PERMISSIONS } from "../utils/permissions.js";
export const ROLES = Object.freeze({
  ADMIN: "admin",
  STAFF: "staff",
  CUSTOMER: "customer",
});

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    password: { type: String, required: true, minlength: 8, select: false },
    phone: { type: String, trim: true },
    role: {
      type: String,
      enum: Object.values(ROLES),
      default: ROLES.CUSTOMER,
      index: true,
    },
    emailOtpHash: { type: String, select: false },
    emailOtpExpires: Date,
    emailOtpSentAt: Date,
    emailOtpAttempts: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
    permissions: { type: [{ type: String, enum: PERMISSIONS }], default: [] },
    // E-mail verification
    emailVerified: { type: Boolean, default: false },
    emailVerifyTokenHash: { type: String, select: false },
    emailVerifyExpires: { type: Date, select: false },

    // Password reset (only the SHA-256 hash of the token is stored)
    passwordResetTokenHash: { type: String, select: false },
    passwordResetExpires: { type: Date, select: false },

    // Tokens issued before this moment are rejected (set on password change/reset)
    passwordChangedAt: { type: Date },

    // Brute-force protection
    failedLogins: { type: Number, default: 0, select: false },
    lockUntil: { type: Date, select: false },
  },
  { timestamps: true },
);

userSchema.pre("save", async function hashPassword(next) {
  if (!this.isModified("password")) return next();
  this.password = await bcrypt.hash(this.password, 12);
  if (!this.isNew) this.passwordChangedAt = new Date(); // invalidates existing JWTs
  next();
});

userSchema.methods.comparePassword = function comparePassword(candidate) {
  return bcrypt.compare(candidate, this.password);
};

userSchema.set("toJSON", {
  transform: (_doc, ret) => {
    delete ret.password;
    delete ret.emailVerifyTokenHash;
    delete ret.emailVerifyExpires;
    delete ret.passwordResetTokenHash;
    delete ret.passwordResetExpires;
    delete ret.failedLogins;
    delete ret.lockUntil;
    delete ret.__v;
    return ret;
  },
});

export default mongoose.model("User", userSchema);
