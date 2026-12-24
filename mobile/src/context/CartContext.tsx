import React, { createContext, useContext, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Course } from '../types';
import { getEffectivePrice } from '../api/client';

const CART_KEY = 'novonex_mobile_cart_v1';

interface CartContextType {
  items: Course[];
  addToCart: (course: Course) => void;
  removeFromCart: (courseId: number) => void;
  clearCart: () => void;
  isInCart: (courseId: number) => boolean;
  subtotal: number;
  count: number;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

export const CartProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [items, setItems] = useState<Course[]>([]);

  useEffect(() => {
    AsyncStorage.getItem(CART_KEY)
      .then((raw) => {
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) setItems(parsed);
        }
      })
      .catch(() => {});
  }, []);

  const persist = (next: Course[]) => {
    setItems(next);
    AsyncStorage.setItem(CART_KEY, JSON.stringify(next)).catch(() => {});
  };

  const addToCart = (course: Course) => {
    if (items.some((c) => c.id === course.id)) return;
    persist([...items, course]);
  };

  const removeFromCart = (courseId: number) => {
    persist(items.filter((c) => c.id !== courseId));
  };

  const clearCart = () => {
    persist([]);
  };

  const isInCart = (courseId: number) => items.some((c) => c.id === courseId);

  const subtotal = items.reduce((sum, c) => sum + getEffectivePrice(c.price, c.sale_price), 0);

  return (
    <CartContext.Provider
      value={{
        items,
        addToCart,
        removeFromCart,
        clearCart,
        isInCart,
        subtotal,
        count: items.length,
      }}
    >
      {children}
    </CartContext.Provider>
  );
};

export const useCart = () => {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used inside CartProvider');
  return ctx;
};
