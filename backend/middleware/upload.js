const multer = require('multer');
const path = require('path');

const storage = multer.memoryStorage();

const uploadExcel = multer({
  storage,
  limits: {
    fileSize: 10 * 1024 * 1024 // 10 MB maximum
  },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const allowed = ['.xlsx', '.xls', '.csv'];
    if (allowed.includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error(`Invalid file extension '${ext}'. Only .xlsx, .xls, and .csv files are supported.`));
    }
  }
}).single('file');

/**
 * Middleware wrapper that catches multer errors cleanly (like oversized files or wrong extensions)
 */
function handleExcelUpload(req, res, next) {
  uploadExcel(req, res, (err) => {
    if (err) {
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          return res.status(400).json({
            success: false,
            error: {
              code: 'FILE_TOO_LARGE',
              message: 'Uploaded file exceeds the maximum allowed size of 10 MB.'
            }
          });
        }
        return res.status(400).json({
          success: false,
          error: {
            code: 'UPLOAD_ERROR',
            message: `File upload error: ${err.message}`
          }
        });
      }
      return res.status(400).json({
        success: false,
        error: {
          code: 'INVALID_FILE_TYPE',
          message: err.message
        }
      });
    }
    next();
  });
}

module.exports = {
  handleExcelUpload
};
