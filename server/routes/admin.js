const router = require('express').Router();
const User = require('../models/User');
const Product = require('../models/Product');
const Manual = require('../models/Manual');
const Conversation = require('../models/Conversation');
const { authenticate, requireRole } = require('../middleware/auth');
const { sendEmail } = require('../services/emailService');

router.use(authenticate, requireRole('admin'));

router.get('/users', async (req, res) => {
  try {
    const { role, search, page = 1, limit = 20 } = req.query;
    const query = {};
    if (role) query.role = role;
    if (search) {
      query.$or = [
        { name: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } }
      ];
    }
    const users = await User.find(query)
      .select('-password -googleId')
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(Number(limit));
    const total = await User.countDocuments(query);
    res.json({ users, total, pages: Math.ceil(total / limit) });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch users' });
  }
});

router.get('/users/:id', async (req, res) => {
  try {
    const user = await User.findById(req.params.id).select('-password -googleId');
    if (!user) return res.status(404).json({ error: 'User not found' });
    const products = user.role === 'owner'
      ? await Product.find({ ownerId: user._id })
      : [];
    res.json({ user, products });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch user' });
  }
});

router.put('/users/:id', async (req, res) => {
  if (req.params.id === req.user._id.toString()) {
    return res.status(403).json({ error: 'You cannot modify your own account' });
  }
  try {
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ error: 'User not found' });
    if (user.role === 'admin') return res.status(403).json({ error: 'Cannot modify admin accounts' });

    const prevActive = user.isActive;
    if (req.body.isActive !== undefined) user.isActive = req.body.isActive;
    if (req.body.role && ['customer', 'owner'].includes(req.body.role)) user.role = req.body.role;
    const reason = (req.body.reason || '').trim();
    if (reason) user.banReason = reason;
    await user.save();

    if (prevActive !== user.isActive) {
      const subject = user.isActive
        ? 'ManualAI — Your account has been reinstated'
        : 'ManualAI — Your account has been suspended';
      const reasonLine = reason ? `<p><strong>Reason:</strong> ${reason}</p>` : '';
      const html = user.isActive
        ? `<p>Your ManualAI account has been reinstated. You can log in again.</p>`
        : `<p>Your ManualAI account has been suspended by an administrator.</p>${reasonLine}<p>Contact support if you believe this is an error.</p>`;
      try {
        await sendEmail({ to: user.email, subject, html });
      } catch (emailErr) {
        console.error('[admin-email]', emailErr.message);
      }
    }

    res.json({ user: user.toSafeObject() });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update user' });
  }
});

router.get('/products', async (req, res) => {
  try {
    const { ownerSearch, sort = 'questions' } = req.query;
    let products = await Product.find()
      .populate('ownerId', 'name email')
      .sort(sort === 'name' ? { name: 1 } : { questionCount: -1 });

    if (ownerSearch) {
      const term = ownerSearch.toLowerCase();
      products = products.filter(p =>
        p.ownerId?.name?.toLowerCase().includes(term) ||
        p.ownerId?.email?.toLowerCase().includes(term)
      );
    }

    const manualIds = await Manual.distinct('productId');
    const manualSet = new Set(manualIds.map(id => id.toString()));
    products = products.map(p => ({ ...p.toObject(), hasManual: manualSet.has(p._id.toString()) }));

    res.json({ products });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch products' });
  }
});

router.get('/stats', async (req, res) => {
  try {
    const [totalUsers, owners, customers, totalProducts, totalManuals, totalConversations] =
      await Promise.all([
        User.countDocuments(),
        User.countDocuments({ role: 'owner' }),
        User.countDocuments({ role: 'customer' }),
        Product.countDocuments(),
        Manual.countDocuments(),
        Conversation.countDocuments()
      ]);

    const topProducts = await Product.find()
      .sort({ questionCount: -1 })
      .limit(5)
      .populate('ownerId', 'name');

    res.json({
      stats: { totalUsers, owners, customers, totalProducts, totalManuals, totalConversations },
      topProducts
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch stats' });
  }
});

module.exports = router;
