'use client';
import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

/** A QR code for a public link (for example the verification page of a certificate), drawn in the browser. */
export function QrCode({ value, size = 160 }: { value: string; size?: number }) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    let alive = true;
    QRCode.toDataURL(value, { width: size, margin: 1 }).then((u) => alive && setSrc(u)).catch(() => alive && setSrc(''));
    return () => { alive = false; };
  }, [value, size]);
  if (!src) return null;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} width={size} height={size} alt={`QR code for ${value}`} className="rounded bg-white p-1" />;
}
