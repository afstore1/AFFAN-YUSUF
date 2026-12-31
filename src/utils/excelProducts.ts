import * as XLSX from 'xlsx';
import { Product } from '../types';

export interface ParsedExcelProductRow {
  tempId: string;
  rowNumber: number;
  selected: boolean;
  code: string;
  name: string;
  category: string;
  costPrice: number;
  price: number;
  stock: number;
  unit: string;
  minStockAlert: number;
  description: string;
  error?: string;
}

/**
 * Normalisasi angka Rupiah / integer dari Excel (mendukung "Rp 12.500", "12.500", "12,500", 12500)
 */
export function parseExcelNumber(value: unknown): number {
  if (typeof value === 'number' && !Number.isNaN(value)) {
    return Math.round(value);
  }
  if (value === null || value === undefined) return 0;

  let str = String(value).trim();
  if (!str) return 0;

  // Remove currency symbols and spaces
  str = str.replace(/rp\.?/gi, '').replace(/\s+/g, '');

  // Handle Indonesian/European format (12.500,00 or 12.500)
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(str)) {
    str = str.replace(/\./g, '').replace(',', '.');
  } else if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(str)) {
    // US format (12,500.00 or 12,500)
    str = str.replace(/,/g, '');
  } else {
    str = str.replace(/[^0-9.,-]/g, '');
    if (str.includes(',') && !str.includes('.')) {
      const parts = str.split(',');
      if (parts[parts.length - 1].length === 3) {
        str = str.replace(/,/g, '');
      } else {
        str = str.replace(',', '.');
      }
    } else if (str.includes('.') && !str.includes(',')) {
      const parts = str.split('.');
      if (parts[parts.length - 1].length === 3) {
        str = str.replace(/\./g, '');
      }
    }
  }

  const parsed = Number(str);
  return Number.isFinite(parsed) ? Math.max(0, Math.round(parsed)) : 0;
}

const EXCEL_HEADERS = [
  'Kode / Barcode',
  'Nama Barang',
  'Kategori',
  'Harga Modal (Rp)',
  'Harga Jual (Rp)',
  'Stok',
  'Satuan',
  'Batas Stok Menipis',
  'Keterangan',
];

/**
 * Unduh file format Microsoft Excel (.xlsx) untuk input barang baru
 */
