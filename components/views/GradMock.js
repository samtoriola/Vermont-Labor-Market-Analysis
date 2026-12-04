'use client';

import { useEffect, useRef, useState } from 'react';

/**
 * GRADUATE ALIGNMENT -- MOCK 1
 * ----------------------------
 * Provisional. Built outside this app (CIP-SOC Taxonomy/mockup/grads_data.py, which
 * writes public/mock1/graduate-alignment.html) and shown here as it stands, so a
 * reader can try it before it is rebuilt in the app's own components. ?embed drops
 * the mock's tab bar, title and key insight; the dashboard supplies the first two
 * and the insight is held back for now.
 *
 * Same origin, so the frame is sized to its content rather than scrolling inside
 * the page. The mock follows prefers-color-scheme, as the dashboard does.
 */
const SRC = '/mock1/graduate-alignment.html?embed';

export default function GradMock() {
  const ref = useRef(null);
  const [h, setH] = useState(900);

  useEffect(() => {
    const frame = ref.current;
    if (!frame) return undefined;
    let ro = null;
    // Measure the body, not the document: the document is never shorter than the
    // frame, so it could grow the frame but never shrink it. Re-attached on every
    // load, because before the mock loads the frame holds a blank page whose body
    // is not the one that later changes size.
    const fit = () => {
      const doc = frame.contentDocument;
      if (!doc || !doc.body || doc.URL === 'about:blank') return;
      const size = () => setH(Math.ceil(doc.body.getBoundingClientRect().height) + 8);
      size();
      if (ro) ro.disconnect();
      if (typeof ResizeObserver !== 'undefined') {
        ro = new ResizeObserver(size);
        ro.observe(doc.body);
      }
    };
    frame.addEventListener('load', fit);
    fit();
    return () => {
      frame.removeEventListener('load', fit);
      if (ro) ro.disconnect();
    };
  }, []);

  return (
    <iframe
      ref={ref}
      src={SRC}
      title="Graduate alignment, mock 1: Vermont graduates set against the openings that ask for a credential"
      style={{ width: '100%', height: h, border: 0, display: 'block', background: 'transparent' }}
    />
  );
}
