const router = require('express').Router();
const crypto = require('crypto');
const passport = require('passport');
const User = require('../models/User');
const { authenticate, issueToken } = require('../middleware/auth');
const { sendEmail } = require('../services/emailService');

router.post('/register', async (req, res) => {
  const { name, email, password, role } = req.body;
  if (!name || !email || !password) {
    return res.status(400).json({ error: 'Name, email, and password are required' });
  }
  if (password.length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters' });
  }
  const allowed = ['customer', 'owner'];
  const userRole = allowed.includes(role) ? role : 'customer';

  try {
    const existing = await User.findOne({ email });
    if (existing) return res.status(409).json({ error: 'Email already registered' });

    const user = await User.create({ name, email, password, role: userRole, authMethod: 'local' });
    const token = issueToken(user);
    res.status(201).json({ token, user: user.toSafeObject() });
  } catch (err) {
    res.status(500).json({ error: 'Registration failed' });
  }
});

router.post('/login', (req, res, next) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required' });
  }
  passport.authenticate('local', { session: false }, (err, user, info) => {
    if (err) return next(err);
    if (!user) return res.status(401).json({ error: info?.message || 'Invalid credentials' });
    const token = issueToken(user);
    res.json({ token, user: user.toSafeObject() });
  })(req, res, next);
});

router.get('/google', (req, res, next) => {
  const role = ['customer', 'owner'].includes(req.query.role) ? req.query.role : 'customer';
  req.session.pendingRole = role;
  req.session.save(() => {
    passport.authenticate('google', { scope: ['profile', 'email'], session: false })(req, res, next);
  });
});

router.get('/google/callback',
  passport.authenticate('google', { session: false, failureRedirect: '/auth.html?error=oauth' }),
  async (req, res) => {
    const pendingRole = req.session.pendingRole || 'customer';
    delete req.session.pendingRole;

    if (pendingRole === 'owner' && req.user.role === 'customer') {
      await User.findByIdAndUpdate(req.user._id, { role: 'owner' });
      req.user.role = 'owner';
    }

    const token = issueToken(req.user);
    res.redirect(`/auth.html?token=${token}&role=${req.user.role}`);
  }
);

router.get('/me', authenticate, (req, res) => {
  res.json({ user: req.user.toSafeObject() });
});

router.post('/logout', (req, res) => {
  res.json({ message: 'Logged out successfully' });
});

router.put('/me', authenticate, async (req, res) => {
  const { name } = req.body;
  if (!name || !name.trim()) return res.status(400).json({ error: 'Name is required' });
  try {
    req.user.name = name.trim();
    await req.user.save();
    res.json({ user: req.user.toSafeObject() });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update profile' });
  }
});

router.post('/change-password', authenticate, async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  if (!currentPassword || !newPassword) {
    return res.status(400).json({ error: 'Both fields are required' });
  }
  if (newPassword.length < 6) {
    return res.status(400).json({ error: 'New password must be at least 6 characters' });
  }
  try {
    const user = await User.findById(req.user._id);
    if (user.authMethod !== 'local') {
      return res.status(400).json({ error: 'Password change not available for Google accounts' });
    }
    const match = await user.comparePassword(currentPassword);
    if (!match) return res.status(401).json({ error: 'Current password is incorrect' });
    user.password = newPassword;
    await user.save();
    res.json({ message: 'Password updated successfully' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update password' });
  }
});

router.post('/forgot-password', async (req, res) => {
  const { email } = req.body;
  if (!email) return res.status(400).json({ error: 'Email is required' });
  try {
    const user = await User.findOne({ email });
    if (!user || user.authMethod !== 'local') {
      return res.json({ message: 'If that email exists, a reset link was sent.' });
    }
    const token = crypto.randomBytes(32).toString('hex');
    user.resetToken = token;
    user.resetTokenExpiry = Date.now() + 3600000;
    await user.save();
    const resetUrl = `${process.env.CLIENT_URL || 'http://localhost:3000'}/auth.html?reset=${token}`;
    await sendEmail({
      to: user.email,
      subject: 'ManualAI — Reset your password',
      html: `<p>Click the link below to reset your password. It expires in 1 hour.</p>
             <p><a href="${resetUrl}">${resetUrl}</a></p>
             <p>If you didn't request this, ignore this email.</p>`
    });
    res.json({ message: 'If that email exists, a reset link was sent.' });
  } catch (err) {
    console.error('[forgot-password]', err.message);
    res.status(500).json({ error: 'Failed to send reset email' });
  }
});

router.post('/reset-password', async (req, res) => {
  const { token, newPassword } = req.body;
  if (!token || !newPassword) return res.status(400).json({ error: 'Token and new password required' });
  if (newPassword.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters' });
  try {
    const user = await User.findOne({ resetToken: token, resetTokenExpiry: { $gt: Date.now() } });
    if (!user) return res.status(400).json({ error: 'Invalid or expired reset link' });
    user.password = newPassword;
    user.resetToken = undefined;
    user.resetTokenExpiry = undefined;
    await user.save();
    res.json({ message: 'Password reset successfully. You can now log in.' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to reset password' });
  }
});

module.exports = router;
