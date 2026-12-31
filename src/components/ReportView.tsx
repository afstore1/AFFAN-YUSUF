import React, { useState, useMemo } from 'react';
import { usePos } from '../context/PosContext';
import { Transaction, StockPurchase } from '../types';
import { formatRupiah, formatDateIndo, formatFullDateWithDay } from '../utils/format';
import { ReceiptModal } from './ReceiptModal';
import { 
  BarChart3, 
  Receipt, 
  Calendar, 
  Printer, 
  Download, 
  Trash2,
  TrendingUp, 
  Search, 
  CheckCircle2, 
  Plus, 
  Wallet, 
  Edit3, 
  ArrowDownRight, 
  ChevronDown, 
  ChevronUp, 
  PackageCheck, 
  Clock,
  Info
} from 'lucide-react';

export const ReportView: React.FC = () => {
  const { 
    currentUser, 
    transactions, 
    users, 
    stockPurchases,
    deleteTransaction, 
    addStockPurchase,
    updateStockPurchase,
    deleteStockPurchase
  } = usePos();

  const isSuperAdmin = currentUser?.role === 'super_admin';

  // Sub-tab view: HANYA DUA FITUR SESUAI PERMINTAAN:
  // 1. Laporan Struk Penjualan Barang ('receipts')
  // 2. Update Stok Barang ('purchases')
  const [activeSubTab, setActiveSubTab] = useState<'receipts' | 'purchases'>('receipts');
  const [expandedTxIds, setExpandedTxIds] = useState<Record<string, boolean>>({});

  const toggleExpandTx = (id: string) => {
    setExpandedTxIds(prev => ({ ...prev, [id]: !prev[id] }));
  };

  // Filters for Receipts & Purchases
  const [dateFilter, setDateFilter] = useState<'today' | '7days' | '30days' | 'all'>('all');
  const [selectedCashier, setSelectedCashier] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  
  // Selected transaction to view & reprint receipt
  const [selectedTx, setSelectedTx] = useState<Transaction | null>(null);

  // Modal Delete Transaction
  const [txToDelete, setTxToDelete] = useState<Transaction | null>(null);
  const [restoreStockOnDelete, setRestoreStockOnDelete] = useState(true);
  const [actionFeedback, setActionFeedback] = useState<string>('');

  // Stock Purchase (Belanja Stok) Modal State - 3 FIELDS: Nominal Belanja, Tanggal, Keterangan
  const [isPurchaseModalOpen, setIsPurchaseModalOpen] = useState(false);
  const [editingPurchase, setEditingPurchase] = useState<StockPurchase | null>(null);
  const [purchaseForm, setPurchaseForm] = useState({
    amount: '',
    date: new Date().toISOString().split('T')[0],
    description: '',
  });
  const [purchaseToDelete, setPurchaseToDelete] = useState<StockPurchase | null>(null);

  // Filtered transactions
  const filteredTransactions = useMemo(() => {
    const now = new Date().getTime();

    return transactions.filter(t => {
      // Date filter
      const txTime = new Date(t.date).getTime();
      let matchDate = true;
      if (dateFilter === 'today') {
        const todayStr = new Date().toISOString().split('T')[0];
        matchDate = t.date.startsWith(todayStr);
      } else if (dateFilter === '7days') {
        matchDate = now - txTime <= 7 * 24 * 3600 * 1000;
      } else if (dateFilter === '30days') {
        matchDate = now - txTime <= 30 * 24 * 3600 * 1000;
      }

      // Cashier filter
      let matchCashier = true;
      if (selectedCashier !== 'all') {
        matchCashier = t.cashierId === selectedCashier;
      }

      const matchSearch =
        t.receiptNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (t.customerName && t.customerName.toLowerCase().includes(searchQuery.toLowerCase())) ||
        t.cashierName.toLowerCase().includes(searchQuery.toLowerCase());

      return matchDate && matchCashier && matchSearch;
    }).sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  }, [transactions, dateFilter, selectedCashier, searchQuery]);

  // Filtered Stock Purchases (Update Stok Barang)
  const filteredStockPurchases = useMemo(() => {
    const now = new Date().getTime();
    const todayStr = new Date().toISOString().split('T')[0];

    return stockPurchases.filter(sp => {
      let matchDate = true;
      const spTime = new Date(sp.date).getTime();

      if (dateFilter === 'today') {
        matchDate = sp.date === todayStr;
      } else if (dateFilter === '7days') {
        matchDate = now - spTime <= 7 * 24 * 3600 * 1000;
      } else if (dateFilter === '30days') {
        matchDate = now - spTime <= 30 * 24 * 3600 * 1000;
      }

      const matchSearch =
        !searchQuery ||
        sp.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
        sp.date.includes(searchQuery) ||
        sp.amount.toString().includes(searchQuery);

      return matchDate && matchSearch;
    }).sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  }, [stockPurchases, dateFilter, searchQuery]);

  // Aggregated metrics: Omset berkurang dengan adanya update belanja stok barang
  const totalOmsetKotor = filteredTransactions.reduce((sum, t) => sum + t.total, 0);
  const totalGrossProfit = filteredTransactions.reduce((sum, t) => sum + (t.totalProfit || 0), 0);
  
  // Total nominal belanja dari kolom Update Stok Barang
  const totalBelanjaStok = filteredStockPurchases.reduce((sum, sp) => sum + sp.amount, 0);

  // OMSET BERKURANG DENGAN ADANYA UPDATE BELANJA STOK:
  const totalOmsetBersih = totalOmsetKotor - totalBelanjaStok;

  // Total Keuntungan Bersih (Laba) = Laba Penjualan - Total Belanja Stok (Hanya dilihat Super Admin)
  const totalNetProfit = totalGrossProfit - totalBelanjaStok;

  const totalCount = filteredTransactions.length;
  const avgOrderValue = totalCount > 0 ? Math.round(totalOmsetKotor / totalCount) : 0;
  const netMarginPercent = totalOmsetKotor > 0 ? ((totalNetProfit / totalOmsetKotor) * 100).toFixed(1) : '0';

  // Handle Delete Transaction Execution
  const handleConfirmDeleteTx = () => {
    if (!txToDelete) return;
    const res = deleteTransaction(txToDelete.id, restoreStockOnDelete);
    setTxToDelete(null);
    setActionFeedback(res.message);
    setTimeout(() => setActionFeedback(''), 3500);
  };

  // Stock Purchase Form Open
  const handleOpenAddPurchase = () => {
    setEditingPurchase(null);
    setPurchaseForm({
      amount: '',
      date: new Date().toISOString().split('T')[0],
      description: '',
    });
    setIsPurchaseModalOpen(true);
  };

  const handleOpenEditPurchase = (purchase: StockPurchase) => {
    setEditingPurchase(purchase);
    setPurchaseForm({
      amount: purchase.amount.toString(),
      date: purchase.date,
      description: purchase.description,
    });
    setIsPurchaseModalOpen(true);
  };

  // Handle Submit Stock Purchase (3 fields: Nominal Belanja, Tanggal, Keterangan)
  const handleSubmitPurchase = (e: React.FormEvent) => {
    e.preventDefault();
    const amountNum = Number(purchaseForm.amount) || 0;
    if (amountNum <= 0) {
      alert('Nominal belanja harus lebih dari Rp 0.');
      return;
    }

    if (editingPurchase) {
      const res = updateStockPurchase(editingPurchase.id, {
        amount: amountNum,
        date: purchaseForm.date,
        description: purchaseForm.description,
      });
      setActionFeedback(res.message);
    } else {
      const res = addStockPurchase({
        amount: amountNum,
        date: purchaseForm.date,
        description: purchaseForm.description,
      });
      setActionFeedback(res.message);
    }

    setIsPurchaseModalOpen(false);
    setEditingPurchase(null);
    setTimeout(() => setActionFeedback(''), 3500);
  };

  // Handle Delete Stock Purchase
  const handleConfirmDeletePurchase = () => {
    if (!purchaseToDelete) return;
    const res = deleteStockPurchase(purchaseToDelete.id);
    setPurchaseToDelete(null);
    setActionFeedback(res.message);
    setTimeout(() => setActionFeedback(''), 3500);
  };

  // Download CSV export
  const handleExportCSV = () => {
    if (activeSubTab === 'purchases') {
      if (filteredStockPurchases.length === 0) {
        alert('Tidak ada data belanja stok untuk diekspor.');
        return;
      }
      const headers = ['No', 'Tanggal', 'Nominal Belanja (Rp)', 'Keterangan'];
      const rows = filteredStockPurchases.map((sp, idx) => [
        idx + 1,
        `"${formatDateIndo(sp.date)}"`,
        sp.amount,
        `"${sp.description.replace(/"/g, '""')}"`,
      ]);
      const csvContent = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `laporan-update-stok-barang-${new Date().toISOString().split('T')[0]}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      return;
    }

    if (filteredTransactions.length === 0) {
      alert('Tidak ada transaksi untuk diekspor.');
      return;
    }

    const headers = isSuperAdmin
      ? ['No. Nota', 'Tanggal', 'Kasir', 'Pelanggan', 'Metode Bayar', 'Total Belanja', 'Keuntungan/Laba']
      : ['No. Nota', 'Tanggal', 'Kasir', 'Pelanggan', 'Metode Bayar', 'Total Belanja'];

    const rows = filteredTransactions.map(t => isSuperAdmin ? [
      t.receiptNumber,
      `"${formatDateIndo(t.date)}"`,
      `"${t.cashierName}"`,
      `"${t.customerName || 'Umum'}"`,
      t.paymentMethod.toUpperCase(),
      t.total,
      t.totalProfit,
    ] : [
      t.receiptNumber,
      `"${formatDateIndo(t.date)}"`,
      `"${t.cashierName}"`,
      `"${t.customerName || 'Umum'}"`,
      t.paymentMethod.toUpperCase(),
      t.total,
    ]);

    const csvContent = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `laporan-struk-penjualan-afstore-${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-6 space-y-6">
      
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-900 border border-slate-800 p-5 rounded-2xl shadow-lg">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400 font-bold">
            <BarChart3 className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
              Laporan & Struk
              <span className="text-[10px] bg-emerald-950 text-emerald-300 border border-emerald-800 px-2 py-0.5 rounded-full font-bold">
                {isSuperAdmin ? 'Super Admin' : 'Kasir'}
              </span>
            </h2>
            <p className="text-xs text-slate-400">
              Laporan struk penjualan barang dan update belanja stok barang toko
            </p>
          </div>
        </div>

        {/* Tab Navigation & Export - HANYA DUA MENU: Laporan Struk Penjualan & Update Stok Barang */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center p-1 bg-slate-950 border border-slate-800 rounded-xl">
            <button
              type="button"
              onClick={() => setActiveSubTab('receipts')}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                activeSubTab === 'receipts'
                  ? 'bg-emerald-600 text-white shadow-md'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Receipt className="w-3.5 h-3.5" />
              <span>Laporan Struk Penjualan ({filteredTransactions.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveSubTab('purchases')}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                activeSubTab === 'purchases'
                  ? 'bg-amber-600 text-white shadow-md'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Wallet className="w-3.5 h-3.5 text-amber-300" />
              <span>Update Stok Barang ({filteredStockPurchases.length})</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleExportCSV}
            className="hidden sm:flex items-center gap-1.5 px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-semibold border border-slate-700 transition cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-emerald-400" />
            <span>Ekspor CSV</span>
          </button>
        </div>
      </div>

      {/* Action Feedback Banner */}
      {actionFeedback && (
        <div className="p-3.5 bg-emerald-950/80 border border-emerald-800 rounded-xl text-xs text-emerald-200 flex items-center gap-2 shadow-lg animate-fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{actionFeedback}</span>
        </div>
      )}

      {/* METRICS ROW: KEUNTUNGAN HANYA BISA DILIHAT OLEH SUPER ADMIN */}
      {isSuperAdmin ? (
        /* SUPER ADMIN: 4 KARTU METRIK LENGKAP */
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          
          {/* Metric 1: Total Omset (Berkurang dengan Update Belanja Stok) */}
          <div className="bg-slate-900 border border-slate-800 p-4 rounded-2xl relative overflow-hidden">
            <span className="text-slate-400 text-xs font-medium block">Total Omset (Setelah Belanja Stok)</span>
            <p className={`text-xl sm:text-2xl font-extrabold mt-1 ${totalOmsetBersih >= 0 ? 'text-white' : 'text-rose-400'}`}>
              {formatRupiah(totalOmsetBersih)}
            </p>
            <div className="text-[10px] text-slate-400 mt-1.5 pt-1.5 border-t border-slate-800/80 flex flex-col gap-0.5">
              <div className="flex justify-between items-center">
                <span>Omset Penjualan:</span>
                <span className="text-slate-200 font-medium">+{formatRupiah(totalOmsetKotor)}</span>
              </div>
              <div className="flex justify-between items-center text-amber-400">
                <span>Dipotong Belanja Stok:</span>
                <span className="font-bold">-{formatRupiah(totalBelanjaStok)}</span>
              </div>
            </div>
          </div>

          {/* Metric 2: TOTAL KEUNTUNGAN BERSIH (LABA) - KHUSUS SUPER ADMIN */}
          <div className="bg-slate-900 border border-emerald-800/40 p-4 rounded-2xl relative overflow-hidden shadow-inner">
            <div className="flex items-center justify-between">
              <span className="text-emerald-400 text-xs font-bold block flex items-center gap-1">
                <TrendingUp className="w-3.5 h-3.5" /> Total Keuntungan Bersih (Laba)
              </span>
              <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                totalNetProfit >= 0 
                  ? 'bg-emerald-950 text-emerald-300 border border-emerald-800' 
                  : 'bg-rose-950 text-rose-300 border border-rose-800'
              }`}>
                {netMarginPercent}% Laba
              </span>
            </div>

            <p className={`text-xl sm:text-2xl font-extrabold mt-1 ${
              totalNetProfit >= 0 ? 'text-emerald-400' : 'text-rose-400'
            }`}>
              {formatRupiah(totalNetProfit)}
            </p>

            <div className="text-[11px] text-slate-300 mt-1.5 pt-1.5 border-t border-slate-800/80 flex flex-col gap-0.5">
              <div className="flex justify-between items-center text-slate-400 text-[10px]">
                <span>Laba Penjualan Struk:</span>
                <span className="text-slate-200 font-medium">+{formatRupiah(totalGrossProfit)}</span>
              </div>
              <div className="flex justify-between items-center text-amber-400 text-[10px]">
                <span>Dikurangi Belanja Stok:</span>
                <span className="font-bold">-{formatRupiah(totalBelanjaStok)}</span>
              </div>
            </div>
          </div>

          {/* Metric 3: TOTAL NOMINAL BELANJA STOK BARANG */}
          <div className="bg-slate-900 border border-amber-800/40 p-4 rounded-2xl relative">
            <div className="flex items-center justify-between">
              <span className="text-amber-400 text-xs font-bold flex items-center gap-1">
                <Wallet className="w-3.5 h-3.5" /> Total Belanja Stok Barang
              </span>
              <button
                type="button"
                onClick={handleOpenAddPurchase}
                className="px-2 py-0.5 text-[10px] font-bold bg-amber-950 hover:bg-amber-900 text-amber-200 border border-amber-800 rounded-md transition cursor-pointer flex items-center gap-1"
                title="Input nominal belanja stok baru"
              >
                <Plus className="w-2.5 h-2.5" />
                <span>Input</span>
              </button>
            </div>
            <p className="text-xl sm:text-2xl font-extrabold text-amber-300 mt-1">
              {formatRupiah(totalBelanjaStok)}
            </p>
            <span className="text-[11px] text-slate-400 mt-1 block">
              {filteredStockPurchases.length} kali belanja stok tercatat
            </span>
          </div>

          {/* Metric 4: Jumlah Struk Penjualan */}
          <div className="bg-slate-900 border border-slate-800 p-4 rounded-2xl">
            <span className="text-slate-400 text-xs font-medium block">Jumlah Struk Penjualan</span>
            <p className="text-xl sm:text-2xl font-extrabold text-sky-400 mt-1">{totalCount} Struk</p>
            <span className="text-[11px] text-slate-500 mt-1 block">
              Rata-rata: {formatRupiah(avgOrderValue)}
            </span>
          </div>

        </div>
      ) : (
        /* AKUN ANGGOTA (KASIR): HANYA TOTAL OMSET DAN JUMLAH STRUK PENJUALAN SAJA (KEUNTUNGAN DISEMBUNYIKAN) */
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
          
          {/* Metric 1: Total Omset Penjualan (Berkurang dengan Update Belanja Stok) */}
          <div className="bg-slate-900 border border-emerald-900/50 p-5 rounded-2xl shadow-lg">
            <div className="flex items-center justify-between mb-1">
              <span className="text-slate-400 text-xs font-medium">Total Omset (Setelah Belanja Stok)</span>
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse"></span>
            </div>
            <p className="text-2xl sm:text-3xl font-extrabold text-white mt-1">
              {formatRupiah(totalOmsetBersih)}
            </p>
            <div className="text-xs text-slate-400 mt-2 flex flex-col gap-1 border-t border-slate-800/80 pt-2">
              <div className="flex justify-between items-center text-[11px]">
                <span>Omset Struk ({totalCount} transaksi):</span>
                <span className="text-slate-200 font-medium">+{formatRupiah(totalOmsetKotor)}</span>
              </div>
              {totalBelanjaStok > 0 && (
                <div className="flex justify-between items-center text-[11px] text-amber-400">
                  <span>Dipotong Update Belanja Stok:</span>
                  <span className="font-bold">-{formatRupiah(totalBelanjaStok)}</span>
                </div>
              )}
            </div>
          </div>

          {/* Metric 2: Jumlah Struk Penjualan */}
          <div className="bg-slate-900 border border-sky-900/50 p-5 rounded-2xl shadow-lg">
            <div className="flex items-center justify-between mb-1">
              <span className="text-slate-400 text-xs font-medium">Jumlah Struk Penjualan</span>
              <span className="w-2.5 h-2.5 rounded-full bg-sky-400"></span>
            </div>
            <p className="text-2xl sm:text-3xl font-extrabold text-sky-400 mt-1">
              {totalCount} Struk
            </p>
            <span className="text-xs text-slate-400 mt-1.5 block">
              Rata-rata transaksi kasir: {formatRupiah(avgOrderValue)} / struk
            </span>
          </div>

        </div>
      )}

      {/* FILTER ROW */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3 bg-slate-900 border border-slate-800 p-4 rounded-2xl">
        <div className="md:col-span-5 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder={
              activeSubTab === 'purchases'
                ? "Cari keterangan belanja stok atau nominal..."
                : "Cari no nota, kasir, atau nama pelanggan..."
            }
            className="w-full pl-9 pr-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs sm:text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-emerald-500"
          />
        </div>

        <div className="md:col-span-4 flex items-center gap-2">
          <Calendar className="w-4 h-4 text-slate-400 shrink-0" />
          <select
            value={dateFilter}
            onChange={e => setDateFilter(e.target.value as any)}
            className="w-full py-2 px-3 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-200 focus:outline-none focus:border-emerald-500"
          >
            <option value="all">Semua Waktu</option>
            <option value="today">Hari Ini</option>
            <option value="7days">7 Hari Terakhir</option>
            <option value="30days">30 Hari Terakhir</option>
          </select>
        </div>

        <div className="md:col-span-3 flex items-center gap-2">
          <label className="text-xs text-slate-400 whitespace-nowrap">Kasir:</label>
          <select
            value={selectedCashier}
            onChange={e => setSelectedCashier(e.target.value)}
            disabled={activeSubTab === 'purchases'}
            className="w-full py-2 px-3 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-200 focus:outline-none focus:border-emerald-500 disabled:opacity-50"
          >
            <option value="all">Semua Kasir ({users.length})</option>
            {users.map(u => (
              <option key={u.id} value={u.id}>
                {u.fullName} ({u.role === 'super_admin' ? 'Super Admin' : 'Kasir'})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* ========================================================= */}
      {/* 1. LAPORAN STRUK PENJUALAN BARANG                         */}
      {/* ========================================================= */}
      {activeSubTab === 'receipts' && (
        <div className="space-y-6">
          
          {/* Quick Notice Belanja Stok - KHUSUS SUPER ADMIN */}
          {isSuperAdmin && (
            <div className="bg-amber-950/20 border border-amber-800/40 p-3.5 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2.5 text-amber-300">
                <Info className="w-4 h-4 shrink-0 text-amber-400" />
                <span>
                  <strong>Belanja Stok:</strong> Total belanja stok saat ini ({formatRupiah(totalBelanjaStok)}) otomatis mengurangi Total Omset dan Keuntungan Bersih.
                </span>
              </div>
              <button
                type="button"
                onClick={handleOpenAddPurchase}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs transition cursor-pointer shrink-0 shadow-md"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>+ Catat Belanja Stok Baru</span>
              </button>
            </div>
          )}

          {/* Transactions Table */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
            <div className="p-4 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="font-bold text-sm text-white flex items-center gap-2">
                  <Receipt className="w-4 h-4 text-emerald-400" />
                  <span>Daftar Laporan Struk Penjualan Barang ({filteredTransactions.length} Transaksi)</span>
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  {isSuperAdmin 
                    ? 'Riwayat struk transaksi penjualan kasir lengkap dengan keterangan keuntungan, tombol cetak, dan hapus'
                    : 'Riwayat struk transaksi penjualan kasir lengkap dengan tombol cetak ulang struk'}
                </p>
              </div>
              <span className="text-xs font-mono text-slate-400">
                Urutan: Tanggal pertama di atas
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="bg-slate-950/90 text-slate-300 text-[11px] uppercase tracking-wider border-b border-slate-800">
                  <tr>
                    <th className="py-3 px-4">No. Nota</th>
                    <th className="py-3 px-4">Hari, Tanggal, Bulan & Tahun</th>
                    <th className="py-3 px-4">Kasir Bertugas</th>
                    <th className="py-3 px-4">Pelanggan</th>
                    <th className="py-3 px-4">Total Belanja</th>
                    {/* KEUNTUNGAN HANYA BISA DILIHAT SUPER ADMIN */}
                    {isSuperAdmin && (
                      <th className="py-3 px-4 bg-emerald-950/30 border-x border-emerald-800/30 text-emerald-300">
                        Keuntungan (Laba)
                      </th>
                    )}
                    <th className="py-3 px-4">Metode</th>
                    <th className="py-3 px-4 text-right">Aksi Struk</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80 text-slate-200">
                  {filteredTransactions.length === 0 ? (
                    <tr>
                      <td colSpan={isSuperAdmin ? 8 : 7} className="py-12 text-center text-slate-500">
                        Belum ada riwayat struk penjualan yang cocok dengan filter pencarian.
                      </td>
                    </tr>
                  ) : (
                    filteredTransactions.map(tx => {
                      const profitMargin = tx.total > 0 ? ((tx.totalProfit / tx.total) * 100).toFixed(0) : '0';
                      const isExpanded = !!expandedTxIds[tx.id];

                      return (
                        <React.Fragment key={tx.id}>
                          <tr className="hover:bg-slate-800/40 transition">
                            
                            {/* No Nota & Expand Toggle */}
                            <td className="py-3.5 px-4 font-mono font-bold text-emerald-400">
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => toggleExpandTx(tx.id)}
                                  className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-emerald-400 transition cursor-pointer"
                                  title={isExpanded ? "Tutup rincian barang" : "Buka rincian barang struk ini"}
                                >
                                  {isExpanded ? (
                                    <ChevronUp className="w-3.5 h-3.5" />
                                  ) : (
                                    <ChevronDown className="w-3.5 h-3.5" />
                                  )}
                                </button>
                                <span>{tx.receiptNumber}</span>
                              </div>
                              <span className="block text-[10px] text-slate-500 font-sans font-normal mt-0.5">
                                {tx.items?.length || 0} jenis barang
                              </span>
                            </td>

                            {/* Hari, Tanggal, Bulan & Tahun */}
                            <td className="py-3.5 px-4 text-slate-300 text-xs whitespace-nowrap">
                              <div className="font-semibold text-white">
                                {formatFullDateWithDay(tx.date)}
                              </div>
                              <div className="text-[10px] text-slate-400 font-mono flex items-center gap-1 mt-0.5">
                                <Clock className="w-2.5 h-2.5 text-slate-500" />
                                <span>Pukul {new Date(tx.date).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' })} WIB</span>
                              </div>
                            </td>

                            {/* Cashier */}
                            <td className="py-3.5 px-4">
                              <span className="font-semibold text-white">{tx.cashierName}</span>
                              <span className="block text-[10px] text-slate-400">
                                {tx.cashierRole === 'super_admin' ? 'Super Admin' : 'Anggota Kasir'}
                              </span>
                            </td>

                            {/* Pelanggan */}
                            <td className="py-3.5 px-4 text-slate-300">
                              {tx.customerName || 'Pelanggan Umum'}
                            </td>

                            {/* Total Belanja */}
                            <td className="py-3.5 px-4 font-extrabold text-white text-xs sm:text-sm">
                              {formatRupiah(tx.total)}
                            </td>

                            {/* KEUNTUNGAN HANYA BISA DILIHAT OLEH SUPER ADMIN */}
                            {isSuperAdmin && (
                              <td className="py-3.5 px-4 bg-emerald-950/15 border-x border-emerald-800/20">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-extrabold text-emerald-400 text-xs sm:text-sm">
                                    +{formatRupiah(tx.totalProfit)}
                                  </span>
                                  <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-emerald-950 text-emerald-300 border border-emerald-800">
                                    {profitMargin}% Laba
                                  </span>
                                </div>
                              </td>
                            )}

                            {/* Metode Bayar */}
                            <td className="py-3.5 px-4">
                              <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-slate-950 border border-slate-800 text-slate-300">
                                {tx.paymentMethod}
                              </span>
                            </td>

                            {/* Action Buttons: Print & Delete */}
                            <td className="py-3.5 px-4 text-right">
                              <div className="flex items-center justify-end gap-1.5">
                                {/* Print Receipt */}
                                <button
                                  type="button"
                                  onClick={() => setSelectedTx(tx)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-emerald-600 text-slate-200 hover:text-white text-xs font-semibold border border-slate-700 transition cursor-pointer"
                                  title="Lihat & Cetak Ulang Struk"
                                >
                                  <Printer className="w-3.5 h-3.5" />
                                  <span>Struk</span>
                                </button>

                                {/* Hapus Struk - KHUSUS SUPER ADMIN */}
                                {isSuperAdmin && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setTxToDelete(tx);
                                      setRestoreStockOnDelete(true);
                                    }}
                                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-950/80 hover:text-rose-300 text-slate-400 transition cursor-pointer"
                                    title="Hapus Struk Ini"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </td>

                          </tr>

                          {/* RINCIAN BARANG PADA STRUK PENJUALAN INI */}
                          {isExpanded && (
                            <tr className="bg-slate-950/80 border-b border-slate-800">
                              <td colSpan={isSuperAdmin ? 8 : 7} className="p-4">
                                <div className="bg-slate-900 border border-slate-800/80 rounded-xl p-3">
                                  <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-800 text-xs">
                                    <span className="font-bold text-slate-300 flex items-center gap-1.5">
                                      <PackageCheck className="w-4 h-4 text-emerald-400" />
                                      <span>Rincian Barang Terjual pada Struk #{tx.receiptNumber}</span>
                                    </span>
                                    <span className="text-slate-400 text-[11px]">
                                      Total {tx.items?.reduce((s, i) => s + i.quantity, 0) || 0} unit barang
                                    </span>
                                  </div>
                                  <div className="overflow-x-auto">
                                    <table className="w-full text-left text-xs">
                                      <thead className="text-[10px] uppercase text-slate-400 border-b border-slate-800/60">
                                        <tr>
                                          <th className="py-1.5 px-2">No</th>
                                          <th className="py-1.5 px-2">Nama Barang</th>
                                          <th className="py-1.5 px-2">Kode / Barcode</th>
                                          <th className="py-1.5 px-2 text-right">Harga Satuan</th>
                                          <th className="py-1.5 px-2 text-center">Jumlah (Qty)</th>
                                          <th className="py-1.5 px-2 text-right">Subtotal</th>
                                        </tr>
                                      </thead>
                                      <tbody className="divide-y divide-slate-800/40 text-slate-300">
                                        {tx.items?.map((item, idx) => (
                                          <tr key={idx} className="hover:bg-slate-800/30">
                                            <td className="py-2 px-2 text-slate-500 font-mono">{idx + 1}</td>
                                            <td className="py-2 px-2 font-medium text-white">{item.name}</td>
                                            <td className="py-2 px-2 font-mono text-[11px] text-slate-400">{item.code || '-'}</td>
                                            <td className="py-2 px-2 text-right text-slate-300">{formatRupiah(item.price)}</td>
                                            <td className="py-2 px-2 text-center font-bold text-emerald-400">{item.quantity} {item.unit || 'pcs'}</td>
                                            <td className="py-2 px-2 text-right font-extrabold text-white">{formatRupiah(item.subtotal)}</td>
                                          </tr>
                                        ))}
                                      </tbody>
                                      <tfoot className="border-t border-slate-800 font-bold text-xs">
                                        <tr>
                                          <td colSpan={4} className="py-2 px-2 text-right text-slate-400">Total Nilai Struk:</td>
                                          <td className="py-2 px-2 text-center text-emerald-400">
                                            {tx.items?.reduce((s, i) => s + i.quantity, 0) || 0} unit
                                          </td>
                                          <td className="py-2 px-2 text-right text-emerald-400">
                                            {formatRupiah(tx.total)}
                                          </td>
                                        </tr>
                                      </tfoot>
                                    </table>
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

        </div>
      )}

      {/* ========================================================= */}
      {/* 2. UPDATE STOK BARANG (BELANJA STOK BARANG TOKO)          */}
      {/* ========================================================= */}
      {activeSubTab === 'purchases' && (
        <div className="space-y-6">
          
          <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
            {/* Header with Add Button */}
            <div className="p-4 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="font-bold text-sm text-white flex items-center gap-2">
                  <Wallet className="w-4 h-4 text-amber-400" />
                  <span>Update Stok Barang (Belanja Stok)</span>
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Mencatat pengeluaran belanja stok barang. Pengeluaran ini otomatis memotong total omset toko. (Urutan: Tanggal pertama di atas)
                </p>
              </div>

              <button
                type="button"
                onClick={handleOpenAddPurchase}
                className="flex items-center gap-1.5 px-4 py-2 bg-amber-600 hover:bg-amber-500 text-white rounded-xl text-xs font-bold shadow-lg shadow-amber-600/30 transition cursor-pointer shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>+ Tambah Belanja Stok</span>
              </button>
            </div>

            {/* Table with 3 Fields: Tanggal, Nominal Belanja, Keterangan */}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="bg-slate-950/90 text-slate-300 text-[11px] uppercase tracking-wider border-b border-slate-800">
                  <tr>
                    <th className="py-3.5 px-4 w-40">Tanggal</th>
                    <th className="py-3.5 px-4 w-52 bg-amber-950/20 text-amber-300 border-x border-amber-800/30">
                      Nominal Belanja
                    </th>
                    <th className="py-3.5 px-4">Keterangan</th>
                    <th className="py-3.5 px-4 text-right w-36">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80 text-slate-200">
                  {filteredStockPurchases.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-12 text-center text-slate-500">
                        Belum ada catatan belanja stok barang. Klik tombol <strong>+ Tambah Belanja Stok</strong> di atas untuk mencatat pengeluaran stok baru.
                      </td>
                    </tr>
                  ) : (
                    filteredStockPurchases.map(purchase => (
                      <tr key={purchase.id} className="hover:bg-slate-800/40 transition">
                        
                        {/* 1. TANGGAL */}
                        <td className="py-3.5 px-4 text-slate-300 font-medium">
                          {formatDateIndo(purchase.date)}
                        </td>

                        {/* 2. NOMINAL BELANJA */}
                        <td className="py-3.5 px-4 bg-amber-950/15 border-x border-amber-800/20 font-extrabold text-amber-300 text-sm">
                          <div className="flex items-center gap-1.5">
                            <ArrowDownRight className="w-4 h-4 text-amber-400 shrink-0" />
                            <span>{formatRupiah(purchase.amount)}</span>
                          </div>
                          <span className="text-[10px] text-slate-400 font-normal block mt-0.5">
                            Memotong total omset
                          </span>
                        </td>

                        {/* 3. KETERANGAN */}
                        <td className="py-3.5 px-4 text-slate-200">
                          <p className="font-semibold text-white">{purchase.description}</p>
                          <span className="text-[10px] text-slate-400">
                            Dicatat: {formatDateIndo(purchase.createdAt)}
                          </span>
                        </td>

                        {/* AKSI: EDIT & HAPUS */}
                        <td className="py-3.5 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleOpenEditPurchase(purchase)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-amber-600 text-slate-200 hover:text-white text-xs font-semibold border border-slate-700 transition cursor-pointer"
                              title="Edit Nominal, Tanggal, atau Keterangan"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>Edit</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => setPurchaseToDelete(purchase)}
                              className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-950/80 hover:text-rose-300 text-slate-400 transition cursor-pointer"
                              title="Hapus Catatan Belanja Stok"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>

                      </tr>
                    ))
                  )}
                </tbody>

                {/* Table Footer: Total Nominal Belanja */}
                {filteredStockPurchases.length > 0 && (
                  <tfoot className="bg-slate-950 border-t-2 border-slate-800 font-bold text-xs sm:text-sm">
                    <tr>
                      <td className="py-3.5 px-4 text-slate-400 uppercase tracking-wider">
                        Total Nominal Belanja:
                      </td>
                      <td className="py-3.5 px-4 bg-amber-950/30 text-amber-300 font-extrabold border-x border-amber-800/40 text-base">
                        {formatRupiah(totalBelanjaStok)}
                      </td>
                      <td colSpan={2} className="py-3.5 px-4 text-slate-400 text-xs font-normal">
                        Nominal belanja sebesar <strong>{formatRupiah(totalBelanjaStok)}</strong> ini telah otomatis mengurangi Total Omset toko.
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>

        </div>
      )}

      {/* MODAL LIHAT & CETAK ULANG STRUK */}
      {selectedTx && (
        <ReceiptModal
          transaction={selectedTx}
          onClose={() => setSelectedTx(null)}
        />
      )}

      {/* MODAL INPUT / EDIT BELANJA STOK (3 FIELDS: NOMINAL, TANGGAL, KETERANGAN) */}
      {isPurchaseModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-md p-6 space-y-4 shadow-2xl animate-scale-in">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <h3 className="font-bold text-white text-base flex items-center gap-2">
                <Wallet className="w-5 h-5 text-amber-400" />
                <span>{editingPurchase ? 'Edit Belanja Stok' : 'Tambah Belanja Stok Baru'}</span>
              </h3>
              <button
                type="button"
                onClick={() => setIsPurchaseModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSubmitPurchase} className="space-y-4 text-xs sm:text-sm">
              {/* Field 1: Nominal Belanja */}
              <div>
                <label className="block text-slate-300 font-medium mb-1">
                  Nominal Belanja (Rp) <span className="text-rose-400">*</span>
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-2.5 font-bold text-slate-400">Rp</span>
                  <input
                    type="number"
                    min="1"
                    required
                    value={purchaseForm.amount}
                    onChange={e => setPurchaseForm({ ...purchaseForm, amount: e.target.value })}
                    placeholder="0"
                    className="w-full pl-10 pr-4 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white font-mono font-bold text-base focus:outline-none focus:border-amber-500"
                  />
                </div>
                <span className="text-[11px] text-slate-500 mt-1 block">
                  Nominal belanja akan otomatis memotong total omset toko
                </span>
              </div>

              {/* Field 2: Tanggal */}
              <div>
                <label className="block text-slate-300 font-medium mb-1">
                  Tanggal Belanja <span className="text-rose-400">*</span>
                </label>
                <input
                  type="date"
                  required
                  value={purchaseForm.date}
                  onChange={e => setPurchaseForm({ ...purchaseForm, date: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-white focus:outline-none focus:border-amber-500"
                />
              </div>

              {/* Field 3: Keterangan */}
              <div>
                <label className="block text-slate-300 font-medium mb-1">
                  Keterangan Barang yang Dibeli <span className="text-rose-400">*</span>
                </label>
                <textarea
                  rows={2}
                  required
                  value={purchaseForm.description}
                  onChange={e => setPurchaseForm({ ...purchaseForm, description: e.target.value })}
                  placeholder="Contoh: Kulakan beras 5 karung dan minyak goreng 2 kardus"
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-white focus:outline-none focus:border-amber-500 resize-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsPurchaseModalOpen(false)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl font-medium transition cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-amber-600 hover:bg-amber-500 text-white font-bold rounded-xl shadow-lg shadow-amber-600/30 transition cursor-pointer"
                >
                  {editingPurchase ? 'Simpan Perubahan' : 'Catat Belanja'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL HAPUS TRANSAKSI STRUK */}
      {txToDelete && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-sm p-5 space-y-4 shadow-2xl">
            <h4 className="font-bold text-white text-base">Hapus Struk Penjualan?</h4>
            <p className="text-xs text-slate-400">
              Apakah Anda yakin ingin menghapus struk <strong className="text-white">#{txToDelete.receiptNumber}</strong>?
            </p>
            <div className="p-2.5 bg-slate-950 border border-slate-800 rounded-xl flex items-center justify-between text-xs">
              <label htmlFor="restoreStock" className="text-slate-300 font-medium cursor-pointer">
                Kembalikan stok barang yang terjual?
              </label>
              <input
                id="restoreStock"
                type="checkbox"
                checked={restoreStockOnDelete}
                onChange={e => setRestoreStockOnDelete(e.target.checked)}
                className="w-4 h-4 text-emerald-500 rounded border-slate-700 focus:ring-0 cursor-pointer"
              />
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setTxToDelete(null)}
                className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-semibold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteTx}
                className="px-4 py-1.5 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-bold cursor-pointer"
              >
                Ya, Hapus Struk
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL HAPUS BELANJA STOK */}
      {purchaseToDelete && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-sm p-5 space-y-4 shadow-2xl">
            <h4 className="font-bold text-white text-base">Hapus Catatan Belanja Stok?</h4>
            <p className="text-xs text-slate-400">
              Apakah Anda yakin ingin menghapus catatan belanja stok sebesar <strong className="text-amber-300">{formatRupiah(purchaseToDelete.amount)}</strong>?
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPurchaseToDelete(null)}
                className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-semibold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmDeletePurchase}
                className="px-4 py-1.5 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-bold cursor-pointer"
              >
                Ya, Hapus
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
