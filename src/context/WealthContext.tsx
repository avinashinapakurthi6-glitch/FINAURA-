import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from './AuthContext';
import { getUserData, saveUserData, saveFinancials, saveStreakAndBadges, resetUserData, type Transaction, type Goal, type Challenge, type UserFinancialData } from '../utils/firestoreService';

export type { Transaction, Goal, Challenge } from '../utils/firestoreService';

export interface Alert {
  id: string;
  type: 'info' | 'warning' | 'success';
  title: string;
  message: string;
  date: string;
}

interface WealthContextProps {
  balance: number;
  investments: number;
  monthlySavings: number;
  monthlyExpenses: number;
  netWorth: number;
  emergencyFund: number;
  wealthHealthScore: number;
  wealthHealthCategory: 'Poor' | 'Good' | 'Excellent';
  wealthHealthSuggestions: string[];
  transactions: Transaction[];
  goals: Goal[];
  alerts: Alert[];
  challenges: Challenge[];
  streakDays: number;
  carbonScore: number;
  badges: string[];
  geminiApiKey: string;
  isDataLoading: boolean;
  setGeminiApiKey: (key: string) => void;
  addGoal: (goal: Omit<Goal, 'id' | 'currentAmount' | 'monthlyContribution'>) => void;
  updateGoalAmount: (id: string, amount: number) => void;
  deleteGoal: (id: string) => void;
  addTransaction: (tx: Omit<Transaction, 'id'>) => void;
  addTransactions: (txs: Omit<Transaction, 'id'>[]) => void;
  dismissAlert: (id: string) => void;
  joinChallenge: (challenge: Challenge) => void;
  completeChallenge: (id: string) => void;
  incrementStreak: () => void;
  resetAllData: () => void;
}

const WealthContext = createContext<WealthContextProps | undefined>(undefined);

const FALLBACK_TRANSACTIONS: Transaction[] = [
  { id: 'tx-1', date: '2026-06-01', description: 'TechCorp Salary Credit', category: 'Salary', amount: 150000, type: 'income', carbonScore: 90 },
  { id: 'tx-2', date: '2026-06-02', description: 'HDFC SIP Mutual Fund', category: 'Investments', amount: 20000, type: 'investment', carbonScore: 95 },
  { id: 'tx-3', date: '2026-06-03', description: 'Amazon India Shopping', category: 'Shopping', amount: 8500, type: 'expense', carbonScore: 30 },
  { id: 'tx-4', date: '2026-06-04', description: 'Zomato Food Order', category: 'Food', amount: 1200, type: 'expense', carbonScore: 40 },
];
const FALLBACK_GOALS: Goal[] = [
  { id: 'g-1', name: 'Emergency Reserve Fund', targetAmount: 300000, currentAmount: 180000, targetDate: '2026-12-31', priority: 'High', monthlyContribution: 20000 },
];
const FALLBACK_CHALLENGES: Challenge[] = [];

