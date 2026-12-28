"use client";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { DecodeHintType as HintType } from "@zxing/library";
import { ScanLine, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { imeiChecksumOk, imeiProblem } from "@/lib/shared/imei";

// Fields of the Register device form that can be filled from the camera (IMEI 1/2, Serial).

function ScanButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <Button type="button" variant="outline" size="icon" className="shrink-0" title={`Scan ${label}`} aria-label={`Scan ${label}`} onClick={onClick}>
      <ScanLine />
    </Button>
  );
}

// IMEI input with a Scan button and a typo check. A wrong IMEI can't be corrected after it is saved
// (the IMEI registry refuses changes), so the form won't submit while the check fails.
export function ImeiField({ id, label, value, other, onChange }: {
  id: string; label: string; value: string; other: string; onChange: (v: string) => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const [touched, setTouched] = useState(false);
  const [scanning, setScanning] = useState(false);
  const problem = imeiProblem(value) ?? (value && value === other ? "IMEI 1 and IMEI 2 can't be the same." : null);

  useEffect(() => { ref.current?.setCustomValidity(problem ?? ""); }, [problem]);

  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <div className="flex gap-2">
        <Input ref={ref} id={id} name={id} inputMode="numeric" autoComplete="off" placeholder="15 digits" value={value}
          onChange={(e) => onChange(e.target.value.replace(/\D/g, ""))} onBlur={() => setTouched(true)} />
        <ScanButton label={label} onClick={() => setScanning(true)} />
      </div>
      {problem && (touched || value.length >= 15) && <p className="text-xs text-red-600">{problem}</p>}
      {scanning && (
        <BarcodeScanner kind={IMEI_SCAN} ignore={other} onClose={() => setScanning(false)}
          onResult={(imei) => { onChange(imei); setTouched(true); setScanning(false); }} />
      )}
    </div>
  );
}

// Serial number input with a Scan button (box label QR code or barcode). Typing still works as before.
export function SerialField({ id = "serial_number" }: { id?: string }) {
  const [value, setValue] = useState("");
  const [scanning, setScanning] = useState(false);
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>Serial</Label>
      <div className="flex gap-2">
        <Input id={id} name={id} autoComplete="off" value={value} onChange={(e) => setValue(e.target.value)} />
        <ScanButton label="Serial" onClick={() => setScanning(true)} />
      </div>
      {scanning && (
        <BarcodeScanner kind={SERIAL_SCAN} ignore="" onClose={() => setScanning(false)}
          onResult={(serial) => { setValue(serial); setScanning(false); }} />
      )}
    </div>
  );
}

// ─── What each scan looks for ───

type ScanKind = {
  title: string;
  tip: React.ReactNode;
  native: string[];          // BarcodeDetector format names
  zxing: ("CODE_128" | "CODE_39" | "QR_CODE")[];
  parse: (text: string) => string | null;
};

// The barcode carries the 15-digit IMEI, on some labels followed by the 2-digit software version.
function imeiFromBarcode(text: string): string | null {
  const digits = text.replace(/\D/g, "");
  if (digits.length !== 15 && digits.length !== 17) return null;
  const imei = digits.slice(0, 15);
  return imeiChecksumOk(imei) ? imei : null;
}

