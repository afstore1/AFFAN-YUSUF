import React, { useState, useRef, useMemo } from 'react';
import { usePos } from '../context/PosContext';
import { formatRupiah } from '../utils/format';
import {
  Camera,
  Upload,
  X,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Trash2,
  Plus,
  ZoomIn,
  ZoomOut,
  RotateCw,
  ReceiptText,
  Sparkles,
  Wallet,
} from 'lucide-react';

interface ScannedRow {
  tempId: string;
  selected: boolean;
  action: 'create' | 'restock';
  matchedProductId?: string;
  matchedProductName?: string;
  matchedCurrentStock?: number;
  name: string;
  code: string;
  category: string;
  quantity: number;
  unit: string;
  costPrice: number;
  price: number; // Harga Jual
  confidence: 'high' | 'medium' | 'low';
  notes: string;
}

interface ReceiptScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  existingCategories: string[];
  onSuccess?: (message: string) => void;
}

// Keep receipt resolution sharp (up to 1800px) so small printed text & digits are crystal clear
function prepareImageDataUrl(file: File, rotationDeg: number = 0): Promise<{ dataUrl: string; base64: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.onload = ev => {
      const img = new Image();
      img.onerror = () => reject(new Error('File gambar rusak atau format tidak didukung.'));
      img.onload = () => {
        const maxDim = 1800;
        let width = img.width;
        let height = img.height;

        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }

        const isRotatedQuarter = rotationDeg % 180 !== 0;
        const canvas = document.createElement('canvas');
        canvas.width = isRotatedQuarter ? height : width;
        canvas.height = isRotatedQuarter ? width : height;

        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas tidak tersedia di browser ini.'));
          return;
        }

        // Fill white background for transparent PNGs
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        ctx.translate(canvas.width / 2, canvas.height / 2);
        ctx.rotate((rotationDeg * Math.PI) / 180);
        ctx.drawImage(img, -width / 2, -height / 2, width, height);

        const mimeType = 'image/jpeg';
        const dataUrl = canvas.toDataURL(mimeType, 0.9);
        const base64 = dataUrl.split(',')[1] || '';
        resolve({ dataUrl, base64, mimeType });
      };
      img.src = ev.target?.result as string;
    };
    reader.readAsDataURL(file);
  });
}

function rotateExistingDataUrl(dataUrl: string, rotationDeg: number): Promise<{ dataUrl: string; base64: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onerror = () => reject(new Error('Gagal memutar foto struk.'));
    img.onload = () => {
      const isRotatedQuarter = rotationDeg % 180 !== 0;
      const canvas = document.createElement('canvas');
      canvas.width = isRotatedQuarter ? img.height : img.width;
      canvas.height = isRotatedQuarter ? img.width : img.height;

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas tidak tersedia.'));
        return;
      }
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.rotate((rotationDeg * Math.PI) / 180);
      ctx.drawImage(img, -img.width / 2, -img.height / 2);

      const mimeType = 'image/jpeg';
      const nextUrl = canvas.toDataURL(mimeType, 0.9);
      const base64 = nextUrl.split(',')[1] || '';
      resolve({ dataUrl: nextUrl, base64, mimeType });
    };
    img.src = dataUrl;
  });
}

