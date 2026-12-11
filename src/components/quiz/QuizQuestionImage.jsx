import React, { useEffect, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../../services/firebase';
import { ZoomIn, X, Image as ImageIcon } from 'lucide-react';

// In-memory cache of resolved `quizimg://<docId>` data URLs so switching tabs/views is instant
const imageDataCache = new Map();

/**
 * Browser-side image resize + compression so uploaded quiz images fit Spark Firestore safely (< 200 KB).
 */
export async function compressImageFileToDataUrl(
  file,
  { maxWidth = 960, maxHeight = 720, initialQuality = 0.8 } = {}
) {
  if (!file || !String(file.type || '').startsWith('image/')) {
    throw new Error('Please choose an image file (PNG, JPG, WebP, or GIF).');
  }
  if (String(file.type).toLowerCase().includes('svg')) {
    throw new Error('SVG files are disabled for security reasons. Please upload PNG, JPG, or WebP.');
  }

  const rawDataUrl = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Could not decode the selected image.'));
    el.src = rawDataUrl;
  });

  const scale = Math.min(1, maxWidth / Math.max(1, img.width), maxHeight / Math.max(1, img.height));
  const w = Math.max(1, Math.round(img.width * scale));
  const h = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0, w, h);

  let out = canvas.toDataURL('image/webp', initialQuality);
  if (!out.startsWith('data:image/webp')) {
    out = canvas.toDataURL('image/jpeg', initialQuality);
  }
  if (out.length > 240000) {
    out = canvas.toDataURL('image/webp', 0.62);
    if (!out.startsWith('data:image/webp') || out.length > 240000) {
      out = canvas.toDataURL('image/jpeg', 0.62);
    }
  }
  if (out.length > 250000) {
    throw new Error('Image is still larger than 250 KB after compression. Choose a simpler or smaller image.');
  }
  return out;
}

/**
 * Renders either an external https:// image URL or an uploaded `quizimg://<id>` Spark doc image,
 * with optional tap-to-zoom lightbox preview and error fallback.
 */
const QuizQuestionImage = ({
  imageUrl,
  alt = 'Question reference graphic',
  maxHeight = '220px',
  allowZoom = true
}) => {
  const [resolvedSrc, setResolvedSrc] = useState('');
  const [loadFailed, setLoadFailed] = useState(false);
  const [zoomed, setZoomed] = useState(false);

  useEffect(() => {
    let active = true;
    setLoadFailed(false);

    if (!imageUrl) {
      setResolvedSrc('');
      return undefined;
    }

    if (imageUrl.startsWith('quizimg://')) {
      const imageId = imageUrl.slice('quizimg://'.length);
      if (imageDataCache.has(imageId)) {
        setResolvedSrc(imageDataCache.get(imageId));
        return undefined;
      }
      setResolvedSrc('');
      getDoc(doc(db, 'quizImages', imageId))
        .then((snap) => {
          if (!active) return;
          const url = snap.exists() ? snap.data()?.dataUrl : '';
          if (url) {
            imageDataCache.set(imageId, url);
            setResolvedSrc(url);
          } else {
            setLoadFailed(true);
          }
        })
        .catch(() => {
          if (active) setLoadFailed(true);
        });
      return () => { active = false; };
    }

    setResolvedSrc(imageUrl);
    return undefined;
  }, [imageUrl]);

  if (!imageUrl) return null;

  if (loadFailed) {
    return (
      <div
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '0.45rem',
          padding: '0.55rem 0.85rem',
          borderRadius: '10px',
          background: 'var(--surface-2)',
          border: '1px solid var(--border)',
          color: 'var(--text-muted)',
          fontSize: '0.82rem'
        }}
      >
        <ImageIcon size={15} /> Image unavailable
      </div>
    );
  }

  if (!resolvedSrc) {
    return (
      <div
        style={{
          height: typeof maxHeight === 'string' ? maxHeight : `${maxHeight}px`,
          maxHeight: '140px',
          borderRadius: '12px',
          background: 'var(--surface-2)',
          border: '1px solid var(--border)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: 'var(--text-muted)',
          fontSize: '0.82rem'
        }}
      >
        Loading image...
      </div>
    );
  }

  return (
    <>
      <div
        style={{
          position: 'relative',
          display: 'inline-flex',
          justifyContent: 'center',
          alignItems: 'center',
          maxWidth: '100%',
          borderRadius: '12px',
          overflow: 'hidden',
          border: '1px solid var(--border)',
          background: 'var(--surface-2)'
        }}
      >
        <img
          src={resolvedSrc}
          alt={alt}
          onError={() => setLoadFailed(true)}
          onClick={() => allowZoom && setZoomed(true)}
          style={{
            display: 'block',
            maxWidth: '100%',
            maxHeight,
            width: 'auto',
            height: 'auto',
            objectFit: 'contain',
            cursor: allowZoom ? 'zoom-in' : 'default'
          }}
        />
        {allowZoom && (
          <button
            type="button"
            onClick={() => setZoomed(true)}
            aria-label="Enlarge question image"
            style={{
              position: 'absolute',
              right: '0.45rem',
              bottom: '0.45rem',
              padding: '0.28rem 0.45rem',
              borderRadius: '8px',
              background: 'rgba(15, 23, 42, 0.72)',
              color: '#ffffff',
              border: '1px solid rgba(255,255,255,0.2)',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.25rem',
              fontSize: '0.72rem',
              cursor: 'pointer'
            }}
          >
            <ZoomIn size={13} /> Zoom
          </button>
        )}
      </div>

      {zoomed && (
        <div
          onClick={() => setZoomed(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Enlarged question image"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 10000,
            background: 'rgba(2, 6, 23, 0.86)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1.25rem',
            cursor: 'zoom-out'
          }}
        >
          <button
            type="button"
            onClick={() => setZoomed(false)}
            aria-label="Close enlarged image"
            style={{
              position: 'fixed',
              top: '1rem',
              right: '1rem',
              padding: '0.5rem',
              borderRadius: '999px',
              background: 'rgba(15, 23, 42, 0.9)',
              color: '#fff',
              border: '1px solid rgba(255,255,255,0.25)',
              cursor: 'pointer',
              display: 'inline-flex'
            }}
          >
            <X size={20} />
          </button>
          <img
            src={resolvedSrc}
            alt={alt}
            onClick={(e) => e.stopPropagation()}
            style={{
              maxWidth: '94vw',
              maxHeight: '88vh',
              objectFit: 'contain',
              borderRadius: '12px',
              boxShadow: '0 20px 60px rgba(0,0,0,0.5)'
            }}
          />
        </div>
      )}
    </>
  );
};

export default QuizQuestionImage;
