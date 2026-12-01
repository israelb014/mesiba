import { useEffect, useRef } from 'react';

/** מחסנית של מטפלי "חזרה": הרכיב העליון ביותר (האחרון שנפתח) מקבל את הלחיצה ראשון */
const stack: { fn: () => void }[] = [];

export function handleBack(): boolean {
  const top = stack[stack.length - 1];
  if (!top) return false;
  top.fn();
  return true;
}

/** כל עוד הרכיב מוצג (ו-active), כפתור החזרה של אנדרואיד מפעיל את fn */
export function useBack(fn: () => void, active = true): void {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    if (!active) return;
    const entry = { fn: () => ref.current() };
    stack.push(entry);
    return () => {
      const i = stack.indexOf(entry);
      if (i >= 0) stack.splice(i, 1);
    };
  }, [active]);
}
