import React, { useRef, useState } from 'react';
import { useWealth } from '../context/WealthContext';
import { UploadCloud, FileSpreadsheet, CheckCircle, AlertTriangle, Sparkles, ShieldCheck } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { findDuplicateTransactions, parseTransactionCsv } from '../utils/transactionImport';

export const TransactionAnalysisView: React.FC = () => {
  const { transactions, addTransaction } = useWealth();
  const inputRef = useRef<HTMLInputElement>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [result, setResult] = useState<{ added: number; duplicates: number; issues: string[]; categoryTotals: { name: string; amount: number }[]; unusual: string[] } | null>(null);
  const [error, setError] = useState('');

  const handleFile = async (file?: File) => {
    if (!file) return;
    setError('');
    setResult(null);
    if (!file.name.toLowerCase().endsWith('.csv')) {
      setError('For now, upload a bank statement exported as CSV. PDF and Excel parsing are not enabled yet.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('File is larger than 5 MB. Please export a smaller date range.');
      return;
    }
    setAnalyzing(true);
    try {
      const parsed = parseTransactionCsv(await file.text());
      const unique = findDuplicateTransactions(parsed.transactions, transactions);
      if (!unique.length) {
        setResult({ added: 0, duplicates: parsed.transactions.length, issues: parsed.issues.map(i => `Row ${i.row}: ${i.message}`), categoryTotals: [], unusual: [] });
        return;
      }
      unique.forEach(addTransaction);
      const totals = new Map<string, number>();
      unique.filter(t => t.type === 'expense').forEach(t => totals.set(t.category, (totals.get(t.category) || 0) + t.amount));
      const categoryTotals = [...totals.entries()].map(([name, amount]) => ({ name, amount })).sort((a, b) => b.amount - a.amount);
      const amounts = unique.filter(t => t.type === 'expense').map(t => t.amount).sort((a, b) => a - b);
      const median = amounts.length ? amounts[Math.floor(amounts.length / 2)] : 0;
      const unusual = unique.filter(t => t.type === 'expense' && median > 0 && t.amount >= median * 3)
        .slice(0, 5).map(t => `${t.description}: ₹${t.amount.toLocaleString('en-IN')} (at least 3× the imported expense median)`);
      setResult({ added: unique.length, duplicates: parsed.transactions.length - unique.length, issues: parsed.issues.map(i => `Row ${i.row}: ${i.message}`), categoryTotals, unusual });
    } catch {
      setError('We could not read this file. Check that it is a valid UTF-8 CSV export.');
    } finally {
      setAnalyzing(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-extrabold tracking-tight text-white flex items-center gap-2">AI Transaction Analyzer <FileSpreadsheet className="w-6 h-6 text-cyber-green" /></h1>
        <p className="text-slate-400 text-sm mt-1">Import real CSV transactions, categorize spending, detect duplicate rows and flag unusually large expenses.</p>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-6">
          <div className="glass-panel rounded-2xl p-8 flex flex-col items-center justify-center border-2 border-dashed border-white/10 hover:border-cyber-green/40 transition-colors py-12">
            <UploadCloud className="w-16 h-16 text-slate-500 mb-4" />
            <h3 className="text-lg font-bold text-white mb-1">Import your bank statement</h3>
            <p className="text-xs text-slate-400 mb-6 text-center max-w-sm">CSV only · Maximum 5 MB · Up to 5,000 rows. Your file is parsed in this browser and is not uploaded to a third-party service.</p>
            <input ref={inputRef} type="file" accept=".csv,text/csv" className="hidden" onChange={e => handleFile(e.target.files?.[0])} />
            <button onClick={() => inputRef.current?.click()} disabled={analyzing} className="px-5 py-3 rounded-xl bg-cyber-green text-obsidian-950 font-extrabold text-xs disabled:opacity-50">
              {analyzing ? 'Analyzing statement…' : 'Choose CSV statement'}
            </button>
            <div className="mt-5 flex items-center gap-2 text-[10px] text-slate-500"><ShieldCheck className="w-4 h-4 text-cyber-green" /> Local parsing · No bank credentials required</div>
          </div>
          <div className="glass-panel rounded-2xl p-6">
            <h4 className="text-sm font-extrabold text-white uppercase tracking-wider mb-3 flex items-center gap-2"><Sparkles className="w-4 h-4 text-cyber-gold" /> Supported CSV columns</h4>
            <p className="text-xs text-slate-400 leading-relaxed">Required: Date, Description and Amount. Alternatively use Date, Description, Debit and Credit. Optional columns: Type and Category. Common bank headings such as Narration, Particulars, Withdrawal and Deposit are also recognized.</p>
            <p className="text-[11px] text-slate-500 mt-3">Amounts in parentheses or negative values are treated as expenses. Please review the imported transactions in your dashboard after import.</p>
          </div>
          {error && <div role="alert" className="rounded-xl border border-red-500/20 bg-red-950/20 p-4 text-xs text-red-300">{error}</div>}
        </div>
        <div className="lg:col-span-5 space-y-6">
          <AnimatePresence mode="wait">
            {analyzing && <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="glass-panel rounded-2xl p-8 text-center"><div className="w-12 h-12 rounded-full border-4 border-t-cyber-green border-white/10 animate-spin mx-auto mb-4" /><h3 className="text-white font-bold text-sm">Analyzing your CSV…</h3><p className="text-xs text-slate-400 mt-2">Parsing rows and checking duplicates.</p></motion.div>}
            {!analyzing && result && <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="glass-panel rounded-2xl p-6 space-y-4">
              <div className="flex items-center gap-2 border-b border-white/5 pb-3"><CheckCircle className="w-5 h-5 text-cyber-green" /><div><h3 className="font-extrabold text-sm text-white">Import complete</h3><p className="text-[10px] text-slate-400">{result.added} transactions added · {result.duplicates} duplicates skipped</p></div></div>
              <div className="grid grid-cols-2 gap-3"><div className="rounded-xl bg-white/5 p-3"><p className="text-[10px] text-slate-400">Imported</p><p className="text-2xl font-extrabold text-cyber-green">{result.added}</p></div><div className="rounded-xl bg-white/5 p-3"><p className="text-[10px] text-slate-400">Duplicates</p><p className="text-2xl font-extrabold text-white">{result.duplicates}</p></div></div>
              {result.categoryTotals.length > 0 && <div><h4 className="text-[10px] text-cyber-blue-light font-bold uppercase mb-2">Expense categories</h4>{result.categoryTotals.slice(0, 6).map(item => <div key={item.name} className="flex justify-between py-1.5 text-xs border-b border-white/5"><span className="text-slate-300">{item.name}</span><strong className="text-white">₹{item.amount.toLocaleString('en-IN')}</strong></div>)}</div>}
              {result.unusual.length > 0 && <div><h4 className="text-[10px] text-amber-400 font-bold uppercase flex items-center gap-1 mb-2"><AlertTriangle className="w-3.5 h-3.5" /> Unusually large expenses</h4>{result.unusual.map((item, i) => <p key={i} className="text-[11px] text-slate-300 py-1">{item}</p>)}</div>}
              {result.issues.length > 0 && <div><h4 className="text-[10px] text-amber-400 font-bold uppercase mb-2">Rows needing attention</h4>{result.issues.slice(0, 8).map((item, i) => <p key={i} className="text-[10px] text-slate-400">{item}</p>)}</div>}
              <button onClick={() => setResult(null)} className="w-full py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 border border-white/10 font-bold text-xs">Clear report</button>
            </motion.div>}
            {!analyzing && !result && <div className="glass-panel rounded-2xl p-6"><h3 className="font-extrabold text-sm text-white mb-2">What the analyzer checks</h3><ul className="space-y-2 text-xs text-slate-400 list-disc pl-4"><li>Duplicate transactions against your existing records.</li><li>Merchant-based category suggestions.</li><li>Expense totals by category.</li><li>Large expenses relative to the imported statement median.</li></ul><p className="text-[10px] text-slate-500 mt-4">Category assignment and anomaly flags are heuristics, not bank-confirmed classifications or fraud detection.</p></div>}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
};
