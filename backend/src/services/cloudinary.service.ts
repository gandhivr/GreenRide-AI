import { v2 as cloudinary } from 'cloudinary';
import fs from 'fs';
import path from 'path';

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME || '',
  api_key: process.env.CLOUDINARY_API_KEY || '',
  api_secret: process.env.CLOUDINARY_API_SECRET || '',
});

export class CloudinaryService {
  /**
   * Upload image/document to Cloudinary (or fallback to local disk)
   */
  static async uploadFile(filePath: string, folder: string = 'greenride_verifications'): Promise<string> {
    const isCloudinaryConfigured =
      Boolean(process.env.CLOUDINARY_CLOUD_NAME) &&
      Boolean(process.env.CLOUDINARY_API_KEY) &&
      Boolean(process.env.CLOUDINARY_API_SECRET);

    if (isCloudinaryConfigured) {
      try {
        const result = await cloudinary.uploader.upload(filePath, {
          folder,
          resource_type: 'auto',
        });
        // Clean up local temp file if created by multer
        if (fs.existsSync(filePath)) {
          fs.unlinkSync(filePath);
        }
        return result.secure_url;
      } catch (error) {
        console.warn('[Cloudinary upload failed, falling back to local URL]:', error);
      }
    }

    // Local fallback to protected document endpoint
    const fileName = path.basename(filePath);
    return `/api/documents/serve?file=${fileName}`;
  }
}
