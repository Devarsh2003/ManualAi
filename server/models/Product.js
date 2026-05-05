const mongoose = require('mongoose');

const productSchema = new mongoose.Schema({
  ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  name: { type: String, required: true, trim: true },
  category: {
    type: String,
    enum: ['Home Appliance', 'Vehicle', 'Electronics', 'Industrial', 'Other'],
    default: 'Other'
  },
  description: { type: String, trim: true, default: '' },
  questionCount: { type: Number, default: 0 },
  createdAt: { type: Date, default: Date.now }
});

productSchema.index({ name: 'text', description: 'text' });

module.exports = mongoose.model('Product', productSchema);
