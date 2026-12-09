import type { Transaction } from './firestoreService';

export interface ImportIssue { row: number; message: string }
export interface ImportResult { transactions: Omit<Transaction, 'id'>[]; issues: ImportIssue[] }

const normalizeDate = (value: string): string | null => {
  const raw = value.trim();
  if (!raw) return null;
  const iso = raw.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (iso) return `${iso[1]}-${iso[2].padStart(2, '0')}-${iso[3].padStart(2, '0')}`;
  const local = raw.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (local) return `${local[3]}-${local[2].padStart(2, '0')}-${local[1].padStart(2, '0')}`;
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString().slice(0, 10);
};

const splitCsvLine = (line: string, delimiter: string): string[] => {
  const cells: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (char === '"' && line[i + 1] === '"' && quoted) { cell += '"'; i += 1; }
    else if (char === '"') quoted = !quoted;
    else if (char === delimiter && !quoted) { cells.push(cell.trim()); cell = ''; }
    else cell += char;
  }
  cells.push(cell.trim());
  return cells;
};

const categoryFor = (description: string): string => {
  const text = description.toLowerCase();
  const rules: [RegExp, string][] = [
    [/salary|payroll|wage/, 'Salary'], [/grocery|supermarket|mart|vegetable/, 'Groceries'],
    [/restaurant|swiggy|zomato|cafe|food|hotel/, 'Food'], [/uber|ola|metro|fuel|petrol|diesel|bus|train|flight/, 'Transport'],
    [/electricity|water bill|broadband|mobile recharge|utility/, 'Utilities'],
    [/netflix|spotify|prime|hotstar|subscription|youtube/, 'Subscriptions'],
    [/hospital|pharmacy|medical|clinic/, 'Healthcare'], [/amazon|flipkart|shopping|mall/, 'Shopping'],
    [/sip|mutual fund|stock|zerodha|groww|investment/, 'Investments'], [/school|college|course|udemy|education/, 'Education']
  ];
  return rules.find(([pattern]) => pattern.test(text))?.[1] || 'Other';
};

export function parseTransactionCsv(csv: string): ImportResult {
  const issues: ImportIssue[] = [];
  const clean = csv.replace(/^\uFEFF/, '').trim();
  if (!clean) return { transactions: [], issues: [{ row: 0, message: 'The file is empty.' }] };
  const firstLine = clean.split(/\r?\n/, 1)[0];
  const delimiter = [',', ';', '\t'].sort((a, b) => firstLine.split(b).length - firstLine.split(a).length)[0];
  const rows = clean.split(/\r?\n/).filter(line => line.trim());
  const headers = splitCsvLine(rows[0], delimiter).map(h => h.toLowerCase().replace(/[^a-z0-9]/g, ''));
  const find = (...names: string[]) => headers.findIndex(h => names.includes(h));
  const dateCol = find('date', 'transactiondate', 'valuedate', 'posteddate');
  const descCol = find('description', 'narration', 'particulars', 'merchant', 'details', 'transactiondetails');
  const amountCol = find('amount', 'transactionamount', 'value');
  const debitCol = find('debit', 'withdrawal', 'withdrawals', 'paidout');
  const creditCol = find('credit', 'deposit', 'deposits', 'paidin');
  const typeCol = find('type', 'transactiontype', 'drcr');
  const categoryCol = find('category', 'merchantcategory');
  if (dateCol < 0 || descCol < 0 || (amountCol < 0 && debitCol < 0 && creditCol < 0)) {
    return { transactions: [], issues: [{ row: 1, message: 'Could not identify columns. Include Date, Description and Amount (or Debit/Credit).' }] };
  }
  const transactions: Omit<Transaction, 'id'>[] = [];
  rows.slice(1, 5001).forEach((line, index) => {
    const rowNumber = index + 2;
    const cells = splitCsvLine(line, delimiter);
    const date = normalizeDate(cells[dateCol] || '');
    const description = (cells[descCol] || '').trim();
    const parseAmount = (value: string) => Number(value.replace(/[₹,\s]/g, '').replace(/^\\((.*)\\)$/, '-$1'));
    let amount = amountCol >= 0 ? parseAmount(cells[amountCol] || '') : 0;
    if (amountCol < 0) {
      const debit = parseAmount(cells[debitCol] || '0') || 0;
      const credit = parseAmount(cells[creditCol] || '0') || 0;
      amount = credit > 0 ? credit : -Math.abs(debit);
    }
    const typeText = typeCol >= 0 ? (cells[typeCol] || '').toLowerCase() : '';
    const type: Transaction['type'] = creditCol >= 0 || debitCol >= 0
      ? ((parseAmount(cells[creditCol] || '0') || 0) > 0 ? 'income' : 'expense')
      : /invest|sip|mutual fund/.test(typeText) ? 'investment'
      : /invest|sip|mutual fund/.test(description.toLowerCase()) ? 'investment'
      : /credit|salary|income|deposit/.test(typeText) ? 'income'
      : 'expense';
    amount = Math.abs(amount);
    if (!date || !description || !Number.isFinite(amount) || amount <= 0) {
      issues.push({ row: rowNumber, message: 'Skipped: invalid date, description, or amount.' });
      return;
    }
    const category = (categoryCol >= 0 && cells[categoryCol]?.trim()) || categoryFor(description);
    transactions.push({ date, description, category, amount, type, carbonScore: 50 });
  });
  if (rows.length > 5001) issues.push({ row: 5002, message: 'Only the first 5,000 data rows were processed.' });
  return { transactions, issues };
}

export function findDuplicateTransactions(
  incoming: Omit<Transaction, 'id'>[],
  existing: Transaction[]
): Omit<Transaction, 'id'>[] {
  const seen = new Set(existing.map(t => `${t.date}| ${t.description.toLowerCase().trim()}|${t.amount}|${t.type}`));
  return incoming.filter(t => {
    const key = `${t.date}| ${t.description.toLowerCase().trim()}|${t.amount}|${t.type}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