// A box label also carries IMEI, EAN and sometimes SIM barcodes; skip those and keep the serial.
// A QR code may hold several fields ("IMEI1:…;SN:…"): take the S/N part.
function serialFromBarcode(text: string): string | null {
  const t = text.trim();
  const field = t.match(/(?:S\/?N|SERIAL(?:\s*NO\.?|\s*NUMBER)?)\s*[:=#]?\s*([A-Z0-9][A-Z0-9-]{4,29})/i);
  const v = (field ? field[1] : t).toUpperCase();
  if (!/^[A-Z0-9-]{5,30}$/.test(v)) return null;
  if (imeiFromBarcode(v)) return null;        // an IMEI
  if (/^\d{8}$|^\d{12,14}$/.test(v)) return null; // EAN / UPC product code
  if (/^\d{18,}$/.test(v)) return null;           // SIM ICCID / EID
  return v;
}

const IMEI_SCAN: ScanKind = {
  title: "Scan IMEI",
  tip: <>Hold the IMEI barcode (phone box or <b>*#06#</b> screen) close, so it fills most of the frame along the red line.
    Cover the other IMEI barcode if both are visible. A phone&apos;s back camera reads best; laptop cameras need the
    barcode very close and steady.</>,
  native: ["code_128"],
  zxing: ["CODE_128"],
  parse: imeiFromBarcode,
};

const SERIAL_SCAN: ScanKind = {
  title: "Scan serial number",
  tip: <>Point the camera at the <b>S/N</b> barcode or QR code on the phone box label. Cover the IMEI barcodes if they
    are next to it. Check the number before saving.</>,
  native: ["code_128", "code_39", "qr_code"],
  zxing: ["CODE_128", "CODE_39", "QR_CODE"],
  parse: serialFromBarcode,
};

// ─── Camera + barcode reading ───

function cameraError(e: unknown): string {
  const name = (e as { name?: string })?.name;
  if (name === "NotAllowedError") return "Camera access was blocked. Click the icon at the left of the address bar → Camera → Allow, then reload the page.";
  if (name === "NotReadableError") return "The camera is busy in another app or tab (FaceTime, Zoom, another MoneyMobile tab). Close it and try again.";
  return "No camera is available here. Open MoneyMobile on a phone and scan there, or type it in.";
}

// Ask for HD: at the default 640x480 a barcode is too few pixels wide to read.
const CAMERA: MediaStreamConstraints = { video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } } };

type Scan = { stop: () => void };
type NativeDetector = { detect: (src: HTMLVideoElement) => Promise<{ rawValue: string }[]> };
type NativeDetectorClass = { new (opts: { formats: string[] }): NativeDetector; getSupportedFormats: () => Promise<string[]> };

// Chrome on Mac and Android has a built-in barcode reader (the system's own, as used by the camera app).
// It reads small or slightly blurry barcodes on a phone screen far better than a JavaScript reader.
// Returns null where it isn't available, so the caller falls back to ZXing.
async function startNativeScan(video: HTMLVideoElement, wanted: string[], onText: (t: string) => void, isCancelled: () => boolean): Promise<Scan | null> {
  const BD = (window as unknown as { BarcodeDetector?: NativeDetectorClass }).BarcodeDetector;
  if (!BD) return null;
  let formats: string[];
  try { formats = (await BD.getSupportedFormats()).filter((f) => wanted.includes(f)); } catch { return null; }
  if (!formats.includes(wanted[0])) return null; // the main format must be supported, else use ZXing
  const detector = new BD({ formats });
  const stream = await navigator.mediaDevices.getUserMedia(CAMERA);
  let timer = 0;
  let stopped = false;
  const stop = () => {
    stopped = true;
    window.clearTimeout(timer);
    stream.getTracks().forEach((t) => t.stop());
    if (video.srcObject === stream) video.srcObject = null;
  };
  if (isCancelled()) { stop(); return { stop }; }
  video.srcObject = stream;
  await video.play().catch(() => undefined);
  const tick = async () => {
    if (stopped) return;
    try { (await detector.detect(video)).forEach((b) => onText(b.rawValue)); } catch { /* frame not ready yet */ }
    if (!stopped) timer = window.setTimeout(tick, 150);
  };
  tick();
  return { stop };
}

// Fallback for other browsers (Windows Chrome, Firefox, Safari).
async function startZxingScan(video: HTMLVideoElement, wanted: ScanKind["zxing"], onText: (t: string) => void, isCancelled: () => boolean): Promise<Scan> {
  const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }] = await Promise.all([
    import("@zxing/browser"), import("@zxing/library"),
  ]);
  if (isCancelled()) return { stop: () => undefined };
  // Looking only for the formats this field uses reads them faster and more reliably.
  // (No TRY_HARDER: in @zxing/browser 0.2.1 it rotates the frame, which throws and stops the camera.)
  const hints = new Map<HintType, unknown>([[DecodeHintType.POSSIBLE_FORMATS, wanted.map((f) => BarcodeFormat[f])]]);
  const reader = new BrowserMultiFormatReader(hints, { delayBetweenScanAttempts: 150 });
  return reader.decodeFromConstraints(CAMERA, video, (result) => { if (result) onText(result.getText()); });
}

function BarcodeScanner({ kind, ignore, onResult, onClose }: { kind: ScanKind; ignore: string; onResult: (value: string) => void; onClose: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const done = useRef<(value: string) => void>(onResult);
  done.current = onResult;
  const [error, setError] = useState<string | null>(null);
  const [live, setLive] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let found = false;
    let controls: Scan | undefined;
    const accept = (text: string) => {
      const value = kind.parse(text);
      if (found || !value || value === ignore) return;
      found = true;
      controls?.stop();
      done.current(value);
    };
    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error("no camera");
        const video = videoRef.current;
        if (!video) return;
        controls = (await startNativeScan(video, kind.native, accept, () => cancelled))
          ?? (await startZxingScan(video, kind.zxing, accept, () => cancelled));
        if (cancelled || found) controls.stop();
      } catch (e) {
        if (!cancelled) setError(cameraError(e));
      }
    })();
    return () => { cancelled = true; controls?.stop(); };
  }, [kind, ignore]);

  // Portal to <body>: glass cards use backdrop-filter, which would trap a fixed overlay inside the card.
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" role="dialog" aria-modal="true" aria-label={kind.title}>
      <div className="w-full max-w-md rounded-2xl bg-white p-4 shadow-xl">
        <div className="mb-3 flex items-center justify-between">
          <p className="font-semibold">{kind.title}</p>
          <button type="button" onClick={onClose} className="text-muted-foreground hover:text-foreground" aria-label="Close"><X className="h-5 w-5" /></button>
        </div>
        {error ? (
          <p className="rounded-lg bg-red-50 px-3 py-2.5 text-sm text-red-700">{error}</p>
        ) : (
          <>
            <div className="relative overflow-hidden rounded-xl bg-black">
              <video ref={videoRef} className="aspect-[4/3] w-full object-cover" muted playsInline onPlaying={() => setLive(true)} />
              {!live && (
                <p className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-white/90">
                  Starting the camera… If the browser asks, choose Allow. Still black? Click the icon at the left of the
                  address bar → Camera → Allow, and close other apps using the camera.
                </p>
              )}
              <div className="pointer-events-none absolute inset-x-6 top-1/2 h-0.5 -translate-y-1/2 bg-red-500/80" />
            </div>
            <p className="mt-3 text-sm text-muted-foreground">{kind.tip}</p>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}
