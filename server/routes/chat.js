const router = require('express').Router();
const fs = require('fs');
const path = require('path');
const Manual = require('../models/Manual');
const Product = require('../models/Product');
const Conversation = require('../models/Conversation');
const { authenticate } = require('../middleware/auth');
const { uploadImage } = require('../middleware/upload');
const { findRelevantChunks } = require('../services/ragService');
const { askAgent } = require('../services/aiAgent');

async function getOrCreateConversation(userId, productId) {
  let conv = await Conversation.findOne({ userId, productId });
  if (!conv) conv = await Conversation.create({ userId, productId, messages: [] });
  return conv;
}

router.post('/', authenticate, async (req, res) => {
  const { question, productId, isVoice = false } = req.body;
  if (!question || !productId) {
    return res.status(400).json({ error: 'question and productId are required' });
  }

  try {
    const product = await Product.findById(productId);
    if (!product) return res.status(404).json({ error: 'Product not found' });

    const manual = await Manual.findOne({ productId });
    const chunks = manual ? findRelevantChunks(manual.textChunks, question) : [];

    const conv = await getOrCreateConversation(req.user._id, productId);
    const { answer, suggestedQuestions, offerWebSearch } = await askAgent({
      question,
      chunks,
      conversationHistory: conv.messages
    });

    conv.messages.push({ role: 'user', content: question, isVoice: !!isVoice });
    conv.messages.push({ role: 'assistant', content: answer, suggestedQuestions });
    await conv.save();

    await Product.findByIdAndUpdate(productId, { $inc: { questionCount: 1 } });

    res.json({ answer, suggestedQuestions, offerWebSearch });
  } catch (err) {
    if (err.status === 429) {
      const retrySeconds = err.errorDetails?.find(d => d.retryDelay)?.retryDelay?.replace('s','') || 30;
      return res.status(429).json({ error: `AI rate limit reached — please wait ${retrySeconds} seconds and try again.` });
    }
    console.error(err);
    res.status(500).json({ error: 'Failed to get answer' });
  }
});

router.post('/image', authenticate, uploadImage.single('image'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No image uploaded' });
  const { question, productId } = req.body;
  if (!question || !productId) {
    return res.status(400).json({ error: 'question and productId are required' });
  }

  try {
    const product = await Product.findById(productId);
    if (!product) return res.status(404).json({ error: 'Product not found' });

    const manual = await Manual.findOne({ productId });
    const chunks = manual ? findRelevantChunks(manual.textChunks, question) : [];

    const imageBuffer = fs.readFileSync(req.file.path);
    const imageBase64 = imageBuffer.toString('base64');
    const imageMimeType = req.file.mimetype;

    const conv = await getOrCreateConversation(req.user._id, productId);
    const { answer, suggestedQuestions } = await askAgent({
      question,
      chunks,
      imageBase64,
      imageMimeType,
      conversationHistory: conv.messages
    });

    const imageUrl = `/uploads/images/${req.file.filename}`;
    conv.messages.push({ role: 'user', content: question, imageUrl });
    conv.messages.push({ role: 'assistant', content: answer, suggestedQuestions });
    await conv.save();

    await Product.findByIdAndUpdate(productId, { $inc: { questionCount: 1 } });

    res.json({ answer, suggestedQuestions, imageUrl });
  } catch (err) {
    if (err.status === 429) {
      const retrySeconds = err.errorDetails?.find(d => d.retryDelay)?.retryDelay?.replace('s','') || 30;
      return res.status(429).json({ error: `AI rate limit reached — please wait ${retrySeconds} seconds and try again.` });
    }
    console.error('[image-chat] status:', err.status, '| message:', err.message);
    res.status(500).json({ error: err.message || 'Failed to process image question' });
  }
});

router.get('/history/:productId', authenticate, async (req, res) => {
  try {
    const conv = await Conversation.findOne({
      userId: req.user._id,
      productId: req.params.productId
    });
    res.json({ messages: conv ? conv.messages : [] });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch history' });
  }
});

router.post('/web-search', authenticate, async (req, res) => {
  const { question, productId } = req.body;
  if (!question || !productId) {
    return res.status(400).json({ error: 'question and productId are required' });
  }
  try {
    const { webSearchAgent } = require('../services/aiAgent');
    const { answer, sources } = await webSearchAgent(question);
    const conv = await getOrCreateConversation(req.user._id, productId);
    conv.messages.push({ role: 'user', content: question });
    conv.messages.push({ role: 'assistant', content: answer });
    await conv.save();
    await Product.findByIdAndUpdate(productId, { $inc: { questionCount: 1 } });
    res.json({ answer, sources });
  } catch (err) {
    console.error('[web-search]', err.status, err.message);
    res.status(500).json({ error: 'Web search failed. Please try again.' });
  }
});

router.post('/feedback', authenticate, async (req, res) => {
  const { productId, messageIndex, feedback } = req.body;
  if (!productId || messageIndex === undefined || !['up', 'down'].includes(feedback)) {
    return res.status(400).json({ error: 'productId, messageIndex, and feedback (up/down) required' });
  }
  try {
    const conv = await Conversation.findOne({ userId: req.user._id, productId });
    if (!conv || !conv.messages[messageIndex]) {
      return res.status(404).json({ error: 'Message not found' });
    }
    conv.messages[messageIndex].feedback = feedback;
    await conv.save();
    res.json({ message: 'Feedback saved' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to save feedback' });
  }
});

module.exports = router;
