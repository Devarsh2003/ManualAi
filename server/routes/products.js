const router = require('express').Router();
const Product = require('../models/Product');
const Manual = require('../models/Manual');
const Conversation = require('../models/Conversation');
const { authenticate, optionalAuthenticate, requireRole } = require('../middleware/auth');

router.get('/', optionalAuthenticate, async (req, res) => {
  try {
    const { search, category, page = 1, limit = 20 } = req.query;
    const query = {};
    if (category && category !== 'All') query.category = category;
    if (search) {
      query.$or = [
        { name: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } }
      ];
    }
    const products = await Product.find(query)
      .populate('ownerId', 'name email')
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(Number(limit));
    const total = await Product.countDocuments(query);

    if (req.user?.role === 'customer' && products.length > 0) {
      const productIds = products.map(p => p._id);
      const conversations = await Conversation.find({
        userId: req.user._id,
        productId: { $in: productIds }
      });
      const countMap = {};
      conversations.forEach(conv => {
        countMap[conv.productId.toString()] = conv.messages.filter(m => m.role === 'user').length;
      });
      const productsWithUserCount = products.map(p => ({
        ...p.toObject(),
        userQuestionCount: countMap[p._id.toString()] || 0
      }));
      return res.json({ products: productsWithUserCount, total, pages: Math.ceil(total / limit) });
    }

    res.json({ products, total, pages: Math.ceil(total / limit) });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch products' });
  }
});

router.get('/owner/mine', authenticate, requireRole('owner'), async (req, res) => {
  try {
    const products = await Product.find({ ownerId: req.user._id }).sort({ createdAt: -1 });
    res.json({ products });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch products' });
  }
});

router.post('/generate-description', authenticate, requireRole('owner'), async (req, res) => {
  const { name, category } = req.body;
  if (!name || !name.trim()) {
    return res.status(400).json({ error: 'Product name is required to generate a description' });
  }
  try {
    const { generateDescription } = require('../services/aiAgent');
    const description = await generateDescription(name.trim(), category || 'Other');
    res.json({ description });
  } catch (err) {
    res.status(500).json({ error: 'Failed to generate description' });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const product = await Product.findById(req.params.id).populate('ownerId', 'name email');
    if (!product) return res.status(404).json({ error: 'Product not found' });
    const manual = await Manual.findOne({ productId: product._id }).select('-textChunks');
    res.json({ product, manual: manual || null });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch product' });
  }
});

router.post('/', authenticate, requireRole('owner'), async (req, res) => {
  const { name, category, description } = req.body;
  if (!name) return res.status(400).json({ error: 'Product name is required' });
  try {
    const product = await Product.create({
      ownerId: req.user._id, name, category, description
    });
    res.status(201).json({ product });
  } catch (err) {
    res.status(500).json({ error: 'Failed to create product' });
  }
});

router.put('/:id', authenticate, requireRole('owner'), async (req, res) => {
  try {
    const product = await Product.findOne({ _id: req.params.id, ownerId: req.user._id });
    if (!product) return res.status(404).json({ error: 'Product not found' });
    const { name, category, description } = req.body;
    if (name) product.name = name;
    if (category) product.category = category;
    if (description !== undefined) product.description = description;
    await product.save();
    res.json({ product });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update product' });
  }
});

router.delete('/:id', authenticate, requireRole('owner'), async (req, res) => {
  try {
    const product = await Product.findOneAndDelete({ _id: req.params.id, ownerId: req.user._id });
    if (!product) return res.status(404).json({ error: 'Product not found' });
    await Manual.deleteMany({ productId: req.params.id });
    res.json({ message: 'Product deleted' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete product' });
  }
});

module.exports = router;
