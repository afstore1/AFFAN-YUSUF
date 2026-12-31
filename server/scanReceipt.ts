import 'dotenv/config';
import { GoogleGenAI } from '@google/genai';

export interface ScannedReceiptItem {
  name: string;
  code: string;
  category: string;
  quantity: number;
  unit: string;
  costPrice: number;
  subtotal: number;
  suggestedPrice: number;
  confidence: 'high' | 'medium' | 'low';
  notes: string;
}

export interface ScannedReceiptResult {
  supplierName: string;
  receiptDate: string;
  receiptNumber: string;
  grandTotal: number;
  discountOrTaxNote: string;
  items: ScannedReceiptItem[];
}

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
]);

// Strip any accidental data URL prefix and normalize MIME type
function normalizeImagePayload(imageBase64: string, mimeType?: string): { data: string; mime: string } {
  let cleanData = imageBase64.trim();
  let detectedMime = (mimeType || '').toLowerCase().trim();

  const dataUrlMatch = cleanData.match(/^data:([^;]+);base64,(.+)$/s);
  if (dataUrlMatch) {
    detectedMime = dataUrlMatch[1].toLowerCase().trim();
    cleanData = dataUrlMatch[2].trim();
  }

  if (detectedMime === 'image/jpg') {
    detectedMime = 'image/jpeg';
  }
  if (!detectedMime || !ALLOWED_MIME_TYPES.has(detectedMime)) {
    detectedMime = 'image/jpeg';
  }

  return { data: cleanData, mime: detectedMime };
}

const RECEIPT_SCHEMA = {
  type: 'object',
  properties: {
    supplierName: {
      type: 'string',
      description: 'Nama distributor, grosir, atau toko supplier yang tertulis pada struk/nota.',
    },
    receiptDate: {
      type: 'string',
      description: 'Tanggal transaksi pada struk dalam format YYYY-MM-DD. Kosongkan jika tidak terbaca.',
    },
    receiptNumber: {
      type: 'string',
      description: 'Nomor nota, faktur, atau invoice pada struk. Kosongkan jika tidak ada.',
    },
    grandTotal: {
      type: 'number',
      description: 'Total akhir pembayaran pada struk dalam angka Rupiah bulat (tanpa titik/koma ribuan).',
    },
    discountOrTaxNote: {
      type: 'string',
      description: 'Catatan tambahan seperti diskon total, PPN, ongkir, atau bagian tulisan tangan yang kurang jelas.',
    },
    items: {
      type: 'array',
      description: 'Daftar seluruh barang yang dibeli pada struk distributor.',
      items: {
        type: 'object',
        properties: {
          name: {
            type: 'string',
            description: 'Nama lengkap barang (perluas singkatan umum grosir Indonesia secara hati-hati bila jelas, mis. MYK -> Minyak, GRS -> Gula, Indomie Grg -> Indomie Goreng).',
          },
          code: {
            type: 'string',
            description: 'Kode barang / SKU / barcode yang tercetak pada struk jika ada, kosongkan jika tidak ada.',
          },
          category: {
            type: 'string',
            description: 'Kategori barang yang paling cocok di toko Indonesia (contoh: Sembako, Makanan, Minuman, Snack, Perawatan, Kebutuhan Rumah, Alat Tulis, Rokok, Lainnya).',
          },
          quantity: {
            type: 'number',
            description: 'Jumlah barang yang dibeli (angka positif, minimal 1).',
          },
          unit: {
            type: 'string',
            description: 'Satuan barang (contoh: pcs, dus, bks, btl, kg, karung, renceng, pouch, pack, ktk, lusin, sak).',
          },
          costPrice: {
            type: 'number',
            description: 'Harga beli SATUAN (per 1 unit) dalam Rupiah bulat. Jika hanya tertulis harga total baris, bagi subtotal dengan quantity.',
          },
          subtotal: {
            type: 'number',
            description: 'Subtotal harga baris tersebut dalam Rupiah bulat (quantity * costPrice).',
          },
          suggestedPrice: {
            type: 'number',
            description: 'Rekomendasi harga jual eceran yang masuk akal (sekitar 15%-20% di atas costPrice, dibulatkan ke kelipatan 500 atau 1000 Rupiah).',
          },
          confidence: {
            type: 'string',
            enum: ['high', 'medium', 'low'],
            description: 'Tingkat kejelasan pembacaan baris ini: high (sangat jelas), medium (cukup jelas / ada singkatan), low (buram / tulisan tangan sulit dibaca).',
          },
          notes: {
            type: 'string',
            description: 'Catatan singkat bila ada diskon item, isi per dus (misal: 1 dus = 40 bks), atau teks asli yang meragukan.',
          },
        },
        required: [
          'name',
          'code',
          'category',
          'quantity',
          'unit',
          'costPrice',
          'subtotal',
          'suggestedPrice',
          'confidence',
          'notes',
        ],
      },
    },
  },
  required: [
    'supplierName',
    'receiptDate',
    'receiptNumber',
    'grandTotal',
    'discountOrTaxNote',
    'items',
  ],
};

let cachedClient: GoogleGenAI | null = null;
let cachedApiKey: string | undefined;

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    const err: any = new Error(
      'GEMINI_API_KEY belum tersedia di server. Silakan periksa pengaturan API key di panel Settings > Secrets.'
    );
    err.status = 500;
    throw err;
  }

  if (!cachedClient || cachedApiKey !== apiKey) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    cachedApiKey = apiKey;
  }

  return cachedClient;
}