export const WealthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { firebaseUser } = useAuth();
  const uid = firebaseUser?.uid;
  const [balance, setBalance] = useState(245000);
  const [investments, setInvestments] = useState(820000);
  const [transactions, setTransactions] = useState<Transaction[]>(FALLBACK_TRANSACTIONS);
  const [goals, setGoals] = useState<Goal[]>(FALLBACK_GOALS);
  const [challenges, setChallenges] = useState<Challenge[]>(FALLBACK_CHALLENGES);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [streakDays, setStreakDays] = useState(18);
  const [badges, setBadges] = useState<string[]>(['Early Adopter', 'Obsidian Saver']);
  const [isDataLoading, setIsDataLoading] = useState(false);
  const [geminiApiKey, setGeminiApiKeyState] = useState(() => typeof window === 'undefined' ? '' : localStorage.getItem('finaura_gemini_key') || '');

  useEffect(() => {
    if (!uid) {
      setBalance(245000);
      setInvestments(820000);
      setTransactions(FALLBACK_TRANSACTIONS);
      setGoals(FALLBACK_GOALS);
      setChallenges(FALLBACK_CHALLENGES);
      setStreakDays(18);
      setBadges(['Early Adopter', 'Obsidian Saver']);
      setIsDataLoading(false);
      return;
    }
    let active = true;
    let unsubscribe: (() => void) | undefined;
    setIsDataLoading(true);
    getUserData(uid).then(() => {
      if (!active) return;
      unsubscribe = onSnapshot(doc(db, 'users', uid), snapshot => {
        if (snapshot.exists()) {
          const data = snapshot.data() as UserFinancialData;
          setBalance(data.balance ?? 0);
          setInvestments(data.investments ?? 0);
          setTransactions(data.transactions ?? []);
          setGoals(data.goals ?? []);
          setChallenges(data.challenges ?? []);
          setStreakDays(data.streakDays ?? 0);
          setBadges(data.badges ?? []);
        }
        setIsDataLoading(false);
      }, error => {
        console.error('Firestore snapshot listener error:', error);
        setIsDataLoading(false);
      });
    }).catch(error => {
      console.error('Failed to initialize user data:', error);
      setIsDataLoading(false);
    });
    return () => { active = false; unsubscribe?.(); };
  }, [uid]);

  const persist = useCallback((data: Partial<UserFinancialData>) => {
    if (uid) void saveUserData(uid, data).catch(error => console.error('Firestore save failed:', error));
  }, [uid]);
  const setGeminiApiKey = useCallback((key: string) => {
    setGeminiApiKeyState(key);
    if (typeof window !== 'undefined') localStorage.setItem('finaura_gemini_key', key);
  }, []);

  const monthlyExpenses = useMemo(() => transactions.filter(tx => tx.type === 'expense' && tx.date.startsWith(new Date().toISOString().slice(0, 7)).reduce((sum, tx) => sum + tx.amount, 0), [transactions]);
  const monthlyIncome = useMemo(() => transactions.filter(tx => tx.type === 'income' && tx.date.startsWith(new Date().toISOString().slice(0, 7)).reduce((sum, tx) => sum + tx.amount, 0), [transactions]);
  const monthlySavings = monthlyIncome - monthlyExpenses;
  const netWorth = balance + investments;
  const emergencyFund = goals.find(goal => goal.id === 'g-1')?.currentAmount ?? 180000;
  const carbonScore = transactions.length ? Math.round(transactions.reduce((sum, tx) => sum + (tx.carbonScore ?? 50), 0) / transactions.length) : 50;
  const wealthHealthScore = Math.max(25, Math.min(100, Math.round((Math.max(0, monthlySavings / (monthlyIncome || 150000)) * 30) + (Math.min(1, emergencyFund / ((monthlyExpenses || 25000) * 6)) * 40) + carbonScore * 0.3)));
  const wealthHealthCategory: WealthContextProps['wealthHealthCategory'] = wealthHealthScore <= 40 ? 'Poor' : wealthHealthScore >= 71 ? 'Excellent' : 'Good';
  const wealthHealthSuggestions = wealthHealthScore < 70 ? ['Review monthly spending and build your emergency reserve.'] : ['Keep up your healthy savings habits.'];

  useEffect(() => {
    const next: Alert[] = [];
    if (balance > 75000) next.push({ id: 'alt-1', type: 'info', title: 'Balance update', message: 'Review your available balance and savings goals.', date: new Date().toISOString().slice(0, 10) });
    setAlerts(next);
  }, [balance]);

  const addTransactions = useCallback((items: Omit<Transaction, 'id'>[]) => {
    if (!items.length) return;
    const created = items.map((item, index) => ({ ...item, id: `tx-${Date.now()}-${index}` }));
    setTransactions(previous => {
      const updated = [...created, ...previous];
      persist({ transactions: updated });
      return updated;
    });
    const incomeDelta = items.filter(item => item.type === 'income').reduce((sum, item) => sum + item.amount, 0);
    const expenseDelta = items.filter(item => item.type === 'expense').reduce((sum, item) => sum + item.amount, 0);
    const investmentDelta = items.filter(item => item.type === 'investment').reduce((sum, item) => sum + item.amount, 0);
    setBalance(previous => {
      const next = previous + incomeDelta - expenseDelta;
      if (uid) void saveFinancials(uid, next, investments).catch(console.error);
      return next;
    });
    if (investmentDelta) setInvestments(previous => {
      const next = previous + investmentDelta;
      if (uid) void saveFinancials(uid, balance + incomeDelta - expenseDelta, next).catch(console.error);
      return next;
    });
  }, [balance, investments, persist, uid]);
  const addTransaction = useCallback((tx: Omit<Transaction, 'id'>) => addTransactions([tx]), [addTransactions]);

  const addGoal = (newGoal: Omit<Goal, 'id' | 'currentAmount' | 'monthlyContribution'>) => {
    const months = Math.max(1, Math.round((new Date(newGoal.targetDate).getTime() - Date.now()) / (1000 * 60 * 60 * 24 * 30.4)));
    setGoals(previous => {
      const updated = [...previous, { ...newGoal, id: `g-${Date.now()}`, currentAmount: 0, monthlyContribution: Math.round(newGoal.targetAmount / months) }];
      persist({ goals: updated });
      return updated;
    });
  };
  const updateGoalAmount = (id: string, amount: number) => {
    setGoals(previous => {
      const updated = previous.map(goal => goal.id === id ? { ...goal, currentAmount: Math.min(goal.targetAmount, goal.currentAmount + amount) } : goal);
      persist({ goals: updated });
      return updated;
    });
    setBalance(previous => {
      const next = previous - amount;
      if (uid) void saveFinancials(uid, next, investments).catch(console.error);
      return next;
    });
    addTransaction({ date: new Date().toISOString().slice(0, 10), description: 'Goal contribution', category: 'Investments', amount, type: 'investment', carbonScore: 98 });
  };
  const deleteGoal = (id: string) => setGoals(previous => {
    const updated = previous.filter(goal => goal.id !== id);
    persist({ goals: updated });
    return updated;
  });
  const dismissAlert = (id: string) => setAlerts(previous => previous.filter(alert => alert.id !== id));
  const joinChallenge = (challenge: Challenge) => setChallenges(previous => {
    const updated = previous.some(item => item.id === challenge.id) ? previous : [...previous, challenge];
    persist({ challenges: updated });
    return updated;
  });
  const completeChallenge = (id: string) => setChallenges(previous => {
    const updated = previous.map(challenge => challenge.id === id ? { ...challenge, isCompleted: true } : challenge);
    persist({ challenges: updated });
    return updated;
  });
  const incrementStreak = () => {
    setStreakDays(previous => {
      const next = previous + 1;
      if (uid) void saveStreakAndBadges(uid, next, badges).catch(console.error);
      return next;
    });
  };
  const resetAllData = () => {
    setBalance(0);
    setInvestments(0);
    setTransactions([]);
    setGoals([]);
    setChallenges([]);
    setStreakDays(0);
    setBadges([]);
    if (uid) void resetUserData(uid).catch(console.error);
  };

  const value: WealthContextProps = {
    balance, investments, monthlySavings, monthlyExpenses, netWorth, emergencyFund,
    wealthHealthScore, wealthHealthCategory, wealthHealthSuggestions, transactions, goals,
    alerts, challenges, streakDays, carbonScore, badges, geminiApiKey, isDataLoading,
    setGeminiApiKey, addGoal, updateGoalAmount, deleteGoal, addTransaction, addTransactions,
    dismissAlert, joinChallenge, completeChallenge, incrementStreak, resetAllData,
  };
  return <WealthContext.Provider value={value}>{children}</WealthContext.Provider>;
};

export const useWealth = () => {
  const context = useContext(WealthContext);
  if (!context) throw new Error('useWealth must be used within a WealthProvider');
  return context;
};
