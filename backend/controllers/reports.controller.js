const reportService = require('../services/report.service');
const { success } = require('../utils/response');

const HEADER_LABELS = {
  item_type: 'Item Type',
  code: 'Item Code / SKU',
  item_name: 'Item Name',
  category: 'Category',
  current_stock: 'Current Stock',
  unit: 'UOM',
  unit_rate: 'Unit Rate',
  unit_cost: 'Unit Cost',
  total_valuation: 'Total Value (₹)',
  transaction_number: 'Transaction #',
  transaction_type: 'Transaction Type',
  quantity: 'Quantity',
  location_from: 'From Location',
  location_to: 'To Location',
  reason: 'Reason / Remarks',
  performed_by: 'Performed By',
  created_at: 'Date & Time',
  recorded_at: 'Recorded At',
  batch_number: 'Batch #',
  product_name: 'Product Name',
  planned_quantity: 'Planned Quantity',
  actual_quantity: 'Actual Quantity',
  yield_percentage: 'Yield (%)',
  chemist_name: 'Chemist',
  production_date: 'Production Date',
  wastage_number: 'Wastage #',
  approval_status: 'Approval Status',
  reported_by: 'Reported By',
  po_number: 'PO #',
  supplier_name: 'Supplier Name',
  order_date: 'Order Date',
  expected_date: 'Expected Date',
  total_amount: 'Total Amount (INR)',
  created_by: 'Created By',
  contact_person: 'Contact Person',
  email: 'Email',
  phone: 'Phone',
  categories_supplied: 'Categories Supplied',
  rating: 'Rating (out of 5)',
  total_pos: 'Total POs',
  active_lots: 'Active Lots',
  variance: 'Variance Qty',
  auditor: 'Auditor',
  lot_number: 'Lot #',
  expiry_date: 'Expiry Date',
  days_to_expiry: 'Days to Expiry',
  expiry_risk_level: 'Risk Level',
  min_stock_alert: 'Min Threshold',
  shortage_qty: 'Shortage Qty',
  stock_status: 'Stock Status',
  status: 'Status'
};

async function getReport(req, res, next) {
  try {
    const { type } = req.params;
    const filters = {
      startDate: req.query.startDate,
      endDate: req.query.endDate,
      category: req.query.category,
      status: req.query.status,
      search: req.query.search
    };
    const reportData = await reportService.generateReport(type, filters);
    const payload = Array.isArray(reportData) ? { rows: reportData } : reportData;

    // Handle Direct CSV Export Request
    if (req.query.export === 'csv') {
      const rows = payload.rows || [];
      const lines = [];

      // Row 1: Title in Column B
      lines.push('"","ARAIYA WELLNESS MANAGEMENT SYSTEM - OFFICIAL REPORT"');

      // Row 2-6: Metadata Header Block (Col A and Col C)
      lines.push(`"Report Title:",,"${type.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase())} Report"`);
      lines.push('"Description:",,"System certified inventory and operational accounting report."');
      lines.push(`"Generated On:",,"${new Date().toLocaleString('en-IN')}"`);
      if (payload.total_valuation !== undefined) {
        const numVal = parseFloat(payload.total_valuation);
        lines.push(`"Total Inventory Valuation:",,"₹ ${numVal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}"`);
      }
      lines.push(`"Total Records:",,"${rows.length}"`);
      lines.push('');

      if (rows.length > 0) {
        const keys = Object.keys(rows[0]);
        const headerRow = keys.map(k => `"${HEADER_LABELS[k] || k.replace(/_/g, ' ').toUpperCase()}"`).join(',');
        lines.push(headerRow);

        rows.forEach(row => {
          const cells = keys.map(k => {
            const val = row[k];
            if (val === null || val === undefined) return '""';
            if (
              typeof val === 'number' ||
              (!isNaN(val) &&
                !isNaN(parseFloat(val)) &&
                k !== 'code' &&
                k !== 'batch_number' &&
                k !== 'lot_number' &&
                k !== 'phone' &&
                k !== 'transaction_number' &&
                k !== 'wastage_number' &&
                k !== 'po_number')
            ) {
              const num = parseFloat(val);
              if (!isNaN(num)) return num;
            }
            return `"${String(val).replace(/"/g, '""')}"`;
          });
          lines.push(cells.join(','));
        });

        // Totals Row for Financial Reports
        if (payload.total_valuation !== undefined) {
          lines.push('');
          const totalRow = keys.map(k => {
            if (k === 'item_name') return '"TOTAL INVENTORY VALUATION"';
            if (k === 'total_valuation') return parseFloat(payload.total_valuation);
            return '""';
          });
          lines.push(totalRow.join(','));
        }
      }

      const csvString = '\uFEFF' + lines.join('\r\n');
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="araiya_report_${type}_${Date.now()}.csv"`);
      return res.send(csvString);
    }

    return success(res, payload);
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getReport
};
