// src/hooks/useMyList.js — Daftar Saya (localStorage) shared logic
import { useState, useCallback } from "react";

const KEY = "myList";

export default function useMyList() {
  const [isInList, setIsInList] = useState(false);

  const read = () => {
    try {
      const raw = JSON.parse(localStorage.getItem(KEY));
      return Array.isArray(raw) ? raw : []; // validasi: data korup → reset
    } catch {
      return [];
    }
  };

  const check = useCallback((itemId, kind = "movie") => {
    try {
      return read().some((m) => m.id === itemId && (m.kind || "movie") === kind);
    } catch {
      return false;
    }
  }, []);

  const toggle = useCallback((item) => {
    if (!item || item.id == null) return false;
    const kind = item.kind || "movie";
    try {
      const saved = read();
      const exists = saved.some((m) => m.id === item.id && (m.kind || "movie") === kind);
      const next = exists
        ? saved.filter((m) => !(m.id === item.id && (m.kind || "movie") === kind))
        : [...saved, { id: item.id, title: item.title, poster_path: item.poster_path, kind }];
      localStorage.setItem(KEY, JSON.stringify(next));
      setIsInList(!exists);
      return !exists;
    } catch (err) {
      console.error("myList:", err);
      return false;
    }
  }, []);

  return { isInList, setIsInList, check, toggle };
}