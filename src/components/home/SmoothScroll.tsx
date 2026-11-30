import { ReactLenis, useLenis, type LenisRef } from "lenis/react";
import { useEffect, useRef, type ReactNode } from "react";
import { gsap } from "gsap";
import { useMotionPreference } from "@/hooks/useMotionPreference";

export function SmoothScroll({ children }: { children: ReactNode }) {
  const ref = useRef<LenisRef>(null);
  const scrollTrigger = useRef<{ update: () => void } | null>(null);
  const { reduced, ready } = useMotionPreference();

  useLenis(() => scrollTrigger.current?.update());

  useEffect(() => {
    let active = true;
    void import("@/lib/gsap-setup").then(({ setupGSAP }) => {
      if (active) scrollTrigger.current = setupGSAP().ScrollTrigger;
    });

    const tick = (time: number) => ref.current?.lenis?.raf(time * 1000);
    if (ready && !reduced) {
      gsap.ticker.add(tick);
      gsap.ticker.lagSmoothing(0);
    }

    return () => {
      active = false;
      gsap.ticker.remove(tick);
      scrollTrigger.current = null;
    };
  }, [ready, reduced]);

  if (!ready || reduced) return <>{children}</>;

  return (
    <ReactLenis
      root
      ref={ref}
      options={{ autoRaf: false, lerp: 0.1, syncTouch: false, anchors: true }}
    >
      {children}
    </ReactLenis>
  );
}
