import React, { createContext, useContext, useState } from 'react';

export interface ThemeColors {
  isDark: boolean;
  bg: string;
  card: string;
  textPrimary: string;
  textSecondary: string;
  border: string;
  inputBg: string;
  primaryTeal: string;
  primaryViolet: string;
  accentOrange: string;
  accentCoral: string;
  accentMint: string;
  cardShadow: string;
}

const lightColors: ThemeColors = {
  isDark: false,
  bg: '#F7F9FA',
  card: '#FFFFFF',
  textPrimary: '#0F172A',
  textSecondary: '#64748B',
  border: '#E2E8F0',
  inputBg: '#FFFFFF',
  primaryTeal: '#0D786A',
  primaryViolet: '#5B4DF5',
  accentOrange: '#E67E22',
  accentCoral: '#E74C3C',
  accentMint: '#34C759',
  cardShadow: 'rgba(0,0,0,0.06)',
};

const darkColors: ThemeColors = {
  isDark: true,
  bg: '#0B0F19',
  card: '#151C2C',
  textPrimary: '#FFFFFF',
  textSecondary: '#94A3B8',
  border: '#28354D',
  inputBg: '#1E293B',
  primaryTeal: '#10B981',
  primaryViolet: '#818CF8',
  accentOrange: '#F97316',
  accentCoral: '#F87171',
  accentMint: '#4ADE80',
  cardShadow: 'rgba(0,0,0,0.4)',
};

interface ThemeContextType {
  colors: ThemeColors;
  isDark: boolean;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextType>({
  colors: lightColors,
  isDark: false,
  toggleTheme: () => {},
});

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [isDark, setIsDark] = useState(false);

  const toggleTheme = () => {
    setIsDark((prev) => !prev);
  };

  const colors = isDark ? darkColors : lightColors;

  return (
    <ThemeContext.Provider value={{ colors, isDark, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
