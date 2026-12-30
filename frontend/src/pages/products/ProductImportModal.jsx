import React, { useState, useRef } from 'react';
import {
  Upload,
  FileSpreadsheet,
  FileDown,
  AlertCircle,
  CheckCircle2,
  XCircle,
  RefreshCw,
  ArrowLeft,
  Check,
  Download,
  Layers,
  Sparkles
} from 'lucide-react';
import * as xlsx from 'xlsx';
import { productService } from '../../services/productService';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { useToast } from '../../context/ToastContext';

export function ProductImportModal({ isOpen, onClose, onSuccess }) {
  const toast = useToast();
  const fileInputRef = useRef(null);

  // Flow steps: 'upload' | 'preview' | 'importing' | 'result'
  const [step, setStep] = useState('upload');
  const [mode, setMode] = useState('upsert'); // 'upsert' | 'create_only'
  const [selectedFile, setSelectedFile] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const [loading, setLoading] = useState(false);

  // Preview data
  const [previewData, setPreviewData] = useState(null);
  const [previewFilter, setPreviewFilter] = useState('all'); // 'all' | 'valid' | 'errors'

  // Result data
  const [importResult, setImportResult] = useState(null);

  const resetState = () => {
    setStep('upload');
    setMode('upsert');
    setSelectedFile(null);
    setPreviewData(null);
    setPreviewFilter('all');
    setImportResult(null);
    setLoading(false);
  };

  const handleClose = () => {
    resetState();
    onClose();
  };

  const handleDownloadTemplate = async () => {
    try {
      const blob = await productService.downloadTemplate();
      // blob is already a valid Blob — do not re-wrap in new Blob([blob])
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', 'Araiya_Product_Master_Template.xlsx');
      document.body.appendChild(link);
      link.click();
      link.parentNode.removeChild(link);
      window.URL.revokeObjectURL(url);
      toast.success('Product master Excel template downloaded.');
    } catch (err) {
      console.error('Failed to download template:', err);
      toast.error('Failed to download Excel template.');
    }
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      validateAndSetFile(file);
    }
  };

  const validateAndSetFile = (file) => {
    const ext = file.name.substring(file.name.lastIndexOf('.')).toLowerCase();
    if (!['.xlsx', '.xls', '.csv'].includes(ext)) {
      toast.error('Invalid file format. Please upload an Excel (.xlsx, .xls) or CSV file.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error('File size exceeds the 10 MB limit.');
      return;
    }
    setSelectedFile(file);
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      validateAndSetFile(file);
    }
  };

  const handleProcessPreview = async () => {
    if (!selectedFile) {
      toast.error('Please select an Excel file to upload.');
      return;
    }

    setLoading(true);
    try {
      const formData = new FormData();
      formData.append('file', selectedFile);
      formData.append('mode', mode);

      const res = await productService.previewImport(formData);
      // productService already returns the unwrapped data object
      setPreviewData(res);
      setStep('preview');
      toast.success('Excel parsed and validated successfully.');
    } catch (err) {
      console.error('Preview error:', err);
      const msg = err.response?.data?.error?.message || err.response?.data?.message || err.message;
      toast.error(`Validation Failed: ${msg}`);
    } finally {
      setLoading(false);
    }
  };

  const handleCommitImport = async () => {
    if (!selectedFile) return;

    setStep('importing');
    setLoading(true);
    try {
      const formData = new FormData();
      formData.append('file', selectedFile);
      formData.append('mode', mode);

      const res = await productService.commitImport(formData);
      // productService already returns the unwrapped data object
      setImportResult(res);
      setStep('result');
      toast.success('Products successfully imported into MySQL master!');
      if (onSuccess) {
        onSuccess();
      }
    } catch (err) {
      console.error('Import commit error:', err);
      const msg = err.response?.data?.error?.message || err.response?.data?.message || err.message;
      toast.error(`Import Failed: ${msg}`);
      setStep('preview');
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadErrorReport = () => {
    if (!previewData || !previewData.preview) return;

    const errorRows = previewData.preview
      .filter((p) => p.errors && p.errors.length > 0)
      .map((p) => ({
        'Row Number': p.row_number,
        'Product Code': p.product_code || 'MISSING',
        'Product Name': p.product_name || 'MISSING',
        'Category': p.category || '',
        'Action': p.action,
        'Error Reason': p.errors.join('; ')
      }));

    if (errorRows.length === 0) {
      toast.info('No errors to export.');
      return;
    }

    const ws = xlsx.utils.json_to_sheet(errorRows);
    ws['!cols'] = [{ wch: 12 }, { wch: 20 }, { wch: 32 }, { wch: 18 }, { wch: 12 }, { wch: 55 }];
    const wb = xlsx.utils.book_new();
    xlsx.utils.book_append_sheet(wb, ws, 'Import Errors');
    xlsx.writeFile(wb, 'Product_Master_Import_Errors.xlsx');
    toast.success('Error report downloaded.');
  };

  const filteredPreviewItems = (previewData?.preview || []).filter((item) => {
    if (previewFilter === 'valid') return item.status === 'VALID';
    if (previewFilter === 'errors') return item.status === 'INVALID' || item.errors.length > 0;
    return true;
  });

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title="Product Master — Excel Import"
      maxWidth="880px"
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
        {/* Step Indicator Header */}
        <div className="d-flex align-center justify-between pb-3 border-b">
          <div className="d-flex align-center gap-2">
            <span
              style={{
                width: '28px',
                height: '28px',
                borderRadius: '50%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '0.85rem',
                fontWeight: 700,
                background: step === 'upload' ? 'var(--primary, #059669)' : 'var(--bg-surface-hover)',
                color: step === 'upload' ? '#fff' : 'var(--text-secondary)'
              }}
            >
              1
            </span>
            <span style={{ fontWeight: step === 'upload' ? 700 : 500, fontSize: '0.9rem' }}>
              Upload & Mode
            </span>
          </div>

          <div style={{ height: '2px', width: '40px', background: 'var(--border-color, #e2e8f0)' }} />

          <div className="d-flex align-center gap-2">
            <span
              style={{
                width: '28px',
                height: '28px',
                borderRadius: '50%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '0.85rem',
                fontWeight: 700,
                background: step === 'preview' ? 'var(--primary, #059669)' : 'var(--bg-surface-hover)',
                color: step === 'preview' ? '#fff' : 'var(--text-secondary)'
              }}
            >
              2
            </span>
            <span style={{ fontWeight: step === 'preview' ? 700 : 500, fontSize: '0.9rem' }}>
              Preview & Validate
            </span>
          </div>

          <div style={{ height: '2px', width: '40px', background: 'var(--border-color, #e2e8f0)' }} />

          <div className="d-flex align-center gap-2">
            <span
              style={{
                width: '28px',
                height: '28px',
                borderRadius: '50%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '0.85rem',
                fontWeight: 700,
                background: step === 'result' ? 'var(--primary, #059669)' : 'var(--bg-surface-hover)',
                color: step === 'result' ? '#fff' : 'var(--text-secondary)'
              }}
            >
              3
            </span>
            <span style={{ fontWeight: step === 'result' ? 700 : 500, fontSize: '0.9rem' }}>
              Result Summary
            </span>
          </div>
        </div>

        {/* ------------------------------------------------------------------ */}
        {/* STEP 1: UPLOAD & CONFIGURATION                                     */}
        {/* ------------------------------------------------------------------ */}
        {step === 'upload' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            {/* Mode Selection Cards */}
            <div>
              <label className="form-label" style={{ fontWeight: 700, marginBottom: '0.5rem' }}>
                Select Import Mode
              </label>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <div
                  onClick={() => setMode('upsert')}
                  style={{
                    padding: '0.9rem 1rem',
                    borderRadius: '8px',
                    border: mode === 'upsert' ? '2px solid var(--primary, #059669)' : '1px solid var(--border-color)',
                    background: mode === 'upsert' ? 'rgba(5, 150, 105, 0.05)' : 'var(--bg-surface)',
                    cursor: 'pointer',
                    transition: 'all 0.15s ease'
                  }}
                >
                  <div className="d-flex justify-between align-center mb-1">
                    <strong style={{ fontSize: '0.95rem' }}>UPSERT Mode (Recommended)</strong>
                    {mode === 'upsert' && <Check size={16} color="var(--primary, #059669)" />}
                  </div>
                  <p className="text-secondary text-xs" style={{ margin: 0 }}>
                    Updates matching <code>product_code</code> products and creates new products if code is not yet in database.
                  </p>
                </div>

                <div
                  onClick={() => setMode('create_only')}
                  style={{
                    padding: '0.9rem 1rem',
                    borderRadius: '8px',
                    border: mode === 'create_only' ? '2px solid var(--primary, #059669)' : '1px solid var(--border-color)',
                    background: mode === 'create_only' ? 'rgba(5, 150, 105, 0.05)' : 'var(--bg-surface)',
                    cursor: 'pointer',
                    transition: 'all 0.15s ease'
                  }}
                >
                  <div className="d-flex justify-between align-center mb-1">
                    <strong style={{ fontSize: '0.95rem' }}>CREATE-ONLY Mode</strong>
                    {mode === 'create_only' && <Check size={16} color="var(--primary, #059669)" />}
                  </div>
                  <p className="text-secondary text-xs" style={{ margin: 0 }}>
                    Strictly prevents overwriting. Any row matching an existing database <code>product_code</code> is flagged as an error.
                  </p>
                </div>
              </div>
            </div>

            {/* Drag & Drop Upload Zone */}
            <div
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              style={{
                border: isDragging ? '2px dashed var(--primary, #059669)' : '2px dashed var(--border-color)',
                borderRadius: '10px',
                padding: '2.5rem 1.5rem',
                textAlign: 'center',
                background: isDragging ? 'rgba(5, 150, 105, 0.05)' : 'var(--bg-surface)',
                cursor: 'pointer',
                transition: 'all 0.2s ease'
              }}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx, .xls, .csv"
                style={{ display: 'none' }}
                onChange={handleFileChange}
              />

              <div
                style={{
                  width: '54px',
                  height: '54px',
                  borderRadius: '50%',
                  background: 'rgba(5, 150, 105, 0.1)',
                  color: 'var(--primary, #059669)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  margin: '0 auto 1rem'
                }}
              >
                <FileSpreadsheet size={28} />
              </div>

              {selectedFile ? (
                <div>
                  <div className="d-flex align-center justify-center gap-2 mb-1">
                    <CheckCircle2 size={18} color="var(--primary, #059669)" />
                    <strong style={{ fontSize: '1.05rem' }}>{selectedFile.name}</strong>
                  </div>
                  <p className="text-secondary text-xs">
                    {(selectedFile.size / 1024).toFixed(1)} KB — Click or drag to replace file
                  </p>
                </div>
              ) : (
                <div>
                  <h4 style={{ margin: '0 0 0.35rem', fontSize: '1rem', fontWeight: 700 }}>
                    Click or drag & drop Product Master Excel file here
                  </h4>
                  <p className="text-secondary text-xs" style={{ margin: 0 }}>
                    Supports <code>.xlsx</code>, <code>.xls</code>, or <code>.csv</code> (up to 10 MB)
                  </p>
                </div>
              )}
            </div>

            {/* Template Download Prompt */}
            <div className="d-flex justify-between align-center p-3 rounded" style={{ background: 'var(--bg-surface-hover)' }}>
              <div className="d-flex align-center gap-2">
                <FileDown size={18} className="text-muted" />
                <span className="text-sm">Need the official canonical column layout?</span>
              </div>
              <Button
                variant="outline"
                size="sm"
                icon={Download}
                onClick={handleDownloadTemplate}
              >
                Download Template
              </Button>
            </div>

            {/* Actions */}
            <div className="d-flex justify-end gap-2 pt-2">
              <Button variant="ghost" onClick={handleClose}>
                Cancel
              </Button>
              <Button
                variant="primary"
                icon={Upload}
                disabled={!selectedFile || loading}
                onClick={handleProcessPreview}
              >
                {loading ? 'Validating...' : 'Validate & Preview Import'}
              </Button>
            </div>
          </div>
        )}

        {/* ------------------------------------------------------------------ */}
        {/* STEP 2: PREVIEW & VALIDATION TABLE                                 */}
        {/* ------------------------------------------------------------------ */}
        {step === 'preview' && previewData && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
            {/* KPI Summary Cards */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '0.65rem' }}>
              <div className="card p-2 text-center" style={{ background: 'var(--bg-surface)' }}>
                <span className="text-xs text-muted">Total Rows</span>
                <div style={{ fontSize: '1.25rem', fontWeight: 800 }}>{previewData.summary.total_rows}</div>
              </div>

              <div className="card p-2 text-center" style={{ background: 'rgba(5, 150, 105, 0.08)' }}>
                <span className="text-xs" style={{ color: 'var(--primary, #059669)', fontWeight: 600 }}>Valid Rows</span>
                <div style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--primary, #059669)' }}>
                  {previewData.summary.valid_rows}
                </div>
              </div>

              <div className="card p-2 text-center" style={{ background: previewData.summary.errors_count > 0 ? 'rgba(239, 68, 68, 0.08)' : 'var(--bg-surface)' }}>
                <span className="text-xs" style={{ color: previewData.summary.errors_count > 0 ? '#ef4444' : 'var(--text-muted)', fontWeight: 600 }}>
                  Rows with Errors
                </span>
                <div style={{ fontSize: '1.25rem', fontWeight: 800, color: previewData.summary.errors_count > 0 ? '#ef4444' : 'inherit' }}>
                  {previewData.summary.errors_count}
                </div>
              </div>

              <div className="card p-2 text-center" style={{ background: 'rgba(59, 130, 246, 0.08)' }}>
                <span className="text-xs" style={{ color: '#3b82f6', fontWeight: 600 }}>New Products</span>
                <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#3b82f6' }}>
                  {previewData.summary.new_products}
                </div>
              </div>

              <div className="card p-2 text-center" style={{ background: 'rgba(245, 158, 11, 0.08)' }}>
                <span className="text-xs" style={{ color: '#f59e0b', fontWeight: 600 }}>Existing (Updates)</span>
                <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#f59e0b' }}>
                  {previewData.summary.existing_products}
                </div>
              </div>
            </div>

            {/* Error Notification Banner if invalid rows */}
            {previewData.summary.errors_count > 0 && (
              <div
                style={{
                  padding: '0.85rem 1rem',
                  borderRadius: '6px',
                  background: 'rgba(239, 68, 68, 0.08)',
                  border: '1px solid rgba(239, 68, 68, 0.25)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '0.75rem'
                }}
              >
                <div className="d-flex align-center gap-2 text-sm" style={{ color: '#ef4444' }}>
                  <AlertCircle size={18} />
                  <span>
                    <strong>{previewData.summary.errors_count} row(s)</strong> failed validation. Database import is locked until errors are resolved.
                  </span>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  icon={Download}
                  onClick={handleDownloadErrorReport}
                >
                  Download Error Report
                </Button>
              </div>
            )}

            {/* Table Filter Tabs */}
            <div className="d-flex justify-between align-center">
              <div className="d-flex gap-1">
                <button
                  type="button"
                  className={`btn-sm ${previewFilter === 'all' ? 'btn-primary' : 'btn-ghost'}`}
                  style={{ borderRadius: '6px', padding: '4px 10px', fontSize: '0.8rem' }}
                  onClick={() => setPreviewFilter('all')}
                >
                  All Rows ({previewData.summary.total_rows})
                </button>
                <button
                  type="button"
                  className={`btn-sm ${previewFilter === 'valid' ? 'btn-primary' : 'btn-ghost'}`}
                  style={{ borderRadius: '6px', padding: '4px 10px', fontSize: '0.8rem' }}
                  onClick={() => setPreviewFilter('valid')}
                >
                  Valid ({previewData.summary.valid_rows})
                </button>
                <button
                  type="button"
                  className={`btn-sm ${previewFilter === 'errors' ? 'btn-primary' : 'btn-ghost'}`}
                  style={{ borderRadius: '6px', padding: '4px 10px', fontSize: '0.8rem', color: previewData.summary.errors_count > 0 ? '#ef4444' : 'inherit' }}
                  onClick={() => setPreviewFilter('errors')}
                >
                  Errors ({previewData.summary.errors_count})
                </button>
              </div>

              <span className="text-xs text-muted">
                Active Mode: <strong className="uppercase">{previewData.summary.mode}</strong>
              </span>
            </div>

            {/* Scrollable Preview Table */}
            <div
              style={{
                maxHeight: '340px',
                overflowY: 'auto',
                border: '1px solid var(--border-color)',
                borderRadius: '8px'
              }}
            >
              <table className="data-table" style={{ margin: 0, fontSize: '0.82rem' }}>
                <thead style={{ position: 'sticky', top: 0, background: 'var(--bg-surface)', zIndex: 1 }}>
                  <tr>
                    <th style={{ width: '50px' }}>Row</th>
                    <th style={{ width: '130px' }}>Product Code</th>
                    <th>Product Name</th>
                    <th>Category</th>
                    <th style={{ width: '90px' }}>Action</th>
                    <th style={{ width: '80px' }}>Status</th>
                    <th>Details / Errors</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredPreviewItems.map((p, idx) => (
                    <tr
                      key={idx}
                      style={{
                        background: p.errors.length > 0 ? 'rgba(239, 68, 68, 0.04)' : undefined
                      }}
                    >
                      <td className="font-mono text-muted">{p.row_number}</td>
                      <td>
                        <strong className="font-mono">{p.product_code || '—'}</strong>
                      </td>
                      <td>
                        <span>{p.product_name || '—'}</span>
                      </td>
                      <td>
                        <span className="badge badge-emerald text-xs">{p.category}</span>
                      </td>
                      <td>
                        {p.action === 'CREATE' && (
                          <span className="badge badge-blue text-xs font-mono">CREATE</span>
                        )}
                        {p.action === 'UPDATE' && (
                          <span className="badge badge-amber text-xs font-mono">UPDATE</span>
                        )}
                        {p.action === 'ERROR' && (
                          <span className="badge badge-rose text-xs font-mono">ERROR</span>
                        )}
                      </td>
                      <td>
                        {p.status === 'VALID' ? (
                          <Badge variant="badge-emerald">Valid</Badge>
                        ) : (
                          <Badge variant="badge-rose">Invalid</Badge>
                        )}
                      </td>
                      <td>
                        {p.errors.length > 0 ? (
                          <div style={{ color: '#ef4444', fontSize: '0.78rem' }}>
                            {p.errors.map((e, errIdx) => (
                              <div key={errIdx}>• {e}</div>
                            ))}
                          </div>
                        ) : (
                          <span className="text-muted text-xs">Ready for commit</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Preview Actions */}
            <div className="d-flex justify-between align-center pt-2">
              <Button
                variant="outline"
                icon={ArrowLeft}
                onClick={() => setStep('upload')}
              >
                Back to Upload
              </Button>

              <div className="d-flex gap-2">
                <Button variant="ghost" onClick={handleClose}>
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  icon={CheckCircle2}
                  disabled={!previewData.can_commit || loading}
                  onClick={handleCommitImport}
                >
                  Confirm & Commit to MySQL ({previewData.summary.valid_rows} rows)
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* ------------------------------------------------------------------ */}
        {/* STEP: IMPORTING IN PROGRESS                                        */}
        {/* ------------------------------------------------------------------ */}
        {step === 'importing' && (
          <div className="text-center p-6" style={{ minHeight: '260px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
            <div
              style={{
                width: '56px',
                height: '56px',
                borderRadius: '50%',
                border: '3px solid rgba(5, 150, 105, 0.2)',
                borderTopColor: 'var(--primary, #059669)',
                animation: 'spin 1s linear infinite',
                marginBottom: '1.25rem'
              }}
            />
            <h3 style={{ margin: '0 0 0.5rem', fontWeight: 800 }}>Importing into MySQL products Master...</h3>
            <p className="text-secondary text-sm" style={{ margin: 0, maxWidth: '420px' }}>
              Executing atomic transaction, verifying uniqueness, recording audit ledger, and updating catalog records.
            </p>
          </div>
        )}

        {/* ------------------------------------------------------------------ */}
        {/* STEP 3: RESULT SUMMARY                                             */}
        {/* ------------------------------------------------------------------ */}
        {step === 'result' && importResult && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            <div
              style={{
                padding: '1.5rem',
                borderRadius: '10px',
                background: 'rgba(5, 150, 105, 0.08)',
                border: '1px solid rgba(5, 150, 105, 0.25)',
                textAlign: 'center'
              }}
            >
              <div
                style={{
                  width: '52px',
                  height: '52px',
                  borderRadius: '50%',
                  background: 'var(--primary, #059669)',
                  color: '#fff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  margin: '0 auto 0.75rem'
                }}
              >
                <Check size={28} />
              </div>
              <h3 style={{ margin: '0 0 0.25rem', fontWeight: 800, color: 'var(--primary, #059669)' }}>
                Import Completed Successfully!
              </h3>
              <p className="text-secondary text-sm" style={{ margin: 0 }}>
                All records were transactionally verified and persisted to the canonical <code>products</code> table.
              </p>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '0.75rem' }}>
              <div className="card p-3 text-center">
                <span className="text-xs text-muted">Total Processed</span>
                <div style={{ fontSize: '1.35rem', fontWeight: 800 }}>{importResult.total}</div>
              </div>
              <div className="card p-3 text-center" style={{ background: 'rgba(59, 130, 246, 0.08)' }}>
                <span className="text-xs text-blue" style={{ fontWeight: 600 }}>Created</span>
                <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#3b82f6' }}>{importResult.created}</div>
              </div>
              <div className="card p-3 text-center" style={{ background: 'rgba(245, 158, 11, 0.08)' }}>
                <span className="text-xs" style={{ color: '#f59e0b', fontWeight: 600 }}>Updated</span>
                <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#f59e0b' }}>{importResult.updated}</div>
              </div>
              <div className="card p-3 text-center" style={{ background: 'rgba(5, 150, 105, 0.08)' }}>
                <span className="text-xs" style={{ color: 'var(--primary, #059669)', fontWeight: 600 }}>Failed</span>
                <div style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--primary, #059669)' }}>0</div>
              </div>
            </div>

            <div className="d-flex justify-end gap-2 pt-2">
              <Button
                variant="primary"
                onClick={handleClose}
              >
                Close & View Products
              </Button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
