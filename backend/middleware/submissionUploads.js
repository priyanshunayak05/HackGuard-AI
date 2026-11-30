import multer from 'multer';
import { getLLMConfig } from '../llm/config.js';

// Optional files that come with a submission: one PDF ("pdf") and up to 5 images ("images").
// Files stay in memory only; the tools read them and only the tool results are saved.
const MAX_IMAGES = 5;
const limits = getLLMConfig();

const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
        fileSize: Math.max(limits.maxPdfBytes, limits.maxImageBytes),
        files: 1 + MAX_IMAGES
    },
    fileFilter(req, file, cb) {
        if (file.fieldname === 'pdf' && file.mimetype === 'application/pdf') return cb(null, true);
        if (file.fieldname === 'images' && file.mimetype.startsWith('image/')) return cb(null, true);
        const error = new Error(
            file.fieldname === 'pdf' ? 'The document must be a PDF file.' : 'Screenshots must be image files.'
        );
        error.userMessage = error.message;
        return cb(error);
    }
}).fields([
    { name: 'pdf', maxCount: 1 },
    { name: 'images', maxCount: MAX_IMAGES }
]);

const mb = (bytes) => Math.round(bytes / 1024 / 1024);

export default function submissionUploads(req, res, next) {
    upload(req, res, (err) => {
        if (err) {
            if (err instanceof multer.MulterError) {
                if (err.code === 'LIMIT_FILE_SIZE') {
                    return res.status(413).json({
                        message: `A file is too large (PDF max ${mb(limits.maxPdfBytes)} MB, images max ${mb(limits.maxImageBytes)} MB).`
                    });
                }
                if (err.code === 'LIMIT_UNEXPECTED_FILE') {
                    return res.status(400).json({ message: `Attach one PDF and up to ${MAX_IMAGES} images.` });
                }
                return res.status(400).json({ message: 'Invalid file upload.' });
            }
            return res.status(400).json({ message: err.userMessage || 'File upload failed.' });
        }

        const pdf = req.files?.pdf?.[0];
        if (pdf && pdf.size > limits.maxPdfBytes) {
            return res.status(413).json({ message: `The PDF is too large (max ${mb(limits.maxPdfBytes)} MB).` });
        }
        for (const image of req.files?.images || []) {
            if (image.size > limits.maxImageBytes) {
                return res.status(413).json({ message: `"${image.originalname}" is too large (max ${mb(limits.maxImageBytes)} MB).` });
            }
        }

        return next();
    });
}
