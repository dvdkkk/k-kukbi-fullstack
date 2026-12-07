/**
 * Google Sheets live schedule fetcher for '시트1' cell D8.
 *
 * NOTE: The CSV file attached by the user only contains cell values and does not
 * include the Google Spreadsheet URL/ID. Until a Google Sheets URL is provided
 * in GOOGLE_SHEET_URL (or VITE_GOOGLE_SHEET_URL), this fetches the attached CSV
 * file at /assets/aistudio/__________-_____06ca9fb0 on each load/refresh.
 */

const DEFAULT_GOOGLE_SHEET_URL =
  'https://docs.google.com/spreadsheets/d/1qGjGea8cKHfza8-TKSY7KCivIjKYZiRngCgSWeMZ2OA/export?format=csv&gid=0';

export const GOOGLE_SHEET_CONFIG = {
  sheetUrl:
    (import.meta.env.VITE_GOOGLE_SHEET_URL as string | undefined) || DEFAULT_GOOGLE_SHEET_URL,
  sheetName: '시트1',
  cellRef: 'D8',
  // 0-based index for cell D8 (Row 8 -> index 7, Column D -> index 3)
  rowIndex: 7,
  colIndex: 3,
  localCsvPath: '/assets/aistudio/__________-_____06ca9fb0',
};

/**
 * Parses an RFC-4180 compliant CSV string into a 2D array of strings,
 * preserving newlines inside quoted cells.
 */
export function parseCsv(csvText: string): string[][] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = '';
  let inQuotes = false;

  const normalized = csvText.replace(/^\uFEFF/, '');

  for (let i = 0; i < normalized.length; i++) {
    const char = normalized[i];
    const nextChar = normalized[i + 1];

    if (inQuotes) {
      if (char === '"' && nextChar === '"') {
        currentCell += '"';
        i++;
      } else if (char === '"') {
        inQuotes = false;
      } else {
        currentCell += char;
      }
    } else {
      if (char === '"') {
        inQuotes = true;
      } else if (char === ',') {
        currentRow.push(currentCell);
        currentCell = '';
      } else if (char === '\r' && nextChar === '\n') {
        currentRow.push(currentCell);
        rows.push(currentRow);
        currentRow = [];
        currentCell = '';
        i++;
      } else if (char === '\n' || char === '\r') {
        currentRow.push(currentCell);
        rows.push(currentRow);
        currentRow = [];
        currentCell = '';
      } else {
        currentCell += char;
      }
    }
  }

  if (currentCell.length > 0 || currentRow.length > 0) {
    currentRow.push(currentCell);
    rows.push(currentRow);
  }

  return rows;
}

function buildGoogleSheetEndpoints(rawUrl: string, sheetName: string, cellRef: string): {
  singleCellUrl?: string;
  fullSheetUrl?: string;
} {
  let trimmed = rawUrl.trim();
  if (!trimmed) return {};
  if (!/^https?:\/\//i.test(trimmed)) {
    trimmed = `https://${trimmed}`;
  }

  const cacheBuster = Date.now();

  // Published-to-web URL: /spreadsheets/d/e/2PACX-.../pub...
  const publishedMatch = trimmed.match(/\/spreadsheets\/d\/e\/([a-zA-Z0-9-_]+)/);
  if (publishedMatch) {
    const pubId = publishedMatch[1];
    const gidMatch = trimmed.match(/[?&#]gid=([0-9]+)/);
    const gidParam = gidMatch ? `gid=${gidMatch[1]}&single=true&` : '';
    return {
      fullSheetUrl: `https://docs.google.com/spreadsheets/d/e/${pubId}/pub?${gidParam}output=csv&_t=${cacheBuster}`,
    };
  }

  // Standard Google Sheet URL: /spreadsheets/d/{SPREADSHEET_ID}/...
  const idMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (idMatch) {
    const spreadsheetId = idMatch[1];
    const gidMatch = trimmed.match(/[?&#]gid=([0-9]+)/);
    const gidParam = gidMatch ? `&gid=${gidMatch[1]}` : '';

    return {
      singleCellUrl: `https://docs.google.com/spreadsheets/d/${spreadsheetId}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(
        sheetName
      )}&range=${encodeURIComponent(cellRef)}&headers=0&_t=${cacheBuster}`,
      fullSheetUrl: `https://docs.google.com/spreadsheets/d/${spreadsheetId}/export?format=csv${gidParam}&_t=${cacheBuster}`,
    };
  }

  // Direct CSV URL fallback
  const sep = trimmed.includes('?') ? '&' : '?';
  return {
    fullSheetUrl: `${trimmed}${sep}_t=${cacheBuster}`,
  };
}

/**
 * Fetches cell D8 of '시트1' on every page load / refresh (cache bypassed).
 */
export async function fetchScheduleD8(fallbackValue: string): Promise<string> {
  const { sheetUrl, sheetName, cellRef, rowIndex, colIndex, localCsvPath } = GOOGLE_SHEET_CONFIG;

  if (sheetUrl) {
    const { singleCellUrl, fullSheetUrl } = buildGoogleSheetEndpoints(sheetUrl, sheetName, cellRef);

    if (singleCellUrl) {
      try {
        const res = await fetch(singleCellUrl, { cache: 'no-store' });
        if (res.ok) {
          const csvText = await res.text();
          const rows = parseCsv(csvText);
          const cellVal = rows[0]?.[0]?.trim();
          if (cellVal) return cellVal;
        }
      } catch {
        // Fall through to full sheet export
      }
    }

    if (fullSheetUrl) {
      try {
        const res = await fetch(fullSheetUrl, { cache: 'no-store' });
        if (res.ok) {
          const csvText = await res.text();
          const rows = parseCsv(csvText);
          const cellVal = rows[rowIndex]?.[colIndex]?.trim();
          if (cellVal) return cellVal;
        }
      } catch {
        // Fall through to local CSV fallback
      }
    }
  }

  try {
    const res = await fetch(`${localCsvPath}?_t=${Date.now()}`, { cache: 'no-store' });
    if (res.ok) {
      const csvText = await res.text();
      const rows = parseCsv(csvText);
      const cellVal = rows[rowIndex]?.[colIndex]?.trim();
      if (cellVal) return cellVal;
    }
  } catch {
    // Ignore and return fallback
  }

  return fallbackValue;
}
