const productService = require('../services/product.service');
const productImportService = require('../services/productImport.service');
const { success, error } = require('../utils/response');

async function getProducts(req, res, next) {
  try {
    const data = await productService.getProducts(req);
    return success(res, data);
  } catch (err) {
    next(err);
  }
}

async function getProductById(req, res, next) {
  try {
    const product = await productService.getProductById(req.params.id);
    if (!product) {
      return error(res, `Product with identifier ${req.params.id} not found`, 404);
    }
    return success(res, product);
  } catch (err) {
    next(err);
  }
}

async function getCategories(req, res, next) {
  try {
    const categories = await productService.getCategories();
    return success(res, categories);
  } catch (err) {
    next(err);
  }
}

async function getStatuses(req, res, next) {
  try {
    const statuses = await productService.getDistinctStatuses();
    return success(res, statuses);
  } catch (err) {
    next(err);
  }
}

async function createProduct(req, res, next) {
  try {
    const ipAddress = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '127.0.0.1';
    const userId = req.user ? req.user.id : null;
    const product = await productService.createProduct(req.body, userId, ipAddress);
    return success(res, product, 'Product created successfully', 201);
  } catch (err) {
    return error(res, err.message, 400);
  }
}

async function updateProduct(req, res, next) {
  try {
    const ipAddress = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '127.0.0.1';
    const userId = req.user ? req.user.id : null;
    const product = await productService.updateProduct(req.params.id, req.body, userId, ipAddress);
    return success(res, product, 'Product updated successfully');
  } catch (err) {
    return error(res, err.message, 400);
  }
}

async function toggleActive(req, res, next) {
  try {
    const ipAddress = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '127.0.0.1';
    const userId = req.user ? req.user.id : null;
    const isActive = req.body.is_active !== undefined ? req.body.is_active : true;
    const product = await productService.toggleProductStatus(req.params.id, isActive, userId, ipAddress);
    return success(res, product, `Product ${isActive ? 'activated' : 'deactivated'} successfully`);
  } catch (err) {
    return error(res, err.message, 400);
  }
}

async function deleteProduct(req, res, next) {
  try {
    const ipAddress = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '127.0.0.1';
    const userId = req.user ? req.user.id : null;
    const result = await productService.deleteProduct(req.params.id, userId, ipAddress);
    return success(res, result, 'Product removed successfully');
  } catch (err) {
    next(err);
  }
}

async function downloadTemplate(req, res, next) {
  try {
    const buffer = productImportService.generateTemplateWorkbook();
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="Araiya_Product_Master_Template.xlsx"');
    return res.send(buffer);
  } catch (err) {
    next(err);
  }
}

async function previewImport(req, res, next) {
  try {
    const mode = req.body?.mode || req.query?.mode || 'upsert';
    let rows = [];

    if (req.file && req.file.buffer) {
      const parsed = productImportService.parseSpreadsheet(req.file.buffer, req.file.originalname);
      rows = parsed.parsedRows;
    } else if (req.body?.file_base64) {
      const buffer = Buffer.from(req.body.file_base64, 'base64');
      const parsed = productImportService.parseSpreadsheet(buffer, req.body.filename || 'import.xlsx');
      rows = parsed.parsedRows;
    } else if (Array.isArray(req.body?.rows)) {
      rows = req.body.rows;
    } else {
      return error(res, 'No Excel file or spreadsheet data provided for import preview.', 400);
    }

    const preview = await productImportService.generatePreview(rows, mode);
    return success(res, preview, 'Import preview generated successfully');
  } catch (err) {
    return error(res, err.message, 400);
  }
}

async function commitImport(req, res, next) {
  try {
    const ipAddress = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '127.0.0.1';
    const userId = req.user ? req.user.id : null;
    const mode = req.body?.mode || req.query?.mode || 'upsert';
    let rows = [];

    if (req.file && req.file.buffer) {
      const parsed = productImportService.parseSpreadsheet(req.file.buffer, req.file.originalname);
      rows = parsed.parsedRows;
    } else if (req.body?.file_base64) {
      const buffer = Buffer.from(req.body.file_base64, 'base64');
      const parsed = productImportService.parseSpreadsheet(buffer, req.body.filename || 'import.xlsx');
      rows = parsed.parsedRows;
    } else if (Array.isArray(req.body?.rows)) {
      rows = req.body.rows;
    } else {
      return error(res, 'No Excel file or spreadsheet rows provided for import commit.', 400);
    }

    const result = await productImportService.commitImport({
      rows,
      mode,
      userId,
      ipAddress
    });

    return success(res, result, 'Product import committed successfully', 200);
  } catch (err) {
    return error(res, err.message, 400);
  }
}

module.exports = {
  getProducts,
  getProductById,
  getCategories,
  getStatuses,
  createProduct,
  updateProduct,
  toggleActive,
  deleteProduct,
  downloadTemplate,
  previewImport,
  commitImport
};
