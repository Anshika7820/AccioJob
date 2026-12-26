import mongoose from 'mongoose';

const teamSchema = new mongoose.Schema(
  {
    code: { type: String, required: true },
    name: { type: String, required: true },
    players: { type: [String], default: [] },
  },
  { _id: false }
);

const inningsSummarySchema = new mongoose.Schema(
  {
    innings: { type: Number, required: true },
    cycle: { type: Number, required: true },
    summary: { type: String, required: true },
    highlights: { type: [String], default: [] },
    generatedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const matchSchema = new mongoose.Schema(
  {
    matchId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    title: { type: String, required: true },
    venue: { type: String, default: 'Wankhede Stadium, Mumbai' },
    format: { type: String, default: 'T10' },
    oversLimit: { type: Number, default: 10 },
    teams: {
      type: [teamSchema],
      validate: [(v) => v.length === 2, 'Match must have exactly 2 teams'],
    },
    status: {
      type: String,
      enum: ['upcoming', 'live', 'innings_break', 'completed'],
      default: 'live',
    },
    isDemoFixture: { type: Boolean, default: false },
    scheduledTime: { type: String, default: '' },
    currentInnings: { type: Number, default: 1 },
    lastSeq: { type: Number, default: 0 },
    cycle: { type: Number, default: 1 },
    inningsSummaries: { type: [inningsSummarySchema], default: [] },
    scorecard: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);

export const Match = mongoose.models.Match || mongoose.model('Match', matchSchema);
