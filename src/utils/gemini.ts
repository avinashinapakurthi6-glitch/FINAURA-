import type { UserDetails } from '../context/AuthContext';
import type { Transaction } from '../context/WealthContext';
import { findFaqAnswer } from './bankingAnswers';

interface AIParams {
  user: UserDetails | null;
  transactions: Transaction[];
  goals: { id: string; name: string; targetAmount: number; currentAmount: number; targetDate: string }[];
  balance: number;
  investments: number;
  carbonScore: number;
  wealthHealthScore: number;
  emergencyFund: number;
  language?: string;
}

const total = (items: Transaction[]) => items.reduce((value, item) => value + item.amount, 0);

/** Aggregate transaction facts before sending anything to the model. */
export const getGeminiResponse = async (query: string, params: AIParams): Promise<string> => {
  const month = new Date().toISOString().slice(0, 7);
  const monthly = params.transactions.filter(tx => tx.date.startsWith(month));
  const expenses = total(monthly.filter(tx => tx.type === 'expense'));
  const income = total(monthly.filter(tx => tx.type === 'income'));
  const investments = total(monthly.filter(tx => tx.type === 'investment'));
  const expenseCategories = monthly.filter(tx => tx.type === 'expense').reduce<Record<string, number>>((result, tx) => {
    result[tx.category] = (result[tx.category] || 0) + tx.amount;
    return result;
  }, {});
  const summary = {
    month, monthlyIncome: income, monthlyExpenses: expenses, monthlyInvestments: investments,
    monthlySurplus: income - expenses - investments, expenseCategories,
    accountBalance: params.balance, investmentsValue: params.investments,
    netWorth: params.balance + params.investments, emergencyFund: params.emergencyFund,
    wealthHealthScore: params.wealthHealthScore, carbonScore: params.carbonScore,
    riskProfile: params.user?.riskProfile || null, age: params.user?.age || null,
    goals: params.goals.map(goal => ({ name: goal.name, targetAmount: goal.targetAmount, currentAmount: goal.currentAmount, targetDate: goal.targetDate }))
  };
  const language = params.language === 'hi' ? 'hi' : params.language === 'te' ? 'te' : 'en';
  try {
    const response = await fetch('/api/gemini', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: query.slice(0, 2000), summary, language })
    });
    if (response.ok) {
      const data = await response.json();
      if (typeof data.text === 'string' && data.text.trim()) return data.text;
    }
  } catch (error) {
    console.error('FinAura AI request failed:', error);
  }
  const faq = findFaqAnswer(query, params);
  if (faq) return faq;
  return `FinAura AI is temporarily unavailable. The figures currently recorded for ${month} are income ₹${income.toLocaleString('en-IN')}, expenses ₹${expenses.toLocaleString('en-IN')}, and investments ₹${investments.toLocaleString('en-IN')}. These totals only reflect transactions entered in this app and may not represent your complete bank activity.`;
};
