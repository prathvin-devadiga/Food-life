import mongoose from 'mongoose';

const donationSchema = new mongoose.Schema(
  {
    item: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Item',
      required: true,
    },
    store: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    ngo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    qty: {
      type: Number,
      required: true,
      min: 1,
    },
    weightKg: {
      type: Number,
      required: true,
      min: 0,
    },
    status: {
      type: String,
      enum: ['offered', 'claimed', 'collected'],
      default: 'offered',
    },
    claimedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

export const Donation = mongoose.model('Donation', donationSchema);
