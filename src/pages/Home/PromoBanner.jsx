import React from 'react';
import './PromoBanner.css';
import star_focus from '../../assets/star_focus.png'; // Adjust the path as necessary
import { Link } from 'react-router-dom';

const PromoBanner = () => {
  return (
    <div className="promo-banner">
      <div className="promo-text">
        <h2>Your next market move starts here</h2>
        <p>Explore market data and portfolio tools in one connected workspace.</p>
      </div>

      <div className="promo-action">
        <div className="starburst-container">
          <img
            src={star_focus}
            alt="Starburst"
            className="starburst-image"
          />
          <div className="button-overlay">
            <Link to="/signup" className="register-btn">
              Create account <span aria-hidden="true">↗</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};

export default PromoBanner;
