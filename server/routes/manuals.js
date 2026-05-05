const router = require('express').Router();
const path = require('path');
const Manual = require('../models/Manual');
const Product = require('../models/Product');
const { authenticate, requireRole } = require('../middleware/auth');
const { uploadPdf } = require('../middleware/upload');
const { parseFile } = require('../services/pdfParser');

router.post('/upload', authenticate, requireRole('owner'), uploadPdf.single('manual'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
  const { productId } = req.body;
  if (!productId) return res.status(400).json({ error: 'productId is required' });

  try {
    const product = await Product.findOne({ _id: productId, ownerId: req.user._id });
    if (!product) return res.status(404).json({ error: 'Product not found' });

    const { chunks, totalPages, fileType } = await parseFile(req.file.path, req.file.originalname);

    await Manual.deleteMany({ productId });

    const manual = await Manual.create({
      productId,
      filename: req.file.filename,
      originalName: req.file.originalname,
      fileType,
      textChunks: chunks,
      totalPages,
      chunkCount: chunks.length,
      fileSize: req.file.size
    });

    res.status(201).json({
      manual: {
        _id: manual._id,
        productId: manual.productId,
        originalName: manual.originalName,
        fileType: manual.fileType,
        totalPages: manual.totalPages,
        fileSize: manual.fileSize,
        chunkCount: chunks.length,
        uploadedAt: manual.uploadedAt
      }
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to process manual' });
  }
});

router.get('/:productId', async (req, res) => {
  try {
    const manual = await Manual.findOne({ productId: req.params.productId }).select('-textChunks');
    if (!manual) return res.status(404).json({ error: 'No manual found for this product' });
    res.json({ manual });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch manual' });
  }
});

router.delete('/:id', authenticate, requireRole('owner'), async (req, res) => {
  try {
    const manual = await Manual.findById(req.params.id).populate('productId');
    if (!manual) return res.status(404).json({ error: 'Manual not found' });
    if (String(manual.productId.ownerId) !== String(req.user._id)) {
      return res.status(403).json({ error: 'Not authorized' });
    }
    await manual.deleteOne();
    res.json({ message: 'Manual deleted' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete manual' });
  }
});

module.exports = router;