export async function analyzeDistributorReceipt(params: {
  imageBase64: string;
  mimeType?: string;
  existingCategories?: string[];
}): Promise<ScannedReceiptResult> {
  const { imageBase64, mimeType, existingCategories = [] } = params;

  if (!imageBase64 || typeof imageBase64 !== 'string') {
    const err: any = new Error('Foto struk belum dikirim.');
    err.status = 400;
    throw err;
  }

  const { data, mime } = normalizeImagePayload(imageBase64, mimeType);

  // Guard against overly huge payloads (> ~15MB base64)
  if (data.length > 20_000_000) {
    const err: any = new Error('Ukuran file foto terlalu besar. Mohon unggah foto dengan ukuran lebih kecil (maks. 12 MB).');
    err.status = 413;
    throw err;
  }

  const ai = getGeminiClient();

  const categoryHint =
    existingCategories.length > 0
      ? `Kategori toko yang sudah ada: ${existingCategories.join(', ')}. Utamakan kategori ini bila cocok.`
      : 'Gunakan kategori umum toko kelontong Indonesia: Sembako, Makanan, Minuman, Snack, Perawatan, Kebutuhan Rumah, Elektronik, Alat Tulis.';

  const prompt = [
    'Bacalah foto struk/nota/faktur pembelanjaan dari distributor/grosir ini dengan sangat teliti.',
    'Ekstrak SEMUA baris barang yang tertera secara lengkap dan akurat, baik hasil cetak thermal, dot matrix, maupun tulisan tangan.',
    'Aturan penting pembacaan angka Rupiah Indonesia:',
    '- Titik (.) dan koma (,) pada harga Indonesia biasanya pemisah ribuan (contoh: 12.500 = 12500, 1.250.000 = 1250000).',
    '- Pastikan costPrice adalah harga SATUAN per 1 unit barang. Jika pada struk hanya tertulis total harga baris, hitung costPrice = subtotal / quantity.',
    '- Pastikan subtotal = quantity * costPrice.',
    '- Jika ada teks buram atau singkatan ambigu, tetap masukkan item dengan confidence "low" atau "medium" dan tulis teks asli di field notes agar pemilik toko mudah memverifikasi.',
    '- Jangan mengarang barang yang tidak terlihat di struk.',
    '- Untuk kolom suggestedPrice, berikan saran harga jual eceran sekitar 15% di atas costPrice dibulatkan ke kelipatan 500 atau 1000 Rupiah.',
    categoryHint,
  ].join('\n');

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    system_instruction:
      'Anda adalah sistem OCR dan pembaca faktur distributor Indonesia yang sangat teliti untuk aplikasi kasir toko. Selalu kembalikan JSON valid sesuai schema.',
    input: [
      {
        type: 'image',
        mime_type: mime,
        data,
      },
      {
        type: 'text',
        text: prompt,
      },
    ],
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: RECEIPT_SCHEMA,
    },
    generation_config: {
      thinking_level: 'low',
    },
    store: false,
  });

  const rawText = interaction.output_text?.trim();
  if (!rawText) {
    const err: any = new Error('Struk tidak dapat dibaca. Coba ambil foto lebih dekat, terang, dan tidak miring.');
    err.status = 422;
    throw err;
  }

  let parsed: any;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    // Strip markdown fences if model somehow included them
    const cleaned = rawText.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
    parsed = JSON.parse(cleaned);
  }

  const rawItems: any[] = Array.isArray(parsed?.items) ? parsed.items : [];
  const items: ScannedReceiptItem[] = rawItems
    .map((item) => {
      const name = String(item?.name ?? '').trim();
      const quantity = Math.max(1, Math.round(Number(item?.quantity) || 1));
      const rawSubtotal = Math.max(0, Math.round(Number(item?.subtotal) || 0));
      let costPrice = Math.max(0, Math.round(Number(item?.costPrice) || 0));
      if (costPrice === 0 && rawSubtotal > 0) {
        costPrice = Math.round(rawSubtotal / quantity);
      }
      const subtotal = rawSubtotal > 0 ? rawSubtotal : costPrice * quantity;
      let suggestedPrice = Math.max(0, Math.round(Number(item?.suggestedPrice) || 0));
      if (suggestedPrice <= costPrice && costPrice > 0) {
        suggestedPrice = Math.ceil((costPrice * 1.15) / 500) * 500;
      }

      const confRaw = String(item?.confidence ?? 'medium').toLowerCase();
      const confidence: 'high' | 'medium' | 'low' =
        confRaw === 'high' || confRaw === 'low' ? confRaw : 'medium';

      return {
        name,
        code: String(item?.code ?? '').trim(),
        category: String(item?.category ?? 'Sembako').trim() || 'Sembako',
        quantity,
        unit: String(item?.unit ?? 'pcs').trim() || 'pcs',
        costPrice,
        subtotal,
        suggestedPrice,
        confidence,
        notes: String(item?.notes ?? '').trim(),
      };
    })
    .filter((item) => item.name.length > 0);

  const computedTotal = items.reduce((sum, it) => sum + it.subtotal, 0);
  const grandTotal = Math.max(0, Math.round(Number(parsed?.grandTotal) || computedTotal));

  return {
    supplierName: String(parsed?.supplierName ?? '').trim(),
    receiptDate: String(parsed?.receiptDate ?? '').trim(),
    receiptNumber: String(parsed?.receiptNumber ?? '').trim(),
    grandTotal,
    discountOrTaxNote: String(parsed?.discountOrTaxNote ?? '').trim(),
    items,
  };
}
