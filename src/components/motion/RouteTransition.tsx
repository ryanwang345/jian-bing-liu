"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";

/**
 * Animates only on subsequent client-side route transitions, keeping initial SSR
 * paint at `opacity: 1` so first contentful & largest contentful paints never stall.
 */
export function RouteTransition({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const prevPathRef = useRef(pathname);
  const [animateTransition, setAnimateTransition] = useState(false);

  useEffect(() => {
    if (prevPathRef.current !== pathname) {
      prevPathRef.current = pathname;
      setAnimateTransition(true);
    }
  }, [pathname]);

  return (
    <div
      key={animateTransition ? pathname : "initial"}
      className={animateTransition ? "animate-route-enter" : undefined}
    >
      {children}
    </div>
  );
}
