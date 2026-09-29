import mongoose, { Schema, Document } from 'mongoose';

export interface IAuditLog extends Document {
  adminId: mongoose.Types.ObjectId;
  action: string;
  targetType: string;
  targetId?: string;
  reason?: string;
  metadata?: Record<string, any>;
  ipAddress?: string;
  userAgent?: string;
  createdAt: Date;
}

const auditLogSchema = new Schema<IAuditLog>(
  {
    adminId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    action: {
      type: String,
      required: true,
      index: true,
    },
    targetType: {
      type: String,
      required: true,
      enum: ['USER', 'DRIVER', 'VEHICLE', 'RIDE', 'SOS', 'SUPPORT_CASE', 'ANNOUNCEMENT', 'SYSTEM'],
      index: true,
    },
    targetId: {
      type: String,
      index: true,
    },
    reason: {
      type: String,
      trim: true,
    },
    metadata: {
      type: Schema.Types.Mixed,
    },
    ipAddress: {
      type: String,
      default: '',
    },
    userAgent: {
      type: String,
      default: '',
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false }, // Immutable: no updatedAt
  }
);

// Immutability Guards: Reject update or delete operations on audit logs
auditLogSchema.pre('updateOne', function (next) {
  next(new Error('Audit logs are strictly immutable and cannot be updated.'));
});

auditLogSchema.pre('updateMany', function (next) {
  next(new Error('Audit logs are strictly immutable and cannot be updated.'));
});

auditLogSchema.pre('findOneAndUpdate', function (next) {
  next(new Error('Audit logs are strictly immutable and cannot be updated.'));
});

auditLogSchema.pre('deleteOne', function (next) {
  next(new Error('Audit logs are strictly immutable and cannot be deleted.'));
});

auditLogSchema.pre('deleteMany', function (next) {
  next(new Error('Audit logs are strictly immutable and cannot be deleted.'));
});

auditLogSchema.pre('findOneAndDelete', function (next) {
  next(new Error('Audit logs are strictly immutable and cannot be deleted.'));
});

export const AuditLog = mongoose.model<IAuditLog>('AuditLog', auditLogSchema);
