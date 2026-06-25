const { exec } = require('child_process');
const fs = require('fs');
const path = require('path');
const { query } = require('../db');
const logger = require('../utils/logger');

class BackupManager {
  constructor() {
    this.backupDir = path.join(__dirname, '../../backups');
    this.s3Bucket = process.env.BACKUP_S3_BUCKET;
    this.s3Region = process.env.BACKUP_S3_REGION || 'us-east-1';
    this.retentionDays = parseInt(process.env.BACKUP_RETENTION_DAYS) || 30;

    // Ensure backup directory exists
    if (!fs.existsSync(this.backupDir)) {
      fs.mkdirSync(this.backupDir, { recursive: true });
      logger.info('[BACKUP] Created backup directory:', this.backupDir);
    }
  }

  async createDatabaseBackup() {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const filename = `med-connect-${timestamp}.sql`;
    const filepath = path.join(this.backupDir, filename);

    try {
      // Create pg_dump command
      const dumpCommand = `pg_dump "${process.env.DATABASE_URL}" > "${filepath}"`;

      await this.executeCommand(dumpCommand);
      logger.info(`[BACKUP] Database backup created: ${filename}`);

      // Compress the backup
      const compressedPath = await this.compressFile(filepath);
      logger.info(`[BACKUP] Backup compressed: ${path.basename(compressedPath)}`);

      // Upload to S3 if configured
      if (this.s3Bucket) {
        await this.uploadToS3(compressedPath, path.basename(compressedPath));
        logger.info(`[BACKUP] Backup uploaded to S3: ${path.basename(compressedPath)}`);

        // Clean up local file after S3 upload
        fs.unlinkSync(compressedPath);
      }

      // Clean up old backups
      await this.cleanupOldBackups();

      return {
        filename: path.basename(compressedPath),
        size: fs.statSync(compressedPath).size,
        uploaded: !!this.s3Bucket,
      };
    } catch (error) {
      logger.error('[BACKUP] Failed to create database backup:', error);
      throw error;
    }
  }

  async compressFile(filepath) {
    const compressedPath = `${filepath}.gz`;
    const compressCommand = `gzip -c "${filepath}" > "${compressedPath}"`;

    await this.executeCommand(compressCommand);

    // Remove original uncompressed file
    fs.unlinkSync(filepath);

    return compressedPath;
  }

  async uploadToS3(filepath, key) {
    if (!process.env.BACKUP_S3_ACCESS_KEY || !process.env.BACKUP_S3_SECRET_KEY) {
      throw new Error('S3 credentials not configured');
    }

    const AWS = require('aws-sdk');
    const s3 = new AWS.S3({
      accessKeyId: process.env.BACKUP_S3_ACCESS_KEY,
      secretAccessKey: process.env.BACKUP_S3_SECRET_KEY,
      region: this.s3Region,
    });

    const fileStream = fs.createReadStream(filepath);
    const uploadParams = {
      Bucket: this.s3Bucket,
      Key: `database/${key}`,
      Body: fileStream,
      ContentType: 'application/gzip',
      Metadata: {
        'backup-date': new Date().toISOString(),
        'database': 'med-connect',
      },
    };

    return s3.upload(uploadParams).promise();
  }

  async cleanupOldBackups() {
    try {
      // Clean local backups
      const files = fs.readdirSync(this.backupDir);
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - this.retentionDays);

      for (const file of files) {
        const filePath = path.join(this.backupDir, file);
        const stats = fs.statSync(filePath);

        if (stats.mtime < cutoffDate) {
          fs.unlinkSync(filePath);
          logger.info(`[BACKUP] Cleaned up old backup: ${file}`);
        }
      }

      // Clean S3 backups if configured
      if (this.s3Bucket) {
        await this.cleanupS3Backups();
      }
    } catch (error) {
      logger.error('[BACKUP] Failed to cleanup old backups:', error);
    }
  }

  async cleanupS3Backups() {
    try {
      const AWS = require('aws-sdk');
      const s3 = new AWS.S3({
        accessKeyId: process.env.BACKUP_S3_ACCESS_KEY,
        secretAccessKey: process.env.BACKUP_S3_SECRET_KEY,
        region: this.s3Region,
      });

      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - this.retentionDays);

      const listParams = {
        Bucket: this.s3Bucket,
        Prefix: 'database/',
      };

      const objects = await s3.listObjectsV2(listParams).promise();

      if (objects.Contents && objects.Contents.length > 0) {
        const objectsToDelete = objects.Contents
          .filter(obj => obj.LastModified < cutoffDate)
          .map(obj => ({ Key: obj.Key }));

        if (objectsToDelete.length > 0) {
          await s3.deleteObjects({
            Bucket: this.s3Bucket,
            Delete: { Objects: objectsToDelete },
          }).promise();

          logger.info(`[BACKUP] Cleaned up ${objectsToDelete.length} old S3 backups`);
        }
      }
    } catch (error) {
      logger.error('[BACKUP] Failed to cleanup S3 backups:', error);
    }
  }

  async executeCommand(command) {
    return new Promise((resolve, reject) => {
      exec(command, (error, stdout, stderr) => {
        if (error) {
          reject(new Error(`Command failed: ${command}\n${error.message}\n${stderr}`));
        } else {
          resolve(stdout);
        }
      });
    });
  }

  async getBackupStatus() {
    try {
      const files = fs.readdirSync(this.backupDir);
      const backups = files.map(file => {
        const filepath = path.join(this.backupDir, file);
        const stats = fs.statSync(filepath);
        return {
          filename: file,
          size: stats.size,
          created: stats.mtime,
        };
      }).sort((a, b) => b.created - a.created);

      return {
        local_backups: backups,
        s3_enabled: !!this.s3Bucket,
        retention_days: this.retentionDays,
      };
    } catch (error) {
      logger.error('[BACKUP] Failed to get backup status:', error);
      throw error;
    }
  }
}

module.exports = BackupManager;