export const ReceiptScannerModal: React.FC<ReceiptScannerModalProps> = ({
  isOpen,
  onClose,
  existingCategories,
  onSuccess,
}) => {
  const { products, bulkImportProducts, addStockPurchase } = usePos();
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [imageBase64, setImageBase64] = useState<string>('');
  const [mimeType, setMimeType] = useState<string>('image/jpeg');
  const [zoom, setZoom] = useState<number>(1);

  const [isScanning, setIsScanning] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [hasScanned, setHasScanned] = useState(false);

  // Extracted metadata
  const [supplierName, setSupplierName] = useState('');
  const [receiptDate, setReceiptDate] = useState(new Date().toISOString().split('T')[0]);
  const [receiptNumber, setReceiptNumber] = useState('');
  const [printedGrandTotal, setPrintedGrandTotal] = useState(0);
  const [discountOrTaxNote, setDiscountOrTaxNote] = useState('');
  const [rows, setRows] = useState<ScannedRow[]>([]);

  // Option to automatically record spending into "Update Stok Barang"
  const [recordExpense, setRecordExpense] = useState(true);

  const findExistingMatch = (name: string, code: string) => {
    const cleanCode = code.trim().toLowerCase();
    const cleanName = name.trim().toLowerCase();

    if (cleanCode) {
      const byCode = products.find(p => p.code.trim().toLowerCase() === cleanCode);
      if (byCode) return byCode;
    }

    if (cleanName.length >= 4) {
      const exactName = products.find(p => p.name.trim().toLowerCase() === cleanName);
      if (exactName) return exactName;

      // Partial match when one clearly contains the other
      const fuzzy = products.find(p => {
        const pn = p.name.trim().toLowerCase();
        return pn.length >= 5 && (pn.includes(cleanName) || cleanName.includes(pn));
      });
      if (fuzzy) return fuzzy;
    }
    return undefined;
  };

  const resetAll = () => {
    setPreviewUrl('');
    setImageBase64('');
    setMimeType('image/jpeg');
    setZoom(1);
    setHasScanned(false);
    setErrorMsg('');
    setSupplierName('');
    setReceiptDate(new Date().toISOString().split('T')[0]);
    setReceiptNumber('');
    setPrintedGrandTotal(0);
    setDiscountOrTaxNote('');
    setRows([]);
    setRecordExpense(true);
  };

  const handleClose = () => {
    if (isScanning || isSaving) return;
    resetAll();
    onClose();
  };

  const runScan = async (b64: string, mime: string) => {
    setIsScanning(true);
    setErrorMsg('');
    try {
      const resp = await fetch('/api/scan-receipt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: b64,
          mimeType: mime,
          existingCategories,
        }),
      });

      const json = await resp.json().catch(() => ({}));
      if (!resp.ok || !json.success) {
        throw new Error(json.message || 'Gagal membaca foto struk pembelanjaan.');
      }

      const data = json.data;
      setSupplierName(data.supplierName || '');
      setReceiptDate(data.receiptDate || new Date().toISOString().split('T')[0]);
      setReceiptNumber(data.receiptNumber || '');
      setPrintedGrandTotal(Number(data.grandTotal) || 0);
      setDiscountOrTaxNote(data.discountOrTaxNote || '');

      const scannedRows: ScannedRow[] = (data.items || []).map((it: any, idx: number) => {
        const matched = findExistingMatch(it.name || '', it.code || '');
        const costPrice = Math.max(0, Math.round(Number(it.costPrice) || 0));
        const suggestedPrice =
          matched && matched.price > 0
            ? matched.price
            : Math.max(0, Math.round(Number(it.suggestedPrice) || 0));

        return {
          tempId: `ocr-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
          selected: true,
          action: matched ? 'restock' : 'create',
          matchedProductId: matched?.id,
          matchedProductName: matched?.name,
          matchedCurrentStock: matched?.stock,
          name: String(it.name || '').trim(),
          code: matched ? matched.code : String(it.code || '').trim(),
          category: matched ? matched.category : String(it.category || 'Sembako').trim(),
          quantity: Math.max(1, Math.round(Number(it.quantity) || 1)),
          unit: matched ? matched.unit : String(it.unit || 'pcs').trim(),
          costPrice,
          price: suggestedPrice,
          confidence: it.confidence === 'high' || it.confidence === 'low' ? it.confidence : 'medium',
          notes: String(it.notes || '').trim(),
        };
      });

      setRows(scannedRows);
      setHasScanned(true);

      if (scannedRows.length === 0) {
        setErrorMsg(
          'Foto berhasil diproses tetapi tidak ada daftar barang yang terbaca jelas. Coba foto lebih dekat, lurus, dan cukup cahaya.'
        );
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Terjadi kesalahan saat membaca foto struk.');
    } finally {
      setIsScanning(false);
    }
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setErrorMsg('Mohon pilih file foto struk (JPG, PNG, WebP).');
      return;
    }

    setErrorMsg('');
    setHasScanned(false);
    setRows([]);
    try {
      const prepared = await prepareImageDataUrl(file, 0);
      setPreviewUrl(prepared.dataUrl);
      setImageBase64(prepared.base64);
      setMimeType(prepared.mimeType);
      setZoom(1);
      await runScan(prepared.base64, prepared.mimeType);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal memproses foto struk.');
    }
  };

  const handleRotateImage = async () => {
    if (!previewUrl || isScanning) return;
    try {
      const rotated = await rotateExistingDataUrl(previewUrl, 90);
      setPreviewUrl(rotated.dataUrl);
      setImageBase64(rotated.base64);
      setMimeType(rotated.mimeType);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal memutar foto.');
    }
  };

  const updateRow = (tempId: string, patch: Partial<ScannedRow>) => {
    setRows(prev => prev.map(r => (r.tempId === tempId ? { ...r, ...patch } : r)));
  };

  const removeRow = (tempId: string) => {
    setRows(prev => prev.filter(r => r.tempId !== tempId));
  };

  const handleAddManualRow = () => {
    setRows(prev => [
      ...prev,
      {
        tempId: `manual-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        selected: true,
        action: 'create',
        name: '',
        code: '',
        category: existingCategories[0] || 'Sembako',
        quantity: 1,
        unit: 'pcs',
        costPrice: 0,
        price: 0,
        confidence: 'high',
        notes: 'Ditambahkan manual',
      },
    ]);
  };

  const selectedRows = useMemo(() => rows.filter(r => r.selected && r.name.trim()), [rows]);
  const computedTotal = useMemo(
    () => selectedRows.reduce((sum, r) => sum + r.costPrice * r.quantity, 0),
    [selectedRows]
  );

  const handleSave = async () => {
    if (selectedRows.length === 0) {
      setErrorMsg('Pilih minimal 1 barang yang memiliki nama valid.');
      return;
    }

    const missingPrice = selectedRows.some(r => r.price <= 0);
    if (missingPrice) {
      setErrorMsg('Pastikan semua barang yang dipilih sudah diisi Harga Jual (> Rp 0).');
      return;
    }

    setErrorMsg('');
    setIsSaving(true);
    try {
      const payload = selectedRows.map(r => ({
        mode: r.action === 'restock' && r.matchedProductId ? ('restock' as const) : ('create' as const),
        existingProductId: r.action === 'restock' ? r.matchedProductId : undefined,
        code: r.code.trim(),
        name: r.name.trim(),
        category: r.category.trim() || 'Sembako',
        costPrice: r.costPrice,
        price: r.price,
        stock: r.quantity,
        unit: r.unit.trim() || 'pcs',
        description: supplierName
          ? `Struk distributor: ${supplierName}${receiptNumber ? ` (#${receiptNumber})` : ''}`
          : '',
      }));

      const res = await bulkImportProducts(payload);

      if (res.success && recordExpense) {
        const expenseAmount = computedTotal > 0 ? computedTotal : printedGrandTotal;
        if (expenseAmount > 0) {
          const itemSummary = selectedRows
            .slice(0, 3)
            .map(r => r.name)
            .join(', ');
          const extraCount = selectedRows.length > 3 ? ` +${selectedRows.length - 3} barang lainnya` : '';
          addStockPurchase({
            date: receiptDate || new Date().toISOString().split('T')[0],
            amount: expenseAmount,
            description: `Belanja stok ${supplierName ? `dari ${supplierName}` : 'distributor'}${
              receiptNumber ? ` (#${receiptNumber})` : ''
            }: ${itemSummary}${extraCount}`,
          });
        }
      }

      if (res.success) {
        const expenseNote =
          recordExpense && (computedTotal > 0 || printedGrandTotal > 0)
            ? ' Pengeluaran juga telah dicatat ke Update Stok Barang.'
            : '';
        onSuccess?.(`${res.message}${expenseNote}`);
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
    <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-2.5 sm:p-4 overflow-y-auto">
      <div className="relative w-full max-w-7xl bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl my-3 text-slate-100 flex flex-col max-h-[94vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center text-sky-400">
              <Camera className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-base sm:text-lg text-white flex items-center gap-2">
                Foto Struk Pembelanjaan Distributor
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-950 text-sky-300 border border-sky-800 flex items-center gap-1">
                  <Sparkles className="w-2.5 h-2.5" /> Baca Otomatis
                </span>
              </h3>
              <p className="text-xs text-slate-400">
                Cukup foto nota/struk dari distributor — nama barang, jumlah, dan harga beli otomatis terbaca & bisa diperiksa jelas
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

        {/* Hidden Inputs */}
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handleFileSelected}
          className="hidden"
        />
        <input
          ref={galleryInputRef}
          type="file"
          accept="image/*"
          onChange={handleFileSelected}
          className="hidden"
        />

        {/* Body */}
        <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-4">
          {!previewUrl ? (
            /* Upload / Camera Entry View */
            <div className="border-2 border-dashed border-slate-700 rounded-3xl bg-slate-950/60 p-8 sm:p-12 text-center space-y-5">
              <div className="w-16 h-16 mx-auto rounded-2xl bg-sky-500/10 border border-sky-500/30 flex items-center justify-center text-sky-400">
                <ReceiptText className="w-8 h-8" />
              </div>
              <div className="space-y-1.5 max-w-md mx-auto">
                <h4 className="text-base sm:text-lg font-extrabold text-white">
                  Ambil Foto atau Unggah Struk Distributor
                </h4>
                <p className="text-xs sm:text-sm text-slate-400">
                  Mendukung struk thermal, nota faktur grosir, maupun nota tulisan tangan. Pastikan foto terang, lurus, dan seluruh baris barang terlihat utuh.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  className="flex items-center gap-2 px-5 py-3 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-sm font-bold shadow-lg shadow-sky-600/25 transition cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                  <span>Buka Kamera & Foto Struk</span>
                </button>
                <button
                  type="button"
                  onClick={() => galleryInputRef.current?.click()}
                  className="flex items-center gap-2 px-5 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 text-sm font-semibold transition cursor-pointer"
                >
                  <Upload className="w-4 h-4 text-sky-400" />
                  <span>Pilih Foto dari Galeri / File</span>
                </button>
              </div>
            </div>
          ) : (
            /* Split View: Left Receipt Photo Viewer + Right Extracted Items Table */
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Left: Zoomable Receipt Photo */}
              <div className="lg:col-span-5 flex flex-col bg-slate-950 border border-slate-800 rounded-2xl overflow-hidden">
                <div className="flex items-center justify-between px-3 py-2 border-b border-slate-800 bg-slate-900/90 gap-2">
                  <span className="text-xs font-bold text-slate-200 truncate">Foto Struk Asli</span>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => setZoom(z => Math.max(1, Number((z - 0.25).toFixed(2))))}
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                      title="Perkecil"
                    >
                      <ZoomOut className="w-3.5 h-3.5" />
                    </button>
                    <span className="text-[10px] font-mono text-slate-400 w-10 text-center">
                      {Math.round(zoom * 100)}%
                    </span>
                    <button
                      type="button"
                      onClick={() => setZoom(z => Math.min(3, Number((z + 0.25).toFixed(2))))}
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                      title="Perbesar"
                    >
                      <ZoomIn className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={handleRotateImage}
                      disabled={isScanning}
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer disabled:opacity-50"
                      title="Putar foto 90°"
                    >
                      <RotateCw className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="overflow-auto max-h-[420px] lg:max-h-[540px] p-3 bg-slate-950 flex items-start justify-center">
                  <img
                    src={previewUrl}
                    alt="Foto Struk Distributor"
                    style={{ width: `${zoom * 100}%`, maxWidth: 'none' }}
                    className="rounded-lg border border-slate-800 shadow-md transition-all duration-150"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 border-t border-slate-800 bg-slate-900/70">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => cameraInputRef.current?.click()}
                      disabled={isScanning}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium cursor-pointer disabled:opacity-50 flex items-center gap-1"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      <span>Foto Ulang</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => galleryInputRef.current?.click()}
                      disabled={isScanning}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium cursor-pointer disabled:opacity-50"
                    >
                      Ganti File
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => runScan(imageBase64, mimeType)}
                    disabled={isScanning || !imageBase64}
                    className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isScanning ? 'animate-spin' : ''}`} />
                    <span>{isScanning ? 'Membaca...' : 'Baca Ulang Struk'}</span>
                  </button>
                </div>
              </div>

              {/* Right: Extracted Data */}
              <div className="lg:col-span-7 flex flex-col space-y-4">
                {errorMsg && (
                  <div className="p-3.5 bg-rose-950/70 border border-rose-800 rounded-xl text-xs text-rose-200 flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                {isScanning ? (
                  <div className="flex-1 min-h-[300px] bg-slate-950/60 border border-slate-800 rounded-2xl flex flex-col items-center justify-center p-8 text-center space-y-3">
                    <div className="w-14 h-14 rounded-2xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center">
                      <RefreshCw className="w-7 h-7 text-sky-400 animate-spin" />
                    </div>
                    <h4 className="font-bold text-white text-base">Sedang Membaca Isi Struk Distributor...</h4>
                    <p className="text-xs text-slate-400 max-w-sm">
                      Sistem sedang mengenali nama distributor, tanggal, daftar barang, jumlah beli, dan harga satuan agar Anda tinggal memeriksa dan menyimpan.
                    </p>
                  </div>
                ) : (
                  <>
                    {/* Receipt Metadata */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 bg-slate-950/70 border border-slate-800 p-3.5 rounded-2xl text-xs">
                      <div>
                        <label className="block text-[10px] uppercase tracking-wider text-slate-400 mb-1">
                          Nama Distributor
                        </label>
                        <input
                          type="text"
                          value={supplierName}
                          onChange={e => setSupplierName(e.target.value)}
                          placeholder="Contoh: PT Sumber Makmur"
                          className="w-full px-2.5 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-white text-xs focus:outline-none focus:border-sky-500"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] uppercase tracking-wider text-slate-400 mb-1">
                          Tanggal Struk
                        </label>
                        <input
                          type="date"
                          value={receiptDate}
                          onChange={e => setReceiptDate(e.target.value)}
                          className="w-full px-2.5 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-white text-xs focus:outline-none focus:border-sky-500"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] uppercase tracking-wider text-slate-400 mb-1">
                          No. Nota / Faktur
                        </label>
                        <input
                          type="text"
                          value={receiptNumber}
                          onChange={e => setReceiptNumber(e.target.value)}
                          placeholder="Opsional"
                          className="w-full px-2.5 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-white font-mono text-xs focus:outline-none focus:border-sky-500"
                        />
                      </div>
                    </div>

                    {discountOrTaxNote && (
                      <div className="px-3 py-2 bg-amber-950/30 border border-amber-800/50 rounded-xl text-[11px] text-amber-200">
                        <strong className="text-amber-300">Catatan pada struk:</strong> {discountOrTaxNote}
                      </div>
                    )}

                    {/* Items Header */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-xs font-bold text-white">
                        Barang Terbaca ({rows.length} baris)
                        {printedGrandTotal > 0 && (
                          <span className="ml-2 text-[11px] font-normal text-slate-400">
                            • Total di struk: <strong className="text-sky-300 font-mono">{formatRupiah(printedGrandTotal)}</strong>
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={handleAddManualRow}
                        className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-semibold cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5 text-emerald-400" />
                        <span>Tambah Baris</span>
                      </button>
                    </div>

                    {/* Extracted Items List */}
                    {hasScanned && rows.length === 0 ? (
                      <div className="p-8 text-center bg-slate-950/60 border border-slate-800 rounded-2xl text-xs text-slate-400">
                        Belum ada baris barang. Coba klik <strong className="text-sky-300">Baca Ulang Struk</strong>, putar foto jika miring, atau klik <strong className="text-emerald-300">Tambah Baris</strong>.
                      </div>
                    ) : (
                      <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
                        {rows.map((row, idx) => (
                          <div
                            key={row.tempId}
                            className={`p-3 rounded-2xl border transition space-y-2.5 ${
                              row.selected
                                ? 'bg-slate-950/80 border-slate-700'
                                : 'bg-slate-950/30 border-slate-800/60 opacity-60'
                            }`}
                          >
                            {/* Top Row: Checkbox, Confidence Badge, Action Mode, Delete */}
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <input
                                  type="checkbox"
                                  checked={row.selected}
                                  onChange={e => updateRow(row.tempId, { selected: e.target.checked })}
                                  className="accent-sky-500 cursor-pointer"
                                />
                                <span className="text-[11px] font-mono text-slate-500">#{idx + 1}</span>
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                    row.confidence === 'high'
                                      ? 'bg-emerald-950 text-emerald-300 border-emerald-800'
                                      : row.confidence === 'medium'
                                      ? 'bg-amber-950 text-amber-300 border-amber-800'
                                      : 'bg-rose-950 text-rose-300 border-rose-800'
                                  }`}
                                >
                                  {row.confidence === 'high'
                                    ? 'Jelas'
                                    : row.confidence === 'medium'
                                    ? 'Cek Ulang'
                                    : 'Kurang Jelas'}
                                </span>
                                {row.matchedProductId && (
                                  <select
                                    value={row.action}
                                    onChange={e => updateRow(row.tempId, { action: e.target.value as 'create' | 'restock' })}
                                    className="px-2 py-0.5 rounded-lg bg-slate-900 border border-sky-700/70 text-[10px] font-semibold text-sky-300 focus:outline-none"
                                  >
                                    <option value="restock">
                                      Tambah Stok ke "{row.matchedProductName}" ({row.matchedCurrentStock} → {(row.matchedCurrentStock || 0) + row.quantity})
                                    </option>
                                    <option value="create">Simpan sebagai Barang Baru</option>
                                  </select>
                                )}
                              </div>

                              <button
                                type="button"
                                onClick={() => removeRow(row.tempId)}
                                className="p-1 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-950/60 transition cursor-pointer"
                                title="Hapus baris"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>

                            {/* Fields Grid */}
                            <div className="grid grid-cols-2 sm:grid-cols-12 gap-2 text-xs">
                              <div className="col-span-2 sm:col-span-6">
                                <label className="block text-[10px] text-slate-400 mb-0.5">Nama Barang *</label>
                                <input
                                  type="text"
                                  value={row.name}
                                  onChange={e => updateRow(row.tempId, { name: e.target.value })}
                                  placeholder="Nama barang"
                                  className="w-full px-2.5 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-white font-semibold focus:outline-none focus:border-sky-500"
                                />
                              </div>
                              <div className="col-span-1 sm:col-span-3">
                                <label className="block text-[10px] text-slate-400 mb-0.5">Kategori</label>
                                <input
                                  type="text"
                                  value={row.category}
                                  onChange={e => updateRow(row.tempId, { category: e.target.value })}
                                  className="w-full px-2 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-slate-200 focus:outline-none focus:border-sky-500"
                                />
                              </div>
                              <div className="col-span-1 sm:col-span-3">
                                <label className="block text-[10px] text-slate-400 mb-0.5">Kode/Barcode</label>
                                <input
                                  type="text"
                                  value={row.code}
                                  onChange={e => updateRow(row.tempId, { code: e.target.value })}
                                  placeholder="Otomatis"
                                  className="w-full px-2 py-1.5 bg-slate-900 border border-slate-700 rounded-lg font-mono text-slate-200 focus:outline-none focus:border-sky-500"
                                />
                              </div>

                              <div className="col-span-1 sm:col-span-2">
                                <label className="block text-[10px] text-slate-400 mb-0.5">Qty</label>
                                <input
                                  type="number"
                                  min={1}
                                  value={row.quantity}
                                  onChange={e => updateRow(row.tempId, { quantity: Math.max(1, Number(e.target.value) || 1) })}
                                  className="w-full px-2 py-1.5 bg-slate-900 border border-slate-700 rounded-lg font-mono text-white focus:outline-none focus:border-sky-500"
                                />
                              </div>
                              <div className="col-span-1 sm:col-span-2">
                                <label className="block text-[10px] text-slate-400 mb-0.5">Satuan</label>
                                <input
                                  type="text"
                                  value={row.unit}
                                  onChange={e => updateRow(row.tempId, { unit: e.target.value })}
                                  className="w-full px-2 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-slate-200 focus:outline-none focus:border-sky-500"
                                />
                              </div>
                              <div className="col-span-1 sm:col-span-3">
                                <label className="block text-[10px] text-slate-400 mb-0.5">Harga Beli / Unit</label>
                                <input
                                  type="number"
                                  min={0}
                                  value={row.costPrice || ''}
                                  onChange={e => updateRow(row.tempId, { costPrice: Number(e.target.value) || 0 })}
                                  className="w-full px-2 py-1.5 bg-slate-900 border border-slate-700 rounded-lg font-mono text-amber-300 focus:outline-none focus:border-sky-500"
                                />
                              </div>
                              <div className="col-span-1 sm:col-span-3">
                                <label className="block text-[10px] text-slate-400 mb-0.5">Harga Jual Toko *</label>
                                <input
                                  type="number"
                                  min={0}
                                  value={row.price || ''}
                                  onChange={e => updateRow(row.tempId, { price: Number(e.target.value) || 0 })}
                                  className="w-full px-2 py-1.5 bg-slate-900 border border-slate-700 rounded-lg font-mono font-bold text-emerald-400 focus:outline-none focus:border-sky-500"
                                />
                              </div>
                              <div className="col-span-2 sm:col-span-2 flex flex-col justify-end text-right pb-1">
                                <span className="text-[10px] text-slate-400">Subtotal Beli</span>
                                <span className="font-mono font-bold text-white text-xs">
                                  {formatRupiah(row.costPrice * row.quantity)}
                                </span>
                              </div>
                            </div>

                            {row.notes && (
                              <p className="text-[10px] text-slate-400 italic pl-1">
                                Catatan bacaan: {row.notes}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Auto record into Stock Purchases (Update Stok Barang) */}
                    {rows.length > 0 && (
                      <label className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-950/25 border border-amber-800/40 cursor-pointer text-xs">
                        <input
                          type="checkbox"
                          checked={recordExpense}
                          onChange={e => setRecordExpense(e.target.checked)}
                          className="accent-amber-500 mt-0.5 cursor-pointer"
                        />
                        <div className="space-y-0.5">
                          <span className="font-bold text-amber-300 flex items-center gap-1.5">
                            <Wallet className="w-3.5 h-3.5" />
                            Catat total belanja ini ke menu Update Stok Barang (Belanja Stok)
                          </span>
                          <p className="text-[11px] text-slate-400">
                            Nominal <strong className="text-amber-200 font-mono">{formatRupiah(computedTotal > 0 ? computedTotal : printedGrandTotal)}</strong> akan otomatis masuk ke Laporan & Buku Kas sebagai pengeluaran belanja stok.
                          </p>
                        </div>
                      </label>
                    )}
                  </>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 sm:px-6 py-4 border-t border-slate-800 bg-slate-950/60 rounded-b-3xl shrink-0">
          <div className="text-xs text-slate-300">
            {selectedRows.length > 0 ? (
              <span>
                <strong>{selectedRows.length} barang</strong> dipilih • Total belanja:{' '}
                <strong className="font-mono text-sky-400">{formatRupiah(computedTotal)}</strong>
              </span>
            ) : (
              <span className="text-slate-400">Ambil foto atau unggah struk distributor untuk mulai membaca barang</span>
            )}
          </div>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={handleClose}
              disabled={isScanning || isSaving}
              className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs sm:text-sm font-semibold transition cursor-pointer"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={isScanning || isSaving || selectedRows.length === 0}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:bg-slate-800 disabled:text-slate-500 text-white text-xs sm:text-sm font-bold shadow-lg shadow-sky-600/20 transition cursor-pointer disabled:cursor-not-allowed"
            >
              {isSaving ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Menyimpan...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Simpan {selectedRows.length > 0 ? `${selectedRows.length} ` : ''}Barang</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
