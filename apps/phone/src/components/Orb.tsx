import { useEffect, useRef } from "react";
import { useStore } from "../store";
import { useReducedMotion } from "framer-motion";
export const audioLevel = { current: 0 };

export default function Orb({
  preview = false,
  small = false,
}: {
  preview?: boolean;
  small?: boolean;
}) {
  const state = useStore((s) => s.orb);
  const video = useRef<HTMLVideoElement>(null);
  const shell = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  useEffect(() => {
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => {
      if (media.matches) video.current?.pause();
      else void video.current?.play().catch(() => {});
    };
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  useEffect(() => {
    if (small || preview || state !== "listening" || reduced) {
      shell.current?.style.setProperty("--voice-level", "0");
      return;
    }
    let frame: number;
    const animate = () => {
      if (shell.current) {
        const amplitude = audioLevel.current;
        shell.current.style.setProperty("--voice-level", String(amplitude));
      }
      frame = requestAnimationFrame(animate);
    };
    frame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frame);
  }, [small, preview, state, reduced]);
  return (
    <div
      ref={shell}
      className={`aira-orb ${small ? "aira-orb-small" : ""} ${preview ? "aira-orb-preview" : `aira-orb-${state}`}`}
      aria-hidden="true"
    >
      {small ? (
        <img src="/media/aira-orb-poster.webp" alt="" />
      ) : (
        <video
          ref={video}
          autoPlay
          muted
          loop
          playsInline
          preload="auto"
          poster="/media/aira-orb-poster.webp"
          src="/media/aira-orb.mp4"
        />
      )}
    </div>
  );
}
