import React, { useState, useRef, useMemo } from 'react';
import { usePos } from '../context/PosContext';
import {
  downloadProductExcelTemplate,
  exportProductsToExcel,
  parseProductExcelFile,
  ParsedExcelProductRow,
} from '../utils/excelProducts';
import { formatRupiah } from '../utils/format';
import {
  FileSpreadsheet,
  Download,
  Upload,
  X,
  CheckCircle2,
  AlertTriangle,
  Trash2,
  RefreshCw,
  FolderDown,
  Info,
} from 'lucide-react';

interface ExcelImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  existingCategories: string[];
  onSuccess?: (message: string) => void;
}

export const ExcelImportModal: React.FC<ExcelImportModalProps> = ({
  isOpen,
  onClose,
  existingCategories,
  onSuccess,
}) => {
  const { products, bulkImportProducts } = usePos();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [rows, setRows] = useState<ParsedExcelProductRow[]>([]);
  const [fileName, setFileName] = useState<string>('');
  const [duplicateMode, setDuplicateMode] = useState<'restock' | 'overwrite' | 'skip'>('restock');
  const [isDragging, setIsDragging] = useState(false);
  const [isParsing, setIsParsing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string>('');

  // Quick lookup of existing products by code
  const existingByCode = useMemo(() => {
    const map = new Map<string, (typeof products)[number]>();
    products.forEach(p => {
      if (p.code?.trim()) {
        map.set(p.code.trim().toLowerCase(), p);
      }
    });
    return map;
  }, [products]);

  const handleClose = () => {
    if (isSaving) return;
    setRows([]);
    setFileName('');
    setErrorMsg('');
    setIsDragging(false);
    onClose();
  };

  const handleProcessFile = async (file: File) => {
    const validExt = /\.(xlsx|xls|csv)$/i.test(file.name);
    if (!validExt) {
      setErrorMsg('Mohon unggah file Microsoft Excel (.xlsx, .xls) atau .csv.');
      return;
    }

    setErrorMsg('');
    setIsParsing(true);
    try {
      const parsed = await parseProductExcelFile(file);
      setRows(parsed);
      setFileName(file.name);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal membaca file Excel. Pastikan format sesuai template.');
      setRows([]);
      setFileName('');
    } finally {
      setIsParsing(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      handleProcessFile(file);
    }
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      handleProcessFile(file);
    }
  };

  const updateRow = (tempId: string, patch: Partial<ParsedExcelProductRow>) => {
    setRows(prev =>
      prev.map(r => {
        if (r.tempId !== tempId) return r;
        const next = { ...r, ...patch };
        let error: string | undefined;
        if (!next.name.trim()) {
          error = 'Nama barang kosong';
        } else if (next.price <= 0) {
          error = 'Harga jual harus > 0';
        }
        next.error = error;
        return next;
      })
    );
  };

  const removeRow = (tempId: string) => {
    setRows(prev => prev.filter(r => r.tempId !== tempId));
  };

  const allSelected = rows.length > 0 && rows.every(r => r.selected || !!r.error);
  const toggleSelectAll = () => {
    const nextVal = !allSelected;
    setRows(prev => prev.map(r => (r.error ? { ...r, selected: false } : { ...r, selected: nextVal })));
  };

  const stats = useMemo(() => {
    let selectedCount = 0;
    let newCount = 0;
    let duplicateCount = 0;
    let errorCount = 0;

    rows.forEach(r => {
      if (r.error) {
        errorCount += 1;
        return;
      }
      const match = r.code.trim() ? existingByCode.get(r.code.trim().toLowerCase()) : undefined;
      if (match) {
        duplicateCount += 1;
      }
      if (r.selected) {
        if (match && duplicateMode === 'skip') return;
        selectedCount += 1;
        if (!match) newCount += 1;
      }
    });

    return { selectedCount, newCount, duplicateCount, errorCount };
  }, [rows, existingByCode, duplicateMode]);

  const handleSaveImport = async () => {
    const payload: Parameters<typeof bulkImportProducts>[0] = [];

    rows.forEach(r => {
      if (!r.selected || r.error) return;
      const match = r.code.trim() ? existingByCode.get(r.code.trim().toLowerCase()) : undefined;

      if (match) {
        if (duplicateMode === 'skip') return;
        payload.push({
          mode: duplicateMode,
          existingProductId: match.id,
          code: r.code.trim(),
          name: r.name.trim(),
          category: r.category.trim() || 'Sembako',
          costPrice: r.costPrice,
          price: r.price,
          stock: r.stock,
          unit: r.unit.trim() || 'pcs',
          minStockAlert: r.minStockAlert,
          description: r.description,
        });
      } else {
        payload.push({
          mode: 'create',
          code: r.code.trim(),
          name: r.name.trim(),
          category: r.category.trim() || 'Sembako',
          costPrice: r.costPrice,
          price: r.price,
          stock: r.stock,
          unit: r.unit.trim() || 'pcs',
          minStockAlert: r.minStockAlert,
          description: r.description,
        });
      }
    });

    if (payload.length === 0) {
      setErrorMsg('Pilih minimal 1 baris barang yang valid untuk disimpan.');
      return;
    }

    setErrorMsg('');
    setIsSaving(true);
    try {
      const res = await bulkImportProducts(payload);
      if (res.success) {
        onSuccess?.(res.message);
        handleClose();
      } else {
        setErrorMsg(res.message);
      }
    } finally {
      setIsSaving(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="relative w-full max-w-6xl bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl my-4 text-slate-100 flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-base sm:text-lg text-white">
                Input Barang dari Microsoft Excel
              </h3>
              <p className="text-xs text-slate-400">
                Download format Excel (.xlsx), isi daftar barang, lalu unggah kembali untuk langsung masuk katalog
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition cursor-pointer"
            title="Tutup"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 space-y-5 overflow-y-auto flex-1">
          {/* Step 1: Download Format */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 bg-slate-950/70 border border-slate-800 rounded-2xl p-4">
            <div className="space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">
                Langkah 1 • Download Format Excel
              </span>
              <p className="text-xs text-slate-300">
                Unduh file format Microsoft Excel resmi lengkap dengan contoh baris dan panduan pengisian.
              </p>
            </div>
            <div className="flex flex-wrap items-center md:justify-end gap-2">
              <button
                type="button"
                onClick={() => downloadProductExcelTemplate(existingCategories)}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-lg shadow-emerald-600/20 transition cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Download Format Excel (.xlsx)</span>
              </button>
              <button
                type="button"
                onClick={() => exportProductsToExcel(products)}
                className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-semibold transition cursor-pointer"
                title="Unduh seluruh data barang saat ini dalam format Excel"
              >
                <FolderDown className="w-4 h-4 text-sky-400" />
                <span>Ekspor Katalog ({products.length})</span>
              </button>
            </div>
          </div>

          {/* Step 2: Upload Excel */}
          <div
            onDragOver={e => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            className={`border-2 border-dashed rounded-2xl p-6 text-center transition cursor-pointer ${
              isDragging
                ? 'border-emerald-400 bg-emerald-950/30'
                : 'border-slate-700 hover:border-emerald-500/70 bg-slate-950/50 hover:bg-slate-950/80'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleFileChange}
              className="hidden"
            />
            <div className="flex flex-col items-center gap-2">
              {isParsing ? (
                <>
                  <RefreshCw className="w-8 h-8 text-emerald-400 animate-spin" />
                  <p className="text-sm font-bold text-white">Membaca isi file Excel...</p>
                </>
              ) : (
                <>
                  <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                    <Upload className="w-6 h-6" />
                  </div>
                  <p className="text-sm font-bold text-white">
                    {fileName
                      ? `File terpilih: ${fileName} (Klik untuk ganti file)`
                      : 'Langkah 2 • Klik atau Seret File Excel (.xlsx / .xls / .csv) ke Sini'}
                  </p>
                  <p className="text-xs text-slate-400">
                    Mendukung kolom: Kode/Barcode, Nama Barang, Kategori, Harga Modal, Harga Jual, Stok, Satuan, Keterangan
                  </p>
                </>
              )}
            </div>
          </div>

          {errorMsg && (
            <div className="p-3.5 bg-rose-950/70 border border-rose-800 rounded-xl text-xs text-rose-200 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Step 3: Preview & Edit Table */}
          {rows.length > 0 && (
            <div className="space-y-3">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-slate-950/80 border border-slate-800 p-3.5 rounded-2xl">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-bold text-white">Preview Data ({rows.length} baris):</span>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-950 text-emerald-300 border border-emerald-800 font-semibold">
                    {stats.newCount} Barang Baru
                  </span>
                  {stats.duplicateCount > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-amber-950 text-amber-300 border border-amber-800 font-semibold">
                      {stats.duplicateCount} Kode Sudah Ada
                    </span>
                  )}
                  {stats.errorCount > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-rose-950 text-rose-300 border border-rose-800 font-semibold">
                      {stats.errorCount} Perlu Diperbaiki
                    </span>
                  )}
                </div>

                {stats.duplicateCount > 0 && (
                  <div className="flex items-center gap-2 text-xs">
                    <Info className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span className="text-slate-400 whitespace-nowrap">Jika kode sudah ada:</span>
                    <select
                      value={duplicateMode}
                      onChange={e => setDuplicateMode(e.target.value as 'restock' | 'overwrite' | 'skip')}
                      className="px-2.5 py-1 bg-slate-900 border border-slate-700 rounded-lg text-xs text-slate-200 focus:outline-none focus:border-emerald-500"
                    >
                      <option value="restock">Tambahkan ke stok lama</option>
                      <option value="overwrite">Timpa data & stok</option>
                      <option value="skip">Lewati barang duplikat</option>
                    </select>
                  </div>
                )}
              </div>

              <div className="overflow-x-auto border border-slate-800 rounded-2xl bg-slate-950/60">
                <table className="w-full text-left text-xs min-w-[900px]">
                  <thead className="bg-slate-950 text-slate-400 uppercase tracking-wider text-[10px] border-b border-slate-800">
                    <tr>
                      <th className="py-2.5 px-3 text-center w-10">
                        <input
                          type="checkbox"
                          checked={allSelected}
                          onChange={toggleSelectAll}
                          className="accent-emerald-500 cursor-pointer"
                          title="Pilih semua baris valid"
                        />
                      </th>
                      <th className="py-2.5 px-2 w-24">Status</th>
                      <th className="py-2.5 px-2 w-32">Kode/Barcode</th>
                      <th className="py-2.5 px-2 min-w-[180px]">Nama Barang *</th>
                      <th className="py-2.5 px-2 w-28">Kategori</th>
                      <th className="py-2.5 px-2 w-28">Harga Modal</th>
                      <th className="py-2.5 px-2 w-28">Harga Jual *</th>
                      <th className="py-2.5 px-2 w-20">Stok</th>
                      <th className="py-2.5 px-2 w-20">Satuan</th>
                      <th className="py-2.5 px-2 w-10 text-center">Hapus</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {rows.map(row => {
                      const matchedExisting = row.code.trim()
                        ? existingByCode.get(row.code.trim().toLowerCase())
                        : undefined;

                      return (
                        <tr
                          key={row.tempId}
                          className={`transition ${
                            row.error
                              ? 'bg-rose-950/20'
                              : row.selected
                              ? 'hover:bg-slate-800/40'
                              : 'opacity-50'
                          }`}
                        >
                          <td className="py-2 px-3 text-center">
                            <input
                              type="checkbox"
                              checked={row.selected}
                              disabled={!!row.error}
                              onChange={e => updateRow(row.tempId, { selected: e.target.checked })}
                              className="accent-emerald-500 cursor-pointer disabled:cursor-not-allowed"
                            />
                          </td>
                          <td className="py-2 px-2">
                            {row.error ? (
                              <span className="inline-block px-2 py-0.5 rounded bg-rose-950 text-rose-300 border border-rose-800 text-[10px] font-bold">
                                {row.error}
                              </span>
                            ) : matchedExisting ? (
                              <div>
                                <span className="inline-block px-2 py-0.5 rounded bg-amber-950 text-amber-300 border border-amber-800 text-[10px] font-bold">
                                  Duplikat
                                </span>
                                <span className="block text-[9px] text-slate-400 mt-0.5">
                                  Stok skrg: {matchedExisting.stock}
                                </span>
                              </div>
                            ) : (
                              <span className="inline-block px-2 py-0.5 rounded bg-emerald-950 text-emerald-300 border border-emerald-800 text-[10px] font-bold">
                                Baru
                              </span>
                            )}
                          </td>
                          <td className="py-2 px-2">
                            <input
                              type="text"
                              value={row.code}
                              onChange={e => updateRow(row.tempId, { code: e.target.value })}
                              placeholder="Otomatis"
                              className="w-full px-2 py-1 bg-slate-900 border border-slate-700 rounded-lg font-mono text-xs text-slate-200 focus:outline-none focus:border-emerald-500"
                            />
                          </td>
                          <td className="py-2 px-2">
                            <input
                              type="text"
                              value={row.name}
                              onChange={e => updateRow(row.tempId, { name: e.target.value })}
                              className="w-full px-2 py-1 bg-slate-900 border border-slate-700 rounded-lg text-xs font-semibold text-white focus:outline-none focus:border-emerald-500"
                            />
                          </td>
                          <td className="py-2 px-2">
                            <input
                              type="text"
                              value={row.category}
                              onChange={e => updateRow(row.tempId, { category: e.target.value })}
                              className="w-full px-2 py-1 bg-slate-900 border border-slate-700 rounded-lg text-xs text-slate-200 focus:outline-none focus:border-emerald-500"
                            />
                          </td>
                          <td className="py-2 px-2">
                            <input
                              type="number"
                              min={0}
                              value={row.costPrice || ''}
                              onChange={e => updateRow(row.tempId, { costPrice: Number(e.target.value) || 0 })}
                              className="w-full px-2 py-1 bg-slate-900 border border-slate-700 rounded-lg text-xs font-mono text-slate-200 focus:outline-none focus:border-emerald-500"
                            />
                          </td>
                          <td className="py-2 px-2">
                            <input
                              type="number"
                              min={0}
                              value={row.price || ''}
                              onChange={e => updateRow(row.tempId, { price: Number(e.target.value) || 0 })}
                              className="w-full px-2 py-1 bg-slate-900 border border-slate-700 rounded-lg text-xs font-mono font-bold text-emerald-400 focus:outline-none focus:border-emerald-500"
                            />
                          </td>
                          <td className="py-2 px-2">
                            <input
                              type="number"
                              min={0}
                              value={row.stock}
                              onChange={e => updateRow(row.tempId, { stock: Number(e.target.value) || 0 })}
                              className="w-full px-2 py-1 bg-slate-900 border border-slate-700 rounded-lg text-xs font-mono text-white focus:outline-none focus:border-emerald-500"
                            />
                          </td>
                          <td className="py-2 px-2">
                            <input
                              type="text"
                              value={row.unit}
                              onChange={e => updateRow(row.tempId, { unit: e.target.value })}
                              className="w-full px-2 py-1 bg-slate-900 border border-slate-700 rounded-lg text-xs text-slate-200 focus:outline-none focus:border-emerald-500"
                            />
                          </td>
                          <td className="py-2 px-2 text-center">
                            <button
                              type="button"
                              onClick={() => removeRow(row.tempId)}
                              className="p-1 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-950/60 transition cursor-pointer"
                              title="Hapus baris"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <p className="text-[11px] text-slate-400 flex items-center justify-between">
                <span>Tip: Anda dapat langsung mengedit teks, harga, atau stok pada tabel preview di atas sebelum disimpan.</span>
                <span className="font-mono text-emerald-400">
                  Estimasi nilai stok masuk: {formatRupiah(
                    rows
                      .filter(r => r.selected && !r.error)
                      .reduce((sum, r) => sum + (r.costPrice > 0 ? r.costPrice : r.price) * r.stock, 0)
                  )}
                </span>
              </p>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 sm:px-6 py-4 border-t border-slate-800 bg-slate-950/60 rounded-b-3xl shrink-0">
          <span className="text-xs text-slate-400">
            {rows.length > 0
              ? `${stats.selectedCount} barang siap disimpan ke Google Cloud Firestore`
              : 'Belum ada file Excel yang diunggah'}
          </span>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={handleClose}
              disabled={isSaving}
              className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs sm:text-sm font-semibold transition cursor-pointer"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleSaveImport}
              disabled={isSaving || stats.selectedCount === 0}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-500 text-white text-xs sm:text-sm font-bold shadow-lg shadow-emerald-600/20 transition cursor-pointer disabled:cursor-not-allowed"
            >
              {isSaving ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Menyimpan...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Simpan {stats.selectedCount > 0 ? `${stats.selectedCount} ` : ''}Barang ke Katalog</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
