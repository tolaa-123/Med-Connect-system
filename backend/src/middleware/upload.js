const multer = require('multer');
const path = require('path');
const crypto = require('crypto');
const { AppError } = require('./errorHandler');

const storage = multer.memoryStorage();

// Whitelist of allowed MIME types mapped to extensions
const MIME_TYPE_MAP = {
  'image/jpeg': ['.jpg', '.jpeg'],
  'image/jpg': ['.jpg', '.jpeg'],
  'image/png': ['.png'],
  'image/webp': ['.webp'],
  'application/pdf': ['.pdf'],
};

const ALLOWED_MIME_TYPES = Object.keys(MIME_TYPE_MAP);

const fileFilter = (req, file, cb) => {
  // Check MIME type
  if (!ALLOWED_MIME_TYPES.includes(file.mimetype)) {
    return cb(new AppError(`File type ${file.mimetype} not allowed. Allowed types: JPEG, PNG, WebP, PDF`, 400), false);
  }

  // Check file extension
  const ext = path.extname(file.originalname).toLowerCase();
  const allowedExts = MIME_TYPE_MAP[file.mimetype];
  if (!allowedExts.includes(ext)) {
    return cb(new AppError(`File extension ${ext} does not match MIME type ${file.mimetype}`, 400), false);
  }

  // Validate filename - prevent path traversal
  const basename = path.basename(file.originalname);
  if (basename !== file.originalname || /[<>:"|?*]/.test(basename)) {
    return cb(new AppError('Invalid filename - contains prohibited characters', 400), false);
  }

  cb(null, true);
};

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: parseInt(process.env.MAX_FILE_SIZE) || 5 * 1024 * 1024, // 5MB default
    files: 1,
  },
});

/**
 * Middleware to sanitize uploaded file data
 * Must be used after upload middleware
 */
const sanitizeUploadedFile = (req, res, next) => {
  if (!req.file) {
    return next();
  }

  // Generate safe filename: hash + extension
  const ext = path.extname(req.file.originalname);
  const hash = crypto.randomBytes(8).toString('hex');
  req.file.safeName = `${hash}${ext}`;

  // Add CDN recommendation
  if (!process.env.CDN_PROVIDER) {
    console.warn('[UPLOAD] No CDN configured. For production, migrate to S3/Cloudinary/Azure Blob Storage');
  }

  next();
};

module.exports = upload;
module.exports.sanitizeUploadedFile = sanitizeUploadedFile;
