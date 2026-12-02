import React, { useContext, useState, useEffect } from 'react';
import './Navbar.css';
import logoMark from '../../assets/logo-mark.svg';
import { CoinContext } from '../../context/coinContext';
import { Link, NavLink } from 'react-router-dom';
import TradingViewTickerTape from '../TradingViewTickerTape';

function Navbar() {
  const { setCurrency } = useContext(CoinContext);
  const [showMenu, setShowMenu] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  const currencyHandler = (event) => {
    const currency = event.target.value;
    const symbols = {
      usd: '$',
      eur: '€',
      inr: '₹',
      ngn: '₦',
      gbp: '£',
      jpy: '¥',
      aud: 'A$',
      cad: 'C$',
      chf: 'CHF',
      cny: '¥',
      sek: 'kr',
      nzd: 'NZ$',
      sgd: 'S$',
      hkd: 'HK$',
      mxn: '$',
      brl: 'R$',
      try: '₺',
      zar: 'R',
      rub: '₽',
      pln: 'zł',
      dkk: 'kr',
      nok: 'kr',
    };
    setCurrency({ name: currency, symbol: symbols[currency] || '$' });
  };

  const toggleMenu = () => setShowMenu((isOpen) => !isOpen);
  const closeMenu = () => setShowMenu(false);

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 30);
    };
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setShowMenu(false);
    };
    window.addEventListener('scroll', handleScroll);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  return (
    <header className="sticky-navbar">
      <div className="ticker-wrapper">
        <TradingViewTickerTape />
      </div>
      <nav className={`navbar ${scrolled ? 'scrolled' : ''}`}>
        <Link to="/" className="logo-link" aria-label="Go to home">
          <img src={logoMark} alt="Crypto Assets Tradestop" className="logo-mark" />
          <div className="brand-copy">
            <span className="brand-name">Crypto Assets Tradestop</span>
            <span className="brand-slogan">Markets · Insight · Control</span>
          </div>
        </Link>

        <button
          type="button"
          className={`hamburger ${showMenu ? 'open' : ''}`}
          onClick={toggleMenu}
          aria-label={showMenu ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={showMenu}
          aria-controls="primary-navigation"
        >
          <span></span>
          <span></span>
          <span></span>
        </button>

        <ul id="primary-navigation" className={`nav-menu ${showMenu ? 'active' : ''}`}>
          <li>
            <NavLink to="/" end onClick={closeMenu}>Home</NavLink>
          </li>
          <li>
            <NavLink to="/Trading" onClick={closeMenu}>Trading</NavLink>
          </li>
          <li>
            <NavLink to="/Market" onClick={closeMenu}>Market</NavLink>
          </li>
          <li>
            <NavLink to="/copy-trading" onClick={closeMenu}>Copy Trading</NavLink>
          </li>
          <li>
            <NavLink to="/Features" onClick={closeMenu}>Features</NavLink>
          </li>
          <li>
            <NavLink to="/Pricing" onClick={closeMenu}>Pricing</NavLink>
          </li>
          <li>
            <NavLink to="/Company" onClick={closeMenu}>Company</NavLink>
          </li>

          <li className="nav-actions">
            <div className="nav-right">
              <select defaultValue="usd" onChange={currencyHandler} aria-label="Select display currency">
                <option value="usd">USD</option>
                <option value="eur">EUR</option>
                <option value="inr">INR</option>
                <option value="ngn">NGN</option>
              </select>
              <Link to="/login" className="login-btn" onClick={closeMenu}>
                Log in
              </Link>
              <Link to="/signup" className="signup-btn" onClick={closeMenu}>
                Get started <span aria-hidden="true">↗</span>
              </Link>
            </div>
          </li>
        </ul>
      </nav>
    </header>
  );
}

export default Navbar;
