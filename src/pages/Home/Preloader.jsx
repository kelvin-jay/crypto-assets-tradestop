import { useEffect, useRef } from 'react';
import './Preloader.css';

function Preloader() {
  const cursorRef = useRef(null);
  const positionRef = useRef({ x: -100, y: -100 });
  const targetRef = useRef({ x: -100, y: -100 });
  const frameRef = useRef(null);

  useEffect(() => {
    const cursor = cursorRef.current;
    if (!cursor) return undefined;

    const animate = () => {
      const position = positionRef.current;
      const target = targetRef.current;
      position.x += (target.x - position.x) * 0.22;
      position.y += (target.y - position.y) * 0.22;
      cursor.style.transform = `translate3d(${position.x - 30}px, ${position.y - 30}px, 0)`;

      if (Math.abs(target.x - position.x) > 0.15 || Math.abs(target.y - position.y) > 0.15) {
        frameRef.current = window.requestAnimationFrame(animate);
      } else {
        frameRef.current = null;
      }
    };

    const handlePointerMove = (event) => {
      targetRef.current = { x: event.clientX, y: event.clientY };
      cursor.classList.add('is-visible');
      if (frameRef.current === null) {
        frameRef.current = window.requestAnimationFrame(animate);
      }
    };

    const hideCursor = () => {
      cursor.classList.remove('is-visible');
      if (frameRef.current !== null) {
        window.cancelAnimationFrame(frameRef.current);
        frameRef.current = null;
      }
    };
    const handlePointerUp = (event) => {
      if (event.pointerType === 'touch') hideCursor();
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerleave', hideCursor);
    window.addEventListener('pointercancel', hideCursor);
    window.addEventListener('pointerup', handlePointerUp);

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerleave', hideCursor);
      window.removeEventListener('pointercancel', hideCursor);
      window.removeEventListener('pointerup', handlePointerUp);
      if (frameRef.current !== null) {
        window.cancelAnimationFrame(frameRef.current);
      }
    };
  }, []);

  return (
    <div ref={cursorRef} className="preloader" aria-hidden="true">
      <span className="preloader__orbit preloader__orbit--outer" />
      <span className="preloader__orbit preloader__orbit--inner" />
      <span className="preloader__pulse" />
      <span className="preloader__core" />
    </div>
  );
}

export default Preloader;
