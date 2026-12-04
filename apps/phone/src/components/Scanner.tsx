import { useEffect, useRef, useState } from "react";
import { BrowserQRCodeReader } from "@zxing/browser";
export default function Scanner({
  onScan,
  onClose,
}: {
  onScan: (value: string) => void;
  onClose: () => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let controls: any;
    let stopped = false;
    const reader = new BrowserQRCodeReader();
    reader
      .decodeFromConstraints(
        { audio: false, video: { facingMode: { ideal: "environment" } } },
        video.current!,
        (result, _error, control) => {
          if (result && !stopped) {
            stopped = true;
            control.stop();
            onScan(result.getText());
          }
        },
      )
      .then((c) => {
        controls = c;
        if (stopped) c.stop();
      })
      .catch(() => {
        if (!stopped)
          setError(
            "Camera could not open. Allow camera access for this site, scan with your phone’s camera, or enter the pairing code instead.",
          );
      });
    return () => {
      stopped = true;
      controls?.stop();
    };
  }, []);
  return (
    <div className="scanner">
      <video ref={video} autoPlay playsInline muted />
      {error && <p role="alert">{error}</p>}
      <button className="button ghost" onClick={onClose}>
        Close camera
      </button>
    </div>
  );
}
