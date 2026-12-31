import React, { useState, useEffect } from 'react';
import { usePos } from '../context/PosContext';
import { Product } from '../types';
import { formatRupiah } from '../utils/format';
import { X, PackagePlus, Plus, Minus, Zap, CheckCircle2, AlertCircle } from 'lucide-react';

interface QuickItemModalProps {
  isOpen: boolean;
  initialName?: string;
  onClose: () => void;
  onAddItem: (product: Product, quantity: number, savedToCatalog: boolean) => void;
}

const COMMON_UNITS = ['pcs', 'bks', 'botol', 'pack', 'dus', 'kg', 'liter', 'renteng', 'strip', 'unit', 'set', 'lembar'];

export const QuickItemModal: React.FC<QuickItemModalProps> = ({
  isOpen,
  initialName = '',
  onClose,
  onAddItem,
}) => {
  const { currentUser, products, addProduct } = usePos();
  const isSuperAdmin = currentUser?.role === 'super_admin';

  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [costPrice, setCostPrice] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [unit, setUnit] = useState('pcs');
  const [saveToCatalog, setSaveToCatalog] = useState(false);
  const [category, setCategory] = useState('Umum');
  const [catalogStock, setCatalogStock] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Existing categories for dropdown when saving to catalog
  const existingCategories = React.useMemo(() => {
    const set = new Set<string>(['Umum', 'Sembako', 'Minuman', 'Makanan', 'Kebutuhan Rumah Tangga', 'Lainnya']);
    products.forEach(p => {
      if (p.category && p.category.trim()) set.add(p.category.trim());
    });
    return Array.from(set);
  }, [products]);

  useEffect(() => {
    if (isOpen) {
      setName(initialName.trim());
      setPrice('');
      setCostPrice('');
      setQuantity(1);
      setUnit('pcs');
      setSaveToCatalog(false);
      setCategory('Umum');
      setCatalogStock('');
      setErrorMsg('');
    }
  }, [isOpen, initialName]);

  if (!isOpen) return null;

  const numericPrice = Math.max(0, Math.round(Number(price) || 0));
  const numericCost = isSuperAdmin ? Math.max(0, Math.round(Number(costPrice) || 0)) : 0;
  const numericQty = Math.max(1, Math.round(Number(quantity) || 1));
  const subtotal = numericPrice * numericQty;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const cleanName = name.trim();
    if (!cleanName) {
      setErrorMsg('Nama barang wajib diisi.');
      return;
    }
    if (numericPrice <= 0) {
      setErrorMsg('Harga jual harus lebih dari Rp 0.');
      return;
    }

    const cleanUnit = unit.trim() || 'pcs';

    if (isSuperAdmin && saveToCatalog) {
      const uniqueCode = `DDK-${Date.now().toString().slice(-6)}`;
      const parsedCatalogStock = catalogStock.trim() !== '' ? Math.max(numericQty, Math.round(Number(catalogStock) || numericQty)) : Math.max(10, numericQty);
      const res = addProduct({
        code: uniqueCode,
        name: cleanName,
        category: category.trim() || 'Umum',
        price: numericPrice,
        costPrice: numericCost,
        stock: parsedCatalogStock,
        unit: cleanUnit,
        minStockAlert: 3,
        description: 'Ditambahkan dari Kasir (Barang Dadakan)',
      });

      if (!res.success || !res.product) {
        setErrorMsg(res.message || 'Gagal menyimpan barang ke katalog.');
        return;
      }

      onAddItem(res.product, numericQty, true);
      onClose();
      return;
    }

    // Pure ad-hoc ready item (tidak mengotori katalog, tidak memotong stok katalog, tampil normal di struk)
    const customProduct: Product = {
      id: `custom-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
      code: 'READY',
      name: cleanName,
      category: 'Barang Dadakan',
      price: numericPrice,
      costPrice: numericCost,
      stock: 999999,
      unit: cleanUnit,
      minStockAlert: 0,
    };

    onAddItem(customProduct, numericQty, false);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="relative w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-5 sm:p-6 shadow-2xl my-6 text-slate-100">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
              <Zap className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-white">Input Barang Dadakan</h2>
              <p className="text-[11px] text-slate-400">
                Langsung masuk keranjang & struk meski belum ada di katalog
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {errorMsg && (
          <div className="mt-4 p-3 bg-rose-950/60 border border-rose-800/80 rounded-xl text-xs text-rose-300 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
            <span>{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4 text-xs sm:text-sm">
          {/* Nama Barang */}
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              Nama Barang yang Diminta Konsumen <span className="text-rose-400">*</span>
            </label>
            <input
              type="text"
              autoFocus
              required
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder="Contoh: Baterai AA, Rokok Surya, Kabel USB..."
              className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500 focus:border-amber-500"
            />
          </div>

          {/* Harga Jual & Satuan */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-7">
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Harga Jual Satuan (Rp) <span className="text-rose-400">*</span>
              </label>
              <div className="relative">
                <span className="absolute left-3 top-2.5 text-xs font-bold text-slate-400">Rp</span>
                <input
                  type="number"
                  min="1"
                  required
                  value={price}
                  onChange={e => setPrice(e.target.value)}
                  placeholder="0"
                  className="w-full pl-9 pr-3 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-white font-mono font-bold focus:outline-none focus:ring-2 focus:ring-amber-500 focus:border-amber-500"
                />
              </div>
            </div>

            <div className="sm:col-span-5">
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Satuan
              </label>
              <select
                value={unit}
                onChange={e => setUnit(e.target.value)}
                className="w-full px-3 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-amber-500 focus:border-amber-500"
              >
                {COMMON_UNITS.map(u => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Jumlah (Qty) */}
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              Jumlah Beli (Qty)
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setQuantity(prev => Math.max(1, prev - 1))}
                className="w-10 h-10 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center transition cursor-pointer shrink-0 border border-slate-700"
              >
                <Minus className="w-4 h-4" />
              </button>
              <input
                type="number"
                min="1"
                value={quantity}
                onChange={e => setQuantity(Math.max(1, Math.round(Number(e.target.value) || 1)))}
                className="w-full py-2 text-center bg-slate-950 border border-slate-700 rounded-xl text-white font-extrabold text-base font-mono focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
              <button
                type="button"
                onClick={() => setQuantity(prev => prev + 1)}
                className="w-10 h-10 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center transition cursor-pointer shrink-0 border border-slate-700"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Super Admin Only: Harga Modal & Opsi Simpan ke Katalog */}
          {isSuperAdmin && (
            <div className="space-y-3 pt-2 border-t border-slate-800">
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">
                  Harga Modal / Beli (Rp) <span className="text-[10px] text-slate-500">(Opsional, untuk hitung laba)</span>
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-2.5 text-xs font-bold text-slate-500">Rp</span>
                  <input
                    type="number"
                    min="0"
                    value={costPrice}
                    onChange={e => setCostPrice(e.target.value)}
                    placeholder="0"
                    className="w-full pl-9 pr-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-slate-200 font-mono text-xs sm:text-sm focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <label className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-950/70 border border-slate-800 hover:border-emerald-700/60 cursor-pointer transition">
                <input
                  type="checkbox"
                  checked={saveToCatalog}
                  onChange={e => setSaveToCatalog(e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded accent-emerald-500 cursor-pointer"
                />
                <div className="text-xs leading-snug">
                  <span className="font-bold text-slate-200 flex items-center gap-1.5">
                    <PackagePlus className="w-3.5 h-3.5 text-emerald-400" />
                    Sekaligus simpan ke Katalog Barang
                  </span>
                  <span className="text-[11px] text-slate-400 block mt-0.5">
                    Biarkan kosong jika hanya untuk transaksi kali ini saja (tidak mengubah katalog).
                  </span>
                </div>
              </label>

              {saveToCatalog && (
                <div className="grid grid-cols-2 gap-3 p-3 rounded-xl bg-emerald-950/20 border border-emerald-900/40">
                  <div>
                    <label className="block text-[11px] font-medium text-emerald-300 mb-1">Kategori Katalog</label>
                    <select
                      value={category}
                      onChange={e => setCategory(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-slate-950 border border-emerald-900/60 rounded-lg text-xs text-white focus:outline-none focus:border-emerald-500"
                    >
                      {existingCategories.map(cat => (
                        <option key={cat} value={cat}>{cat}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-emerald-300 mb-1">Stok Awal Katalog</label>
                    <input
                      type="number"
                      min={numericQty}
                      value={catalogStock}
                      onChange={e => setCatalogStock(e.target.value)}
                      placeholder={`${Math.max(10, numericQty)}`}
                      className="w-full px-2.5 py-1.5 bg-slate-950 border border-emerald-900/60 rounded-lg text-xs text-white font-mono focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Subtotal Preview */}
          <div className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800 flex items-center justify-between">
            <div>
              <span className="text-[11px] text-slate-400 block">Subtotal Barang</span>
              <span className="text-xs text-slate-300">
                {numericQty} {cleanUnitPreview(unit)} × {formatRupiah(numericPrice)}
              </span>
            </div>
            <span className="text-lg sm:text-xl font-extrabold text-amber-400 font-mono">
              {formatRupiah(subtotal)}
            </span>
          </div>

          {/* Actions */}
          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold text-xs sm:text-sm transition cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              className="py-2.5 px-4 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 shadow-lg shadow-amber-600/25 transition cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Masukkan Keranjang</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

function cleanUnitPreview(unit: string): string {
  return unit.trim() || 'pcs';
}