export function downloadProductExcelTemplate(existingCategories: string[] = []): void {
  const sampleRows = [
    {
      'Kode / Barcode': '8992761136017',
      'Nama Barang': 'Indomie Goreng Original 85g',
      'Kategori': 'Makanan',
      'Harga Modal (Rp)': 2800,
      'Harga Jual (Rp)': 3500,
      'Stok': 40,
      'Satuan': 'bks',
      'Batas Stok Menipis': 10,
      'Keterangan': 'CONTOH - Hapus atau ganti dengan barang toko Anda',
    },
    {
      'Kode / Barcode': '8998866200554',
      'Nama Barang': 'Minyak Goreng Bimoli 1L',
      'Kategori': 'Sembako',
      'Harga Modal (Rp)': 17500,
      'Harga Jual (Rp)': 20000,
      'Stok': 12,
      'Satuan': 'pouch',
      'Batas Stok Menipis': 5,
      'Keterangan': 'CONTOH - Hapus atau ganti dengan barang toko Anda',
    },
    {
      'Kode / Barcode': '',
      'Nama Barang': 'Aqua Botol 600ml',
      'Kategori': 'Minuman',
      'Harga Modal (Rp)': 2500,
      'Harga Jual (Rp)': 4000,
      'Stok': 24,
      'Satuan': 'btl',
      'Batas Stok Menipis': 6,
      'Keterangan': 'Kode/Barcode boleh dikosongkan (dibuat otomatis)',
    },
  ];

  const wb = XLSX.utils.book_new();

  // Sheet 1: Data Barang
  const wsData = XLSX.utils.json_to_sheet(sampleRows, { header: EXCEL_HEADERS });
  wsData['!cols'] = [
    { wch: 18 },
    { wch: 32 },
    { wch: 16 },
    { wch: 18 },
    { wch: 18 },
    { wch: 10 },
    { wch: 12 },
    { wch: 18 },
    { wch: 38 },
  ];
  XLSX.utils.book_append_sheet(wb, wsData, 'Data Barang');

  // Sheet 2: Panduan Pengisian
  const categoryList =
    existingCategories.length > 0
      ? existingCategories.join(', ')
      : 'Sembako, Makanan, Minuman, Snack, Perawatan, Kebutuhan Rumah';

  const guideRows = [
    ['PANDUAN PENGISIAN FORMAT EXCEL INPUT BARANG AFSTORE'],
    [''],
    ['Kolom', 'Wajib?', 'Penjelasan'],
    ['Kode / Barcode', 'Opsional', 'Isi kode barang / barcode. Jika dikosongkan akan dibuat otomatis oleh sistem.'],
    ['Nama Barang', 'WAJIB', 'Nama lengkap produk yang akan tampil di kasir dan struk.'],
    ['Kategori', 'Opsional', `Contoh kategori: ${categoryList}. Jika kosong otomatis menjadi "Sembako".`],
    ['Harga Modal (Rp)', 'Opsional', 'Harga beli satuan dalam angka bulat tanpa "Rp" (contoh: 12500).'],
    ['Harga Jual (Rp)', 'WAJIB', 'Harga jual ke pelanggan dalam angka bulat tanpa "Rp" (contoh: 15000).'],
    ['Stok', 'Opsional', 'Jumlah stok barang saat ini (contoh: 20).'],
    ['Satuan', 'Opsional', 'Contoh: pcs, bks, btl, pouch, dus, kg, karung, renceng. Default: pcs.'],
    ['Batas Stok Menipis', 'Opsional', 'Peringatan stok menipis jika stok kurang dari angka ini. Default: 5.'],
    ['Keterangan', 'Opsional', 'Catatan tambahan mengenai produk (merk, ukuran, distributor, dll).'],
    [''],
    ['Tips:'],
    ['1. Hapus 3 baris contoh di sheet "Data Barang" atau langsung timpa dengan data barang Anda.'],
    ['2. Jangan mengubah nama judul kolom pada baris pertama sheet "Data Barang".'],
    ['3. Simpan file sebagai .xlsx, .xls, atau .csv lalu unggah kembali lewat menu Import Excel di aplikasi.'],
  ];

  const wsGuide = XLSX.utils.aoa_to_sheet(guideRows);
  wsGuide['!cols'] = [{ wch: 22 }, { wch: 12 }, { wch: 68 }];
  XLSX.utils.book_append_sheet(wb, wsGuide, 'Panduan Pengisian');

  const dateStr = new Date().toISOString().split('T')[0];
  XLSX.writeFile(wb, `Template_Input_Barang_AFSTORE_${dateStr}.xlsx`);
}

/**
 * Ekspor seluruh katalog barang saat ini ke file Microsoft Excel (.xlsx)
 */
export function exportProductsToExcel(products: Product[]): void {
  const rows = products.map(p => ({
    'Kode / Barcode': p.code,
    'Nama Barang': p.name,
    'Kategori': p.category,
    'Harga Modal (Rp)': p.costPrice || 0,
    'Harga Jual (Rp)': p.price || 0,
    'Stok': p.stock || 0,
    'Satuan': p.unit || 'pcs',
    'Batas Stok Menipis': p.minStockAlert || 5,
    'Keterangan': p.description || '',
  }));

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(rows, { header: EXCEL_HEADERS });
  ws['!cols'] = [
    { wch: 18 },
    { wch: 32 },
    { wch: 16 },
    { wch: 18 },
    { wch: 18 },
    { wch: 10 },
    { wch: 12 },
    { wch: 18 },
    { wch: 32 },
  ];
  XLSX.utils.book_append_sheet(wb, ws, 'Data Barang');

  const dateStr = new Date().toISOString().split('T')[0];
  XLSX.writeFile(wb, `Katalog_Barang_AFSTORE_${dateStr}.xlsx`);
}

function normalizeHeaderKey(key: string): string {
  return key
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .trim();
}

