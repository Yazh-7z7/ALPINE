// Kept out of ViewerRouter.tsx so that file only exports components (Fast Refresh)

export type ViewerType = 'pdf' | 'text' | 'docx' | 'ppt' | 'image' | 'unknown';

/**
 * Get viewer type from MIME type
 */
export const getViewerType = (mimeType: string): ViewerType => {
    const mimeMap: Record<string, ViewerType> = {
        'application/pdf': 'pdf',
        'text/plain': 'text',
        'application/msword': 'docx',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
        'application/vnd.ms-powerpoint': 'ppt',
        'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'ppt',
        // Image types
        'image/jpeg': 'image',
        'image/jpg': 'image',
        'image/png': 'image',
        'image/gif': 'image',
        'image/webp': 'image',
        'image/bmp': 'image',
        'image/svg+xml': 'image',
        'image/tiff': 'image',
        'image/x-icon': 'image',
        'image/avif': 'image',
        'image/heic': 'image',
        'image/heif': 'image',
    };
    return mimeMap[mimeType] || 'unknown';
};

/**
 * Get viewer type from file extension
 */
export const getViewerTypeFromExtension = (fileName: string): ViewerType => {
    const ext = fileName.split('.').pop()?.toLowerCase();
    const extMap: Record<string, ViewerType> = {
        'pdf': 'pdf',
        'txt': 'text',
        'doc': 'docx',
        'docx': 'docx',
        'ppt': 'ppt',
        'pptx': 'ppt',
        // Image extensions
        'jpg': 'image',
        'jpeg': 'image',
        'jfif': 'image',  // JPEG File Interchange Format
        'jpe': 'image',
        'png': 'image',
        'gif': 'image',
        'webp': 'image',
        'bmp': 'image',
        'svg': 'image',
        'ico': 'image',
        'tiff': 'image',
        'tif': 'image',
        'avif': 'image',
        'heic': 'image',
        'heif': 'image',
    };
    return extMap[ext || ''] || 'unknown';
};
