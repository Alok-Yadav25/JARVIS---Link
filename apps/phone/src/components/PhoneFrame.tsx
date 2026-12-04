import type { ReactNode } from "react";
import { Signal, Wifi, BatteryFull } from "lucide-react";
export function PhoneFrame({
  children,
  screen = "home",
  className = "",
}: {
  children: ReactNode;
  screen?: string;
  className?: string;
}) {
  return (
    <div className={`phone-frame ${className}`}>
      <div className={`phone-display phone-screen-${screen}`}>
        <div className="phone-wallpaper" aria-hidden="true" />
        <div className="phone-grain" aria-hidden="true" />
        <div className="phone-status-bar" aria-hidden="true">
          <span>9:41</span>
          <i className="dynamic-island">
            <b />
          </i>
          <div>
            <Signal />
            <Wifi />
            <BatteryFull />
          </div>
        </div>
        {children}
      </div>
    </div>
  );
}
export function RoobiniumMark() {
  return (
    <svg viewBox="0 0 40 40" fill="none" aria-hidden="true">
      <circle cx="20" cy="20" r="19" fill="#060606" />
      <circle cx="20" cy="20" r="17.3" stroke="#faf7f2" strokeWidth="1.6" />
      <path
        d="M15 35V15.7a6.5 6.5 0 0 1 6.5-6.5H32M20.1 35V17.5c0-1.3.9-2.2 2.2-2.2h12M9.8 30V15.1a11.5 11.5 0 0 1 11.5-11.5"
        stroke="#faf7f2"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
