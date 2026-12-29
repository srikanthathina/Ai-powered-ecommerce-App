const express = require('express');
const multer = require('multer');
const cloudinary = require('../config/cloudinary');
const { protect, authorize } = require('../middleware/auth');

const router = express.Router();
const allowedTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 10 },
  fileFilter(_req, file, callback) {
    if (!allowedTypes.has(file.mimetype)) {
      return callback(Object.assign(new Error('Only JPEG, PNG, and WebP images are allowed'), { statusCode: 415 }));
    }
    callback(null, true);
  },
});

function requireCloudinary(_req, res, next) {
  if (!process.env.CLOUDINARY_CLOUD_NAME || !process.env.CLOUDINARY_API_KEY || !process.env.CLOUDINARY_API_SECRET) {
    return res.status(503).json({ success: false, message: 'Cloudinary credentials are not configured' });
  }
  next();
}

function hasValidImageSignature(file) {
  const buffer = file.buffer;
  if (file.mimetype === 'image/jpeg') return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  if (file.mimetype === 'image/png') return buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  if (file.mimetype === 'image/webp') return buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP';
  return false;
}

router.post('/images', protect, authorize('admin'), requireCloudinary, upload.array('images', 10), async (req, res, next) => {
  if (!req.files?.length) return res.status(400).json({ success: false, message: 'At least one image is required' });
  if (req.files.some((file) => !hasValidImageSignature(file))) {
    return res.status(415).json({ success: false, message: 'An uploaded file does not match its image type' });
  }
  try {
    const images = await Promise.all(req.files.map((file) => new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        { folder: 'ai-ecommerce/products', resource_type: 'image', allowed_formats: ['jpg', 'jpeg', 'png', 'webp'] },
        (error, result) => {
          if (error) return reject(error);
          if (!result?.secure_url || !result.public_id) return reject(new Error('Cloudinary returned an incomplete image result'));
          resolve({ url: result.secure_url, publicId: result.public_id });
        },
      );
      stream.end(file.buffer);
    })));
    res.status(201).json({ success: true, data: images });
  } catch (error) { next(error); }
});

module.exports = router;
