import React, { useEffect } from 'react';
import './Hero.css';
import trade from '../../assets/trade.jpg';
import AOS from 'aos';
import 'aos/dist/aos.css';
// Import icons
import {
  FaMoneyCheckAlt,
  FaChartLine,
  FaHeadset,
  FaBolt,
  FaExchangeAlt,
  FaServer,
} from 'react-icons/fa';

const Hero = () => {
  useEffect(() => {
    AOS.init({ duration: 900, once: true });
  }, []);

  return (
    <div className="hero-container">
      <div className="sub-container" data-aos="fade-down">
        <h2>Thrive in the gold, oil, indices,and</h2>
        <h2>crypto markets</h2>
        <p>Trading conditions can make or break a strategy, that's why you need the best.</p>
      </div>
      <div className="main-container">
        <div className="left-columns" data-aos="fade-right">
          <div className="content-container" data-aos="fade-up" data-aos-delay="100">
            <span>
              <FaMoneyCheckAlt style={{ marginRight: 8 }} />
              withdrawals
            </span>
            <h2>Instant withdrawals</h2>
            <p>Get your deposits and withdrawals approved the moment you click the button.1</p>
          </div>
          <div className="content-container" data-aos="fade-up" data-aos-delay="200">
            <span>
              <FaChartLine style={{ marginRight: 8 }} />
              Spreads
            </span>
            <h2>The best spreads2 on gold</h2>
            <p>Trade with the tightest and most stable spreads in the market.</p>
          </div>
          <div className="content-container" data-aos="fade-up" data-aos-delay="300">
            <span>
              <FaHeadset style={{ marginRight: 8 }} />
              Support
            </span>
            <h2>24/7 live support</h2>
            <p>
              Get answers in minutes. Contact our support team 24/7 by phone, email, or live chat.
            </p>
          </div>
        </div>
        <div className="image1-container" data-aos="zoom-in">
          <img src={trade} alt="Trading" />
        </div>
        <div className="right-columns" data-aos="fade-left">
          <div className="content-container" data-aos="fade-up" data-aos-delay="100">
            <span>
              <FaBolt style={{ marginRight: 8 }} />
              Execution speed
            </span>
            <h2>Ultra-fast execution</h2>
            <p>Execute your orders in milliseconds no matter how big they are.</p>
          </div>
          <div className="content-container" data-aos="fade-up" data-aos-delay="200">
            <span>
              <FaExchangeAlt style={{ marginRight: 8 }} />
              Swaps
            </span>
            <h2>No overnight fees</h2>
            <p>Hold your leveraged positions for as long as you like, swap-free. T&C apply.</p>
          </div>
          <div className="content-container" data-aos="fade-up" data-aos-delay="300">
            <span>
              <FaServer style={{ marginRight: 8 }} />
              Platform
            </span>
            <h2>Reliable platforms</h2>
            <p>
              Experience the ultimate in stability and execution speed, no matter the size of your
              order.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Hero;
