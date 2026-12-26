import bcrypt from 'bcryptjs';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { Match } from '../models/Match.js';
import { computeScorecard } from '../services/scorecard.js';
import { Ball } from '../models/Ball.js';

export async function seedInitialData(matchEngine = null) {
  // 1. Seed admin & demo fan users
  const existingAdmin = await User.findOne({ email: env.adminEmail });
  if (!existingAdmin) {
    const passwordHash = await bcrypt.hash(env.adminPassword, 10);
    await User.create({
      email: env.adminEmail,
      passwordHash,
      name: env.adminName,
      role: 'admin',
    });
    console.log(`[seed] Admin user created: ${env.adminEmail}`);
  }

  const existingFan = await User.findOne({ email: env.fanEmail });
  if (!existingFan) {
    const passwordHash = await bcrypt.hash(env.fanPassword, 10);
    await User.create({
      email: env.fanEmail,
      passwordHash,
      name: env.fanName,
      role: 'fan',
    });
    console.log(`[seed] Demo fan user created: ${env.fanEmail}`);
  }

  // 2. Seed always-live 'demo' match
  let demo = await Match.findOne({ matchId: 'demo' });
  if (!demo) {
    demo = await Match.create({
      matchId: 'demo',
      title: 'India vs Australia — Krikbuzz T10 Live',
      venue: 'Wankhede Stadium, Mumbai',
      format: 'T10',
      oversLimit: 10,
      teams: [
        {
          code: 'IND',
          name: 'India',
          players: [
            'R. Sharma',
            'Y. Jaiswal',
            'V. Kohli',
            'S. Yadav',
            'H. Pandya',
            'R. Pant',
            'R. Jadeja',
            'A. Patel',
            'K. Yadav',
            'A. Singh',
            'J. Bumrah',
          ],
        },
        {
          code: 'AUS',
          name: 'Australia',
          players: [
            'T. Head',
            'M. Marsh',
            'J. Inglis',
            'G. Maxwell',
            'M. Stoinis',
            'T. David',
            'M. Wade',
            'P. Cummins',
            'M. Starc',
            'A. Zampa',
            'J. Hazlewood',
          ],
        },
      ],
      status: 'live',
      currentInnings: 1,
      lastSeq: 0,
      cycle: 1,
    });

    const balls = await Ball.find({ matchId: 'demo', cycle: 1 }).sort({ seq: 1 }).lean();
    demo.scorecard = computeScorecard(demo, balls);
    await demo.save();

    // Seed 2 opening deliveries if matchEngine is supplied so page load isn't empty
    if (matchEngine) {
      await matchEngine.recordBall('demo', { runs: 1, extraType: 'none', isWicket: false });
      await matchEngine.recordBall('demo', { runs: 4, extraType: 'none', isWicket: false });
    }
    console.log('[seed] Demo match seeded: demo');
  }

  // 3. Seed upcoming demo fixtures (clearly labeled as demo fixtures)
  const upcomingFixtures = [
    {
      matchId: 'demo-mi-csk',
      title: 'Mumbai Indians vs Chennai Super Kings (Demo Fixture)',
      venue: 'M. A. Chidambaram Stadium, Chennai',
      format: 'T20',
      oversLimit: 20,
      teams: [
        { code: 'MI', name: 'Mumbai Indians', players: [] },
        { code: 'CSK', name: 'Chennai Super Kings', players: [] },
      ],
      status: 'upcoming',
      isDemoFixture: true,
      scheduledTime: 'Upcoming Demo Fixture · 7:30 PM IST',
    },
    {
      matchId: 'demo-rcb-kkr',
      title: 'Royal Challengers vs Knight Riders (Demo Fixture)',
      venue: 'M. Chinnaswamy Stadium, Bengaluru',
      format: 'T20',
      oversLimit: 20,
      teams: [
        { code: 'RCB', name: 'Royal Challengers', players: [] },
        { code: 'KKR', name: 'Knight Riders', players: [] },
      ],
      status: 'upcoming',
      isDemoFixture: true,
      scheduledTime: 'Upcoming Demo Fixture · Tomorrow 7:30 PM IST',
    },
  ];

  for (const fixture of upcomingFixtures) {
    const exists = await Match.exists({ matchId: fixture.matchId });
    if (!exists) {
      await Match.create({ ...fixture, currentInnings: 1, lastSeq: 0, cycle: 1, scorecard: {} });
    }
  }
}
