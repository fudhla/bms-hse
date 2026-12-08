import React, { createContext, useContext, useState, useEffect } from 'react';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const savedUser = localStorage.getItem('bms_user');
      return savedUser ? JSON.parse(savedUser) : null;
    } catch (e) {
      console.error('Error parsing saved user from localStorage:', e);
      return null;
    }
  });

  const [token, setToken] = useState(() => {
    return localStorage.getItem('bms_token') || null;
  });

  const [loading, setLoading] = useState(false);

  const login = (userData, tokenStr) => {
    setUser(userData);
    setToken(tokenStr);
    localStorage.setItem('bms_user', JSON.stringify(userData));
    localStorage.setItem('bms_token', tokenStr);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('bms:auth-changed', {
        detail: { action: 'login', role: userData?.role, rig_name: userData?.rig_name }
      }));
    }
  };

  const logout = () => {
    setUser(null);
    setToken(null);
    localStorage.removeItem('bms_user');
    localStorage.removeItem('bms_token');
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('bms:auth-changed', {
        detail: { action: 'logout' }
      }));
    }
  };

  return (
    <AuthContext.Provider value={{ user, token, isAuthenticated: !!token && !!user, login, logout, loading }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
