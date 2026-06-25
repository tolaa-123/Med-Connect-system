const { v4: uuidv4 } = require('uuid');
const { createClient } = require('@supabase/supabase-js');
const { AppError } = require('../middleware/errorHandler');

const STORAGE_PREFIX = 'storage://';

const getClient = () => {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !key) {
    throw new AppError('Cloud storage is not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.', 500);
  }

  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
};

const parseStorageRef = (storageRef) => {
  if (!storageRef || !storageRef.startsWith(STORAGE_PREFIX)) return null;
  const clean = storageRef.slice(STORAGE_PREFIX.length);
  const firstSlash = clean.indexOf('/');
  if (firstSlash <= 0) return null;
  return {
    bucket: clean.slice(0, firstSlash),
    path: clean.slice(firstSlash + 1),
  };
};

const uploadFileToStorage = async (file, folder = 'uploads') => {
  if (!file || !file.buffer) throw new AppError('Invalid upload file', 400);

  const bucket = process.env.SUPABASE_STORAGE_BUCKET || 'med-connect-private';
  const ext = (file.originalname || '').split('.').pop()?.toLowerCase() || 'bin';
  const key = `${folder}/${uuidv4()}.${ext}`;

  const supabase = getClient();
  const { error } = await supabase.storage
    .from(bucket)
    .upload(key, file.buffer, {
      contentType: file.mimetype || 'application/octet-stream',
      upsert: false,
    });

  if (error) {
    throw new AppError(`Cloud upload failed: ${error.message}`, 500);
  }

  return `${STORAGE_PREFIX}${bucket}/${key}`;
};

const getSignedFileUrl = async (storageRef, expiresIn = 3600) => {
  const parsed = parseStorageRef(storageRef);
  if (!parsed) return storageRef;

  const supabase = getClient();
  const { data, error } = await supabase.storage
    .from(parsed.bucket)
    .createSignedUrl(parsed.path, expiresIn);

  if (error) {
    throw new AppError(`Failed to generate signed URL: ${error.message}`, 500);
  }

  return data.signedUrl;
};

module.exports = { uploadFileToStorage, getSignedFileUrl, parseStorageRef, STORAGE_PREFIX };