function pickField(record: Record<string, unknown>, candidates: string[]): unknown {
  const entries = Object.entries(record);
  for (const cand of candidates) {
    const found = entries.find(([k]) => normalizeHeaderKey(k) === cand);
    if (found && found[1] !== undefined && found[1] !== '') {
      return found[1];
    }
  }
  for (const cand of candidates) {
    const found = entries.find(([k]) => normalizeHeaderKey(k).includes(cand));
    if (found && found[1] !== undefined && found[1] !== '') {
      return found[1];
    }
  }
  return undefined;
}

/**
 * Baca file Microsoft Excel (.xlsx / .xls / .csv) menjadi daftar barang siap preview
 */
export async function parseProductExcelFile(file: File): Promise<ParsedExcelProductRow[]> {
  const arrayBuffer = await file.arrayBuffer();
  const workbook = XLSX.read(arrayBuffer, { type: 'array' });

  if (!workbook.SheetNames.length) {
    throw new Error('File Excel kosong dan tidak memiliki sheet.');
  }

  // Utamakan sheet bernama "Data Barang", jika tidak ada gunakan sheet pertama
  const targetSheetName =
    workbook.SheetNames.find(name => name.toLowerCase().includes('data barang')) ||
    workbook.SheetNames[0];

  const sheet = workbook.Sheets[targetSheetName];
  const jsonRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: '',
    raw: true,
  });

  if (jsonRows.length === 0) {
    throw new Error(`Sheet "${targetSheetName}" belum berisi baris data barang.`);
  }

  const parsed: ParsedExcelProductRow[] = [];

  jsonRows.forEach((rawRow, idx) => {
    const nameRaw = pickField(rawRow, ['namabarang', 'namaproduk', 'nama', 'barang', 'produk', 'productname', 'name']);
    const codeRaw = pickField(rawRow, ['kodebarcode', 'barcode', 'kodebarang', 'kode', 'sku', 'code']);
    const categoryRaw = pickField(rawRow, ['kategori', 'category', 'jenis', 'kelompok']);
    const costRaw = pickField(rawRow, ['hargamodalrp', 'hargamodal', 'hargabeli', 'modal', 'hpp', 'costprice', 'cost']);
    const priceRaw = pickField(rawRow, ['hargajualrp', 'hargajual', 'hargapelanggan', 'harga', 'price', 'sellingprice']);
    const stockRaw = pickField(rawRow, ['stokawal', 'stok', 'jumlahstok', 'jumlah', 'qty', 'stock', 'quantity']);
    const unitRaw = pickField(rawRow, ['satuan', 'unit', 'kemasan']);
    const minAlertRaw = pickField(rawRow, ['batasstokmenipis', 'stokmenipis', 'minstok', 'minstock', 'minimumstok']);
    const descRaw = pickField(rawRow, ['keterangan', 'deskripsi', 'catatan', 'description', 'notes']);

    const name = String(nameRaw ?? '').trim();
    const code = String(codeRaw ?? '').trim();

    // Skip completely empty rows
    if (!name && !code && !priceRaw && !costRaw) {
      return;
    }

    const category = String(categoryRaw ?? '').trim() || 'Sembako';
    const costPrice = parseExcelNumber(costRaw);
    const price = parseExcelNumber(priceRaw);
    const stock = parseExcelNumber(stockRaw);
    const unit = String(unitRaw ?? '').trim() || 'pcs';
    const minStockAlert = minAlertRaw !== undefined && String(minAlertRaw).trim() !== ''
      ? Math.max(1, parseExcelNumber(minAlertRaw))
      : 5;
    const description = String(descRaw ?? '').trim();

    let error: string | undefined;
    if (!name) {
      error = 'Nama barang kosong';
    } else if (price <= 0) {
      error = 'Harga jual harus > 0';
    }

    parsed.push({
      tempId: `xls-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      rowNumber: idx + 2, // Baris Excel (baris 1 adalah header)
      selected: !error,
      code,
      name,
      category,
      costPrice,
      price,
      stock,
      unit,
      minStockAlert,
      description,
      error,
    });
  });

  if (parsed.length === 0) {
    throw new Error('Tidak ditemukan data barang yang valid di dalam file Excel tersebut.');
  }

  return parsed;
}
