
import { useRef, useEffect, useCallback, useState } from "react";
export function useSwipe({
  containerRef,
  cardWidth = 216,
  threshold = 50,
  enabled = true,
}) {
  const [swipeDirection, setSwipeDirection] = useState(null);
  const [isSwiping, setIsSwiping] = useState(false);
  
  const touchStartX = useRef(0);
  const touchStartY = useRef(0);
  const touchStartScrollLeft = useRef(0);
  const isHorizontalSwipe = useRef(false);
  const animationFrameRef = useRef(null);
  const isTouchDevice = useRef(false);
  useEffect(() => {
    isTouchDevice.current = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  }, []);
  const prefersReducedMotion = useRef(false);
  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    prefersReducedMotion.current = mediaQuery.matches;
    
    const handler = (e) => {
      prefersReducedMotion.current = e.matches;
    };
    
    mediaQuery.addEventListener('change', handler);
    return () => mediaQuery.removeEventListener('change', handler);
  }, []);

  const handleTouchStart = useCallback((e) => {
    if (!enabled || !isTouchDevice.current || prefersReducedMotion.current) return;
    
    const touch = e.touches[0];
    touchStartX.current = touch.clientX;
    touchStartY.current = touch.clientY;
    touchStartScrollLeft.current = containerRef.current?.scrollLeft || 0;
    isHorizontalSwipe.current = false;
    setIsSwiping(true);
    setSwipeDirection(null);
  }, [enabled, containerRef]);

  const handleTouchMove = useCallback((e) => {
    if (!enabled || !isTouchDevice.current || prefersReducedMotion.current) return;
    if (!isSwiping) return;

    const touch = e.touches[0];
    const deltaX = touch.clientX - touchStartX.current;
    const deltaY = touch.clientY - touchStartY.current;
    if (!isHorizontalSwipe.current && Math.abs(deltaX) > Math.abs(deltaY) && Math.abs(deltaX) > 10) {
      isHorizontalSwipe.current = true;
      e.preventDefault();
    }

    if (isHorizontalSwipe.current) {
      e.preventDefault();
      const direction = deltaX > 0 ? 'right' : 'left';
      setSwipeDirection(direction);
      if (containerRef.current) {
        const newScrollLeft = touchStartScrollLeft.current - deltaX;
        containerRef.current.scrollLeft = newScrollLeft;
      }
    }
  }, [enabled, isSwiping, containerRef]);

  const handleTouchEnd = useCallback(() => {
    if (!enabled || !isTouchDevice.current || prefersReducedMotion.current) return;
    if (!isSwiping) return;

    setIsSwiping(false);
    
    if (isHorizontalSwipe.current && containerRef.current) {
      const container = containerRef.current;
      const currentScrollLeft = container.scrollLeft;
      const scrollWidth = container.scrollWidth - container.clientWidth;
      const cardIndex = Math.round(currentScrollLeft / cardWidth);
      const targetScrollLeft = Math.max(0, Math.min(scrollWidth, cardIndex * cardWidth));

      container.scrollTo({
        left: targetScrollLeft,
        behavior: 'smooth',
      });
    }
    
    isHorizontalSwipe.current = false;
    setSwipeDirection(null);
  }, [enabled, cardWidth, containerRef]);
  useEffect(() => {
    return () => {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
    };
  }, []);

  return {
    swipeDirection,
    isSwiping,
    handleTouchStart,
    handleTouchMove,
    handleTouchEnd,
  };
}
export function useCarouselKeyboard({ containerRef, cardWidth = 216 }) {
  const handleKeyDown = useCallback((e) => {
    if (!containerRef.current) return;
    
    const container = containerRef.current;
    const scrollWidth = container.scrollWidth - container.clientWidth;
    const currentScrollLeft = container.scrollLeft;
    const cardIndex = Math.round(currentScrollLeft / cardWidth);
    const maxIndex = Math.floor(scrollWidth / cardWidth);
    
    let targetIndex = cardIndex;
    
    switch (e.key) {
      case 'ArrowLeft':
        e.preventDefault();
        targetIndex = Math.max(0, cardIndex - 1);
        break;
      case 'ArrowRight':
        e.preventDefault();
        targetIndex = Math.min(maxIndex, cardIndex + 1);
        break;
      case 'Home':
        e.preventDefault();
        targetIndex = 0;
        break;
      case 'End':
        e.preventDefault();
        targetIndex = maxIndex;
        break;
      default:
        return;
    }
    
    const targetScrollLeft = targetIndex * cardWidth;
    container.scrollTo({
      left: targetScrollLeft,
      behavior: 'smooth',
    });
  }, [containerRef, cardWidth]);

  return { handleKeyDown };
}

export default useSwipe;