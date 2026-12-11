import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { resolveRouteSeoMeta, buildRouteJsonLd } from '../seo/routeMeta';

/**
 * RouteSEO syncs document.title, canonical URL, robots directives, description/OG tags,
 * structured JSON-LD per route, and SPA Google Analytics 4 page_view events cleanly.
 */
export default function RouteSEO() {
  const location = useLocation();
  const initialTrackedRef = useRef(false);

  useEffect(() => {
    const pathname = location.pathname;
    const meta = resolveRouteSeoMeta(pathname);
    const robotsValue = meta.isNoIndex
      ? 'noindex, nofollow'
      : 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1';

    ['robots', 'googlebot'].forEach((name) => {
      let tag = document.querySelector(`meta[name="${name}"]`);
      if (!tag) {
        tag = document.createElement('meta');
        tag.name = name;
        document.head.appendChild(tag);
      }
      tag.setAttribute('content', robotsValue);
    });

    if (meta.title) {
      document.title = meta.title;
      const metaTitleTag = document.querySelector('meta[name="title"]');
      if (metaTitleTag) metaTitleTag.setAttribute('content', meta.title);

      const ogTitle = document.querySelector('meta[property="og:title"]');
      if (ogTitle) ogTitle.setAttribute('content', meta.title);

      const twTitle = document.querySelector('meta[name="twitter:title"]');
      if (twTitle) twTitle.setAttribute('content', meta.title);
    }

    if (meta.description) {
      let descTag = document.querySelector('meta[name="description"]');
      if (!descTag) {
        descTag = document.createElement('meta');
        descTag.name = 'description';
        document.head.appendChild(descTag);
      }
      descTag.setAttribute('content', meta.description);

      const ogDesc = document.querySelector('meta[property="og:description"]');
      if (ogDesc) ogDesc.setAttribute('content', meta.description);

      const twDesc = document.querySelector('meta[name="twitter:description"]');
      if (twDesc) twDesc.setAttribute('content', meta.description);
    }

    let canonicalTag = document.querySelector('link[rel="canonical"]');
    if (!canonicalTag) {
      canonicalTag = document.createElement('link');
      canonicalTag.rel = 'canonical';
      document.head.appendChild(canonicalTag);
    }
    canonicalTag.setAttribute('href', meta.canonical);

    const ogUrl = document.querySelector('meta[property="og:url"]');
    if (ogUrl) ogUrl.setAttribute('content', meta.canonical);

    const twUrl = document.querySelector('meta[name="twitter:url"]');
    if (twUrl) twUrl.setAttribute('content', meta.canonical);

    // Sync route-scoped Schema.org JSON-LD cleanly
    if (!meta.isNoIndex) {
      let ldTag = document.getElementById('omni-route-jsonld');
      if (!ldTag) {
        ldTag = document.createElement('script');
        ldTag.id = 'omni-route-jsonld';
        ldTag.type = 'application/ld+json';
        document.head.appendChild(ldTag);
      }
      ldTag.textContent = JSON.stringify(buildRouteJsonLd(pathname, meta));
    }

    // Track SPA route views via Google Analytics 4 if enabled & DNT is not asserted
    const dnt = typeof navigator !== 'undefined' && (navigator.doNotTrack === '1' || window.doNotTrack === '1');
    if (!dnt && typeof window.gtag === 'function') {
      if (!initialTrackedRef.current) {
        initialTrackedRef.current = true;
      }
      window.gtag('event', 'page_view', {
        page_path: pathname + (location.search || ''),
        page_title: meta.title || document.title,
        page_location: meta.canonical
      });
    }
  }, [location.pathname, location.search]);

  return null;
}
