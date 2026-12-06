import mongoose from 'mongoose';

const pricePointSchema = new mongoose.Schema(
  {
    at: { type: Date, required: true },
    price: { type: Number, required: true },
  },
  { _id: false }
);

const itemSchema = new mongoose.Schema(
  {
    store: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    name: {
      type: String,
      required: [true, 'Item name is required'],
      trim: true,
    },
    category: {
      type: String,
      enum: ['Bakery', 'Dairy', 'Produce', 'Packaged', 'Ready meals'],
      required: [true, 'Category is required'],
    },
    quantity: {
      type: Number,
      required: [true, 'Quantity is required'],
      min: [0, 'Quantity cannot be negative'],
    },
    unit: {
      type: String,
      required: true,
      trim: true,
      default: 'pcs',
    },
    weightKg: {
      type: Number,
      required: [true, 'Weight (kg) per unit is required'],
      min: [0.01, 'Weight must be greater than 0'],
    },
    originalPrice: {
      type: Number,
      required: [true, 'Original price is required'],
      min: [0.01, 'Original price must be positive'],
    },
    currentPrice: {
      type: Number,
      required: true,
      min: [0, 'Current price cannot be negative'],
    },
    minPrice: {
      type: Number,
      required: [true, 'Minimum price is required'],
      min: [0, 'Minimum price cannot be negative'],
    },
    floorDiscountPct: {
      type: Number,
      default: 80,
      min: 0,
      max: 99,
    },
    listedAt: {
      type: Date,
      default: Date.now,
    },
    expiryAt: {
      type: Date,
      required: [true, 'Expiry timestamp is required'],
    },
    donationCutoffAt: {
      type: Date,
      required: [true, 'Donation cutoff timestamp is required'],
    },
    status: {
      type: String,
      enum: ['active', 'donation', 'sold-out', 'expired'],
      default: 'active',
    },
    location: {
      type: {
        type: String,
        enum: ['Point'],
        default: 'Point',
      },
      coordinates: {
        type: [Number],
        required: true,
        default: [77.5946, 12.9716],
      },
    },
    priceHistory: {
      type: [pricePointSchema],
      default: [],
    },
  },
  { timestamps: true }
);

itemSchema.index({ location: '2dsphere' });
itemSchema.index({ status: 1, expiryAt: 1 });

export const Item = mongoose.model('Item', itemSchema);
