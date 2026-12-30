import React, { useState, useEffect } from 'react';
import * as XLSX from 'xlsx';
import {
  FileText,
  Download,
  Calendar,
  Filter,
  RefreshCw,
  TrendingUp,
  Table as TableIcon
} from 'lucide-react';
import { reportService } from '../../services/commonServices';
import { Button } from '../../components/ui/Button';
import { Table } from '../../components/ui/Table';
import { Badge } from '../../components/ui/Badge';
import { formatCurrency, formatNumber, formatDate } from '../../utils/formatters';
import { useToast } from '../../context/ToastContext';

const REPORTS = [
  { id: 'inventory-valuation', name: 'Inventory Valuation Report', desc: 'Material inventory value across raw, packaging, and finished goods.' },
  { id: 'stock-movement', name: 'Stock Movement Ledger', desc: 'Chronological timeline of all stock transactions with delta calculations.' },
  { id: 'production-yield', name: 'Production Batch Yield Analysis', desc: 'Comparison of planned formulation volume versus actual finished units.' },
  { id: 'wastage-scrap', name: 'Wastage & Scrap Audit', desc: 'Breakdown of spillage, quality rejections, and disposal accounting.' },
  { id: 'reconciliation', name: 'Stock Reconciliation Report', desc: 'Discrepancy report between physical bin counts and database ledger.' },
  { id: 'supplier-performance', name: 'Supplier Quality & Lead Times', desc: 'Delivery performance, fulfillment rates, and procurement totals.' },
  { id: 'product-readiness', name: 'Product Readiness & Launch Pipeline', desc: 'Commercial launch status tracking formulation readiness and packaging.' },
  { id: 'expiry-aging', name: 'Expiry & Aging Inventory Alert', desc: 'Batches and material lots expiring within 30, 60, and 90 days.' },
  { id: 'stock-levels', name: 'Stock Level & Reorder Recommendations', desc: 'Items currently below minimum safety thresholds requiring purchase orders.' }
];

