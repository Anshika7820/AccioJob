import mongoose from 'mongoose';

const ballSchema = new mongoose.Schema(
  {
    matchId: { type: String, required: true, index: true },
    seq: { type: Number, required: true },
    cycle: { type: Number, default: 1 },
    innings: { type: Number, required: true, enum: [1, 2] },
    over: { type: Number, required: true, min: 1 },
    ballInOver: { type: Number, required: true, min: 1 },
    displayOver: { type: String, required: true },
    batsman: { type: String, required: true },
    nonStriker: { type: String, required: true },
    bowler: { type: String, required: true },
    runs: { type: Number, required: true, default: 0 },
    extras: { type: Number, required: true, default: 0 },
    totalRuns: { type: Number, required: true, default: 0 },
    extraType: {
      type: String,
      enum: ['none', 'wide', 'noball', 'bye', 'legbye'],
      default: 'none',
    },
    isLegal: { type: Boolean, required: true, default: true },
    isWicket: { type: Boolean, required: true, default: false },
    wicketType: {
      type: String,
      enum: ['none', 'bowled', 'caught', 'lbw', 'runout', 'stumped'],
      default: 'none',
    },
    dismissedPlayer: { type: String, default: null },
    commentary: { type: String, default: '' },
    timestamp: { type: Date, default: Date.now },
  },
  { timestamps: false }
);

ballSchema.index({ matchId: 1, seq: 1 }, { unique: true });
ballSchema.index({ matchId: 1, cycle: 1, seq: 1 });

export const Ball = mongoose.models.Ball || mongoose.model('Ball', ballSchema);
