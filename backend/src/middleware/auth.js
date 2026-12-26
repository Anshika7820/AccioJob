import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/User.js';

export function signToken(user) {
  const id = user.id || user._id?.toString();
  return jwt.sign(
    {
      sub: id,
      email: user.email,
      name: user.name,
      role: user.role,
    },
    env.jwtSecret,
    { expiresIn: '7d' }
  );
}

async function resolveUserFromHeader(authHeader) {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.slice(7).trim();
  if (!token) return null;

  const decoded = jwt.verify(token, env.jwtSecret);
  const user = await User.findById(decoded.sub).select('email name role isDemoAccount');
  if (!user) return null;
  return user.toSafeJSON();
}

export async function requireAuth(req, res, next) {
  try {
    const user = await resolveUserFromHeader(req.headers.authorization);
    if (!user) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    req.user = user;
    return next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}

export async function optionalAuth(req, res, next) {
  try {
    req.user = await resolveUserFromHeader(req.headers.authorization);
  } catch {
    req.user = null;
  }
  return next();
}

export function requireAdmin(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  if (req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Admin role required' });
  }
  return next();
}

export function requireFullAdmin(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  if (req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Admin role required' });
  }
  if (req.user.isDemoAccount) {
    return res.status(403).json({
      error: 'Recruiter Demo Admin cannot modify permanent roles or delete accounts',
    });
  }
  return next();
}