export function ReportsPage() {
  const toast = useToast();
  const [activeReport, setActiveReport] = useState('inventory-valuation');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [reportData, setReportData] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadReport = async () => {
    setLoading(true);
    try {
      const params = {
        startDate: startDate || undefined,
        endDate: endDate || undefined
      };
      const res = await reportService.getReport(activeReport, params);
      const data = res?.data || res;
      setReportData(data);
    } catch (err) {
      console.error('Failed to load report:', err);
      toast.error('Unable to generate analytical report.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReport();
  }, [activeReport]);

  const rows = Array.isArray(reportData) ? reportData : (reportData?.rows || []);

  const HEADER_LABELS = {
    item_type: 'Item Type',
    code: 'Item Code / SKU',
    item_name: 'Item Name',
    category: 'Category',
    current_stock: 'Current Stock',
    unit: 'UOM',
    unit_rate: 'Mfg Cost (WAC)',
    unit_cost: 'Unit Cost (WAC)',
    mrp: 'Selling Price (MRP)',
    margin_percent: 'Gross Margin (%)',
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
    total_amount: 'Total Amount (₹)',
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

  const handleExportExcel = () => {
    if (!rows || rows.length === 0) {
      toast.error('No data records available to export.');
      return;
    }

    const currentMeta = REPORTS.find((r) => r.id === activeReport) || REPORTS[0];
    const keys = Object.keys(rows[0]);
    const cleanHeaders = keys.map((k) => HEADER_LABELS[k] || k.replace(/_/g, ' ').toUpperCase());

    const wsData = [];

    // Row 1: Title in Column B
    wsData.push(['', 'ARAIYA WELLNESS MANAGEMENT SYSTEM - OFFICIAL REPORT']);

    // Row 2-6: Metadata block (Col A and Col C)
    wsData.push(['Report Title:', '', currentMeta.name]);
    wsData.push(['Description:', '', currentMeta.desc]);
    wsData.push(['Generated On:', '', new Date().toLocaleString('en-IN')]);
    if (startDate || endDate) {
      wsData.push(['Date Period:', '', `From: ${startDate || 'All Time'} To: ${endDate || 'Present'}`]);
    }
    if (reportData?.total_valuation !== undefined) {
      const numVal = parseFloat(reportData.total_valuation);
      wsData.push(['Total Inventory Valuation:', '', `₹ ${numVal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`]);
    }
    wsData.push(['Total Records:', '', rows.length]);

    // Row 7: Blank spacer row
    wsData.push([]);

    // Row 8: Column Headers
    wsData.push(cleanHeaders);

    // Rows 9+: Clean Data Rows
    rows.forEach((row) => {
      const rowValues = keys.map((key) => {
        const val = row[key];
        if (val === null || val === undefined) return '';
        if (
          typeof val === 'number' ||
          (!isNaN(val) &&
            !isNaN(parseFloat(val)) &&
            key !== 'code' &&
            key !== 'batch_number' &&
            key !== 'lot_number' &&
            key !== 'phone' &&
            key !== 'transaction_number' &&
            key !== 'wastage_number' &&
            key !== 'po_number')
        ) {
          const num = parseFloat(val);
          if (!isNaN(num)) return num;
        }
        return String(val);
      });
      wsData.push(rowValues);
    });

    // Row 24-25: Totals Row for Financial Reports
    if (reportData?.total_valuation !== undefined) {
      wsData.push([]);
      const totalRow = keys.map((key) => {
        if (key === 'item_name') return 'TOTAL INVENTORY VALUATION';
        if (key === 'total_valuation') return parseFloat(reportData.total_valuation);
        return '';
      });
      wsData.push(totalRow);
    }

    const ws = XLSX.utils.aoa_to_sheet(wsData);

    // Pre-configure column widths matching the screenshot
    ws['!cols'] = [
      { wch: 22 }, // Col A: Item Type / Labels
      { wch: 22 }, // Col B: Item Code / SKU
      { wch: 48 }, // Col C: Item Name / Values
      { wch: 24 }, // Col D: Category
      { wch: 16 }, // Col E: Current Stock
      { wch: 10 }, // Col F: UOM
      { wch: 14 }, // Col G: Unit Rate
      { wch: 20 }  // Col H: Total Value (₹)
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Report');
    const cleanFileName = `araiya_${activeReport}_${new Date().toISOString().slice(0, 10)}.xlsx`;
    XLSX.writeFile(wb, cleanFileName);
    toast.success('Excel report (.xlsx) exported successfully!');
  };

  const handleExportCsv = () => {
    if (!rows || rows.length === 0) {
      toast.error('No data records available to export.');
      return;
    }

    const currentMeta = REPORTS.find((r) => r.id === activeReport) || REPORTS[0];
    const keys = Object.keys(rows[0]);
    const cleanHeaders = keys.map((k) => HEADER_LABELS[k] || k.replace(/_/g, ' ').toUpperCase());

    const lines = [];

    // Row 1: Title in Column B
    lines.push('"","ARAIYA WELLNESS MANAGEMENT SYSTEM - OFFICIAL REPORT"');

    // Row 2-6: Metadata Header Block (Col A and Col C)
    lines.push(`"Report Title:",,"${currentMeta.name}"`);
    lines.push(`"Description:",,"${currentMeta.desc}"`);
    lines.push(`"Generated On:",,"${new Date().toLocaleString('en-IN')}"`);
    if (startDate || endDate) {
      lines.push(`"Date Period:",,"From: ${startDate || 'All Time'} To: ${endDate || 'Present'}"`);
    }
    if (reportData?.total_valuation !== undefined) {
      const numVal = parseFloat(reportData.total_valuation);
      lines.push(`"Total Inventory Valuation:",,"₹ ${numVal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}"`);
    }
    lines.push(`"Total Records:",,"${rows.length}"`);
    
    // Row 7: Blank spacer row
    lines.push('');

    // Row 8: Column Headers
    lines.push(cleanHeaders.map((h) => `"${h}"`).join(','));

    // Rows 9+: Clean Data Rows
    rows.forEach((row) => {
      const rowValues = keys.map((key) => {
        let val = row[key];
        if (val === null || val === undefined) return '""';
        // Clean numeric formatting for quantities and currency without trailing zeros
        if (
          typeof val === 'number' ||
          (!isNaN(val) &&
            !isNaN(parseFloat(val)) &&
            key !== 'code' &&
            key !== 'batch_number' &&
            key !== 'lot_number' &&
            key !== 'phone' &&
            key !== 'transaction_number' &&
            key !== 'wastage_number' &&
            key !== 'po_number')
        ) {
          const num = parseFloat(val);
          if (!isNaN(num)) return num;
        }
        return `"${String(val).replace(/"/g, '""')}"`;
      });
      lines.push(rowValues.join(','));
    });

    // Row 24-25: Totals Row for Financial Reports
    if (reportData?.total_valuation !== undefined) {
      lines.push('');
      const totalRow = keys.map((key) => {
        if (key === 'item_name') return '"TOTAL INVENTORY VALUATION"';
        if (key === 'total_valuation') return parseFloat(reportData.total_valuation);
        return '""';
      });
      lines.push(totalRow.join(','));
    }

    // UTF-8 Byte Order Mark (\uFEFF) ensures Excel displays currencies and text correctly
    const csvContent = '\uFEFF' + lines.join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    const cleanFileName = `araiya_${activeReport}_${new Date().toISOString().slice(0, 10)}.csv`;
    link.setAttribute('download', cleanFileName);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success('Professional CSV report exported successfully!');
  };

  // Generate dynamic table columns based on the active report
  const getColumns = () => {
    if (!rows || rows.length === 0) return [];
    const firstRow = rows[0];
    return Object.keys(firstRow).map((key) => ({
      header: key.replace(/_/g, ' ').toUpperCase(),
      accessor: key,
      render: (row) => {
        const val = row[key];
        if (val === null || val === undefined) return '—';
        if (key === 'margin_percent') {
          return <span className="font-mono font-semibold text-emerald">{parseFloat(val).toFixed(1)}%</span>;
        }
        if (key === 'unit_cost') {
          const num = parseFloat(val);
          if (!num || isNaN(num) || num <= 0) {
            return <span className="font-mono text-muted">N/A</span>;
          }
          return <span className="font-mono font-semibold">{formatCurrency(val)}</span>;
        }
        if (
          key.includes('cost') ||
          key.includes('amount') ||
          key.includes('value') ||
          key.includes('valuation') ||
          key.includes('rate') ||
          key.includes('price')
        ) {
          return <span className="font-mono font-semibold">{formatCurrency(val)}</span>;
        }
        if (key.includes('date') || key.includes('at')) {
          return <span className="text-xs text-muted">{formatDate(val)}</span>;
        }
        if (key.includes('status') || key.includes('level') || key.includes('risk')) {
          const str = String(val);
          const variant =
            str.includes('CRITICAL') || str.includes('EXPIRED') || str.includes('OUT_OF_STOCK') || str.includes('REJECTED') || str.includes('CANCELLED')
              ? 'danger'
              : str.includes('WARNING') || str.includes('LOW_STOCK') || str.includes('PENDING')
              ? 'warning'
              : 'success';
          return <Badge variant={variant}>{str}</Badge>;
        }
        if (typeof val === 'number') {
          return <span className="font-mono">{formatNumber(val)}</span>;
        }
        return String(val);
      }
    }));
  };

  const currentReportMeta = REPORTS.find((r) => r.id === activeReport) || REPORTS[0];

  return (
    <div>
      {/* Page Header */}
      <div className="d-flex justify-between align-center flex-wrap gap-3 mb-4">
        <div>
          <h1 style={{ fontSize: '1.5rem', fontWeight: 800, margin: 0 }}>
            Executive Analytical Reports
          </h1>
          <p className="text-secondary text-sm mt-1">
            9 certified compliance, production yield, and inventory accounting reports with instant CSV export.
          </p>
        </div>

        <div className="d-flex gap-2">
          <Button
            variant="primary"
            size="sm"
            icon={Download}
            onClick={handleExportExcel}
            disabled={loading || rows.length === 0}
          >
            Export to Excel (.xlsx)
          </Button>
          <Button
            variant="outline"
            size="sm"
            icon={FileText}
            onClick={handleExportCsv}
            disabled={loading || rows.length === 0}
          >
            Export to CSV
          </Button>
        </div>
      </div>

      {/* Report Switcher Tabs */}
      <div className="card mb-4 p-2 d-flex gap-2 flex-wrap">
        {REPORTS.map((rep) => (
          <button
            key={rep.id}
            onClick={() => setActiveReport(rep.id)}
            className={`btn btn-sm ${activeReport === rep.id ? 'btn-primary' : 'btn-ghost'}`}
          >
            {rep.name}
          </button>
        ))}
      </div>

      {/* Summary Banner for Inventory Valuation */}
      {reportData?.total_valuation !== undefined && !loading && (
        <div
          className="card mb-4 p-3 d-flex justify-between align-center flex-wrap gap-2"
          style={{
            background: 'linear-gradient(135deg, rgba(14, 165, 233, 0.1) 0%, rgba(99, 102, 241, 0.08) 100%)',
            borderLeft: '4px solid #0284c7'
          }}
        >
          <div>
            <div className="text-xs text-muted text-uppercase font-semibold">Total Real-Time Inventory Value</div>
            <div style={{ fontSize: '1.75rem', fontWeight: 800, color: '#0284c7' }}>
              {formatCurrency(reportData.total_valuation)}
            </div>
          </div>
          <div className="text-end">
            <span className="badge badge-info text-sm" style={{ padding: '6px 12px' }}>
              {rows.length} Active Material & SKU Records
            </span>
          </div>
        </div>
      )}

      {/* Date Filter Toolbar */}
      <div className="card mb-4">
        <div className="d-flex justify-between align-center flex-wrap gap-3">
          <div>
            <h3 style={{ fontSize: '1rem', margin: '0 0 4px' }}>{currentReportMeta.name}</h3>
            <p className="text-muted text-xs margin-0">{currentReportMeta.desc}</p>
          </div>

          <div className="d-flex gap-2 align-center flex-wrap">
            <div className="d-flex align-center gap-1">
              <span className="text-xs text-muted">From:</span>
              <input
                type="date"
                className="form-input text-xs"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </div>
            <div className="d-flex align-center gap-1">
              <span className="text-xs text-muted">To:</span>
              <input
                type="date"
                className="form-input text-xs"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </div>
            <Button variant="outline" size="sm" onClick={loadReport} icon={RefreshCw}>
              Apply Filters
            </Button>
          </div>
        </div>
      </div>

      {/* Report Data Table */}
      <div className="card">
        <Table
          columns={getColumns()}
          data={rows}
          loading={loading}
          emptyMessage="No data records found for this report period."
        />
      </div>
    </div>
  );
}
