import React, { createContext, useContext, useEffect, useState } from 'react';
import api from '../../services/api';

const AuthContext = createContext(null);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const fetchProfile = async () => {
    try {
      const res = await api.get('/api/v1/auth/me');
      const email = localStorage.getItem('user_email');
      const token = localStorage.getItem('token');
      setUser({ email, token, ...res.data });
    } catch {
      // profile fetch failed — keep basic user from localStorage
      const email = localStorage.getItem('user_email');
      const token = localStorage.getItem('token');
      if (email && token) setUser({ email, token });
    }
  };

  useEffect(() => {
    const init = async () => {
      const token = localStorage.getItem('token');
      const email = localStorage.getItem('user_email');
      if (token && email) {
        setUser({ email, token });
        await fetchProfile();
      }
      setLoading(false);
    };
    init();
  }, []);

  const login = async (email, password) => {
    const formData = new FormData();
    formData.append('username', email);
    formData.append('password', password);

    const res = await api.post('/api/v1/auth/login', formData);
    localStorage.setItem('token', res.data.access_token);
    localStorage.setItem('user_email', res.data.user_email);
    setUser({ email: res.data.user_email, token: res.data.access_token });
    // Fetch full profile (includes needs_onboarding)
    await fetchProfile();
    return res.data;
  };

  const register = async (email, password, fullName) => {
    await api.post('/api/v1/auth/register', {
      email,
      password,
      full_name: fullName,
    });
    return login(email, password);
  };

  const logout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user_email');
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
};
