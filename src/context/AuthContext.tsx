import React, { createContext, useContext, useState, useEffect } from 'react';
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User as FirebaseUser,
} from 'firebase/auth';
import { auth, googleProvider } from '../firebase';

export interface UserDetails {
  fullName: string;
  age: number;
  occupation: string;
  annualIncome: number;
  maritalStatus: string;
  dependents: number;
  email: string;
  mobile: string;
  riskProfile?: 'Conservative' | 'Moderate' | 'Aggressive';
  riskScore?: number;
  photoURL?: string;
  uid?: string;
  isAdmin?: boolean;
}

interface AuthContextProps {
  user: UserDetails | null;
  firebaseUser: FirebaseUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  biometricActive: boolean;
  login: (email: string, pass: string) => Promise<boolean>;
  googleSignIn: () => Promise<boolean>;
  otpRequest: (mobile: string) => Promise<string>;
  otpVerify: (mobile: string, code: string) => Promise<boolean>;
  signup: (details: UserDetails, password: string) => Promise<boolean>;
  biometricLogin: () => Promise<boolean>;
  enableBiometrics: () => void;
  logout: () => void;
  loadDemoUser: () => void;
}

const AuthContext = createContext<AuthContextProps | undefined>(undefined);

// Helper to map Firebase user to our UserDetails
function firebaseUserToDetails(fbUser: FirebaseUser, extra?: Partial<UserDetails>): UserDetails {
  const email = fbUser.email || '';
  // Admin access must be assigned through a trusted Firebase custom claim.\n  const isAdmin = false;
  return {
    fullName: fbUser.displayName || extra?.fullName || (isAdmin ? 'System Administrator' : fbUser.email?.split('@')[0]) || 'User',
    age: extra?.age || 30,
    occupation: extra?.occupation || (isAdmin ? 'System Administrator' : 'Professional'),
    annualIncome: extra?.annualIncome || 0,
    maritalStatus: extra?.maritalStatus || 'Single',
    dependents: extra?.dependents || 0,
    email: email,
    mobile: fbUser.phoneNumber || extra?.mobile || '',
    riskProfile: extra?.riskProfile || 'Moderate',
    riskScore: extra?.riskScore || 55,
    photoURL: fbUser.photoURL || undefined,
    uid: fbUser.uid,
    isAdmin: isAdmin,
  };
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserDetails | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [biometricActive, setBiometricActive] = useState<boolean>(() => {
    return localStorage.getItem('finaura_biometrics') === 'enabled';
  });

  // Listen to Firebase auth state changes
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (fbUser) => {
      if (fbUser) {
        // User is signed in
        const storedExtra = localStorage.getItem('finaura_user_extra');
        const extra = storedExtra ? JSON.parse(storedExtra) : {};
        const userDetails = firebaseUserToDetails(fbUser, extra);
        setUser(userDetails);
        setFirebaseUser(fbUser);
        setIsAuthenticated(true);
      } else {
        // User is signed out
        setUser(null);
        setFirebaseUser(null);
        setIsAuthenticated(false);
      }
      setIsLoading(false);
    });
    return () => unsubscribe();
  }, []);

  // Email / Password Login via Firebase
  const login = async (email: string, pass: string): Promise<boolean> => {
    try {
      const result = await signInWithEmailAndPassword(auth, email, pass);
      const userDetails = firebaseUserToDetails(result.user);
      setUser(userDetails);
      setFirebaseUser(result.user);
      setIsAuthenticated(true);
      return true;
    } catch (error: any) {
      console.error('Login error:', error.message);
      throw error;
