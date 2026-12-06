import mongoose from 'mongoose';

const reservationSchema = new mongoose.Schema(
  {
    item: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Item',
      required: true,
    },
    buyer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    store: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    qty: {
      type: Number,
      required: true,
      min: 1,
    },
    lockedPrice: {
      type: Number,
      required: true,
      min: 0,
    },
    pickupCode: {
      type: String,
      required: true,
    },
    status: {
      type: String,
      enum: ['reserved', 'collected', 'cancelled'],
      default: 'reserved',
    },
    expiresAt: {
      type: Date,
      required: true,
    },
  },
  { timestamps: true }
);

// TTL index: MongoDB automatically deletes unclaimed reservations once expiresAt passes
reservationSchema.index(
  { expiresAt: 1 },
  {
    expireAfterSeconds: 0,
    partialFilterExpression: { status: 'reserved' },
  }
);

export const Reservation = mongoose.model('Reservation', reservationSchema);
