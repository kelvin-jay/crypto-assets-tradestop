import { useState, useEffect, useRef } from 'react';
import { FiTrendingUp, FiX } from 'react-icons/fi';
import './EarnPopUp.css';

const users = [
  { name: 'Mia', location: 'Luxemburg', earnings: 2000 },
  { name: 'John', location: 'New York', earnings: 1500 },
  { name: 'Emily', location: 'London', earnings: 3000 },
  { name: 'Marvis', location: 'Los Angeles', earnings: 5000 },
  { name: 'David', location: 'Paris', earnings: 2500 },
  { name: 'Bryan', location: 'Berlin', earnings: 2500 },
  { name: 'Sarah', location: 'Tokyo', earnings: 4000 },
  { name: 'Alex', location: 'Sydney', earnings: 3500 },
  { name: 'Desiny', location: 'South Africa', earnings: 10000 },
  { name: 'Broussard', location: 'Canada', earnings: 8000 },
  
  // Add more users here...
];

function EarnPopUp() {
  const [currentUserIndex, setCurrentUserIndex] = useState(0);
  const [showPopup, setShowPopup] = useState(true);
  const [animateOut, setAnimateOut] = useState(false);
  const [paused, setPaused] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const intervalRef = useRef();
  const transitionTimeoutRef = useRef();
  const resumeTimeoutRef = useRef();
  const swipeStartRef = useRef(null);

  useEffect(() => {
    if (paused || dismissed) return undefined;

    intervalRef.current = setInterval(() => {
      setAnimateOut(true);
      transitionTimeoutRef.current = setTimeout(() => {
        setAnimateOut(false);
        if (currentUserIndex === users.length - 1) {
          setShowPopup(false);
          setPaused(true);
          resumeTimeoutRef.current = setTimeout(() => {
            setCurrentUserIndex(0);
            setShowPopup(true);
            setPaused(false);
          }, 30 * 60 * 1000); // 30 minutes
        } else {
          setCurrentUserIndex((prev) => prev + 1);
        }
      }, 800); // Animation out duration
    }, 5000);

    return () => {
      clearInterval(intervalRef.current);
      clearTimeout(transitionTimeoutRef.current);
    };
  }, [currentUserIndex, dismissed, paused]);

  useEffect(() => () => clearTimeout(resumeTimeoutRef.current), []);

  const currentUser = users[currentUserIndex];
  const dismissPopup = () => {
    clearInterval(intervalRef.current);
    clearTimeout(transitionTimeoutRef.current);
    clearTimeout(resumeTimeoutRef.current);
    setDismissed(true);
    setPaused(true);
    setShowPopup(false);
  };

  const handlePointerDown = (event) => {
    if (event.pointerType === 'mouse') return;
    swipeStartRef.current = { x: event.clientX, y: event.clientY };
  };

  const handlePointerUp = (event) => {
    if (!swipeStartRef.current) return;
    const deltaX = event.clientX - swipeStartRef.current.x;
    const deltaY = event.clientY - swipeStartRef.current.y;
    swipeStartRef.current = null;
    if (Math.abs(deltaX) > 60 && Math.abs(deltaX) > Math.abs(deltaY) * 1.2) {
      dismissPopup();
    }
  };

  return (
    <>
      {showPopup && currentUser && !dismissed && (
        <div
          className={`earn-popup-modern ${animateOut ? 'animate-out' : 'animate-in'}`}
          onPointerDown={handlePointerDown}
          onPointerUp={handlePointerUp}
          onPointerCancel={() => { swipeStartRef.current = null; }}
          onKeyDown={(event) => {
            if (event.key === 'Escape') dismissPopup();
          }}
          role="group"
          aria-label="Recent earnings notification. Swipe to dismiss."
        >
          <button
            className="earn-popup-dismiss"
            type="button"
            onClick={dismissPopup}
            aria-label="Dismiss earnings notification"
          >
            <FiX aria-hidden="true" />
          </button>
          <div className="earn-popup-icon" aria-hidden="true">
            <FiTrendingUp />
          </div>
          <div className="earn-popup-content">
            <div className="earn-popup-title">Recent Earnings</div>
            <div className="earn-popup-message">
              <b>{currentUser.name}</b> from <b>{currentUser.location}</b> just earned <span className="earn-popup-amount">${currentUser.earnings.toLocaleString()}</span>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export default EarnPopUp;