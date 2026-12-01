import bcrypt from 'bcryptjs';
import User from '../models/User.js';

export const ensureAdminUser = async () => {
  const adminEmail = String(process.env.ADMIN_SEED_EMAIL || '')
    .toLowerCase()
    .trim();
  const adminPassword = String(process.env.ADMIN_SEED_PASSWORD || '');

  if (!adminEmail || !adminPassword) {
    return;
  }

  const passwordHash = await bcrypt.hash(adminPassword, 10);
  const existing = await User.findOne({ email: adminEmail });

  if (!existing) {
    await User.create({
      email: adminEmail,
      name: 'Admin',
      passwordHash,
      role: 'admin',
      emailVerified: true,
      provider: 'password',
    });
    return;
  }

  existing.role = 'admin';
  existing.emailVerified = true;
  existing.passwordHash = passwordHash;
  await existing.save();
};
