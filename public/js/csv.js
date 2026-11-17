const CSV_HEADERS = [
  'name',
  'category',
  'price',
  'cost',
  'commission_percent',
  'shipping',
  'other',
  'ad',
  'return_percent',
  'units',
  'stock',
  'low_stock_at',
  'note',
  'created_at',
];

function rawNumber(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return '0';
  return String(Number(number.toFixed(6)));
}

function percentNumber(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return '0';
  return rawNumber(number * 100);
}

function csvCell(value) {
  const text = value === null || value === undefined ? '' : String(value);
  if (/[",\r\n]/.test(text) || /^\s|\s$/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function productsToCsv(products) {
  const rows = products.map((product) => [
    product.name,
    product.category,
    rawNumber(product.price),
    rawNumber(product.cost),
    percentNumber(product.commission),
    rawNumber(product.shipping),
    rawNumber(product.other),
    rawNumber(product.ad),
    percentNumber(product.returnRate),
    rawNumber(product.units),
    product.stock === null || product.stock === undefined ? '' : rawNumber(product.stock),
    rawNumber(product.lowStockAt),
    product.note,
    product.createdAt,
  ]);
  return [CSV_HEADERS, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n');
}

export function detectDelimiter(text) {
  const firstLine = String(text).split(/\r?\n/).find((line) => line.trim()) || '';
  if (firstLine.includes('\t')) return '\t';
  if (firstLine.includes(';')) return ';';
  return ',';
}

/**
 * Small RFC-4180-style parser. Quotes are optional; doubled quotes inside a
 * quoted cell become a single quote. Delimiter is tab, semicolon or comma.
 */
export function parseDelimited(text, delimiter = detectDelimiter(text)) {
  const source = String(text).replace(/\r\n?/g, '\n');
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;

  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    if (quoted) {
      if (char === '"') {
        if (source[index + 1] === '"') {
          cell += '"';
          index += 1;
        } else {
          quoted = false;
        }
      } else {
        cell += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === delimiter) {
      row.push(cell);
      cell = '';
    } else if (char === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += char;
    }
  }
  row.push(cell);
  rows.push(row);

  return rows.filter((cells) => cells.some((value) => value.trim() !== ''));
}

export function parseTable(text) {
  const delimiter = detectDelimiter(text);
  return { delimiter, rows: parseDelimited(text, delimiter) };
}

export function downloadText(filename, text, mime = 'text/plain;charset=utf-8', { bom = false } = {}) {
  const payload = bom ? `\ufeff${text}` : text;
  const blob = new Blob([payload], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.hidden = true;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
