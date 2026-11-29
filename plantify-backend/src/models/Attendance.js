import mongoose from 'mongoose';

export const ATTENDANCE_STATUSES = ['present', 'absent', 'half_day', 'leave_paid', 'leave_unpaid', 'holiday'];

// One row per employee per day. Unpaid time off (absent, half_day, leave_unpaid) reduces salary at payroll.
const attendanceSchema = new mongoose.Schema(
  {
    employee: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee', required: true },
    date: { type: String, required: true }, // YYYY-MM-DD
    month: { type: String, required: true, index: true }, // YYYY-MM (derived)
    status: { type: String, enum: ATTENDANCE_STATUSES, required: true },
    note: { type: String, trim: true, maxlength: 200 },
    markedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

attendanceSchema.index({ employee: 1, date: 1 }, { unique: true });

export default mongoose.model('Attendance', attendanceSchema);
