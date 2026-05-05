const mongoose = require('mongoose');

const chunkSchema = new mongoose.Schema({
  text: String,
  page: Number,
  index: Number
}, { _id: false });

const manualSchema = new mongoose.Schema({
  productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
  filename: { type: String, required: true },
  originalName: { type: String, required: true },
  fileType: { type: String, enum: ['pdf', 'markdown'], default: 'pdf' },
  textChunks: [chunkSchema],
  totalPages: { type: Number, default: 0 },
  chunkCount: { type: Number, default: 0 },
  fileSize: { type: Number, default: 0 },
  uploadedAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('Manual', manualSchema);
