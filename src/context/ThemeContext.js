import React, { createContext, useState, useContext } from 'react';
import { Platform } from 'react-native';

const DARK = {
  bg:       '#0B0F1A',
  card:     '#141929',
  cardAlt:  '#111525',
  text:     '#E8ECF4',
  textSub:  '#8A94A8',
  textMuted:'#515B6F',
  accent:   '#4A6CF7',
  accentDark:'#3B5DE7',
  accentDim:'rgba(74,108,247,0.08)',
  border:   '#1E2436',
  borderSoft:'#161B2A',

  rain:  '#60a5fa', temp:  '#fbbf24', wind:  '#34d399',
  humid: '#38bdf8', uv:    '#f59e0b',
  danger:'#f87171', warn:  '#fbbf24', success:'#34d399',

  glass:       'rgba(255,255,255,0.06)',
  glassBorder: 'rgba(255,255,255,0.10)',
  mapMarker:   '#4A6CF7',
  mapMarkerOff:'#515B6F',

  shadow: Platform.select({
    ios:     { shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 8 },
    android: { elevation: 6 },
  }),
  shadowSoft: Platform.select({
    ios:     { shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.2, shadowRadius: 6 },
    android: { elevation: 3 },
  }),
};

const LIGHT = {
  bg:       '#EDEEF3',
  card:     '#FFFFFF',
  cardAlt:  '#F5F6FA',
  text:     '#1A1C2B',
  textSub:  '#5A5E76',
  textMuted:'#9498AD',
  accent:   '#4A6CF7',
  accentDark:'#3B5DE7',
  accentDim:'rgba(74,108,247,0.06)',
  border:   '#DDDFE8',
  borderSoft:'#EDEEF3',

  rain:  '#4A90D9', temp:  '#E8A317', wind:  '#2EAA7A',
  humid: '#3B9FD9', uv:    '#E89317',
  danger:'#E05555', warn:  '#D9961A', success:'#2EAA7A',

  glass:       'rgba(255,255,255,0.75)',
  glassBorder: 'rgba(200,205,220,0.4)',
  mapMarker:   '#4A6CF7',
  mapMarkerOff:'#9498AD',

  shadow: Platform.select({
    ios:     { shadowColor: '#A0A5BE', shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.18, shadowRadius: 14 },
    android: { elevation: 5 },
  }),
  shadowSoft: Platform.select({
    ios:     { shadowColor: '#A0A5BE', shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.1, shadowRadius: 10 },
    android: { elevation: 2 },
  }),
};

const ThemeContext = createContext();

export function ThemeProvider({ children }) {
  const [isDark, setIsDark] = useState(false);
  const theme = isDark ? DARK : LIGHT;
  const toggleTheme = () => setIsDark(p => !p);
  return (
    <ThemeContext.Provider value={{ theme, isDark, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
