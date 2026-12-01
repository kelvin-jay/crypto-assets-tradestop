import React, { useEffect, useState } from 'react';
import './HeroSection.css';
import people_trust_video from '../../assets/people_trust_video.png';
import play_spin_icon from '../../assets/play_spin_icon.png';
import star_focus from '../../assets/star_focus.png'; // Replace with your star image
import AOS from 'aos';
import 'aos/dist/aos.css';

const HeroSection = () => {
  const [showVideoInline, setShowVideoInline] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);

  useEffect(() => {
    AOS.init({ duration: 900, once: true });
  }, []);

  const scrollToSection = (id) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <section className="heros-section">
      <div className="hero-top" data-aos="fade-up">
        <p className="trust-text" data-aos="fade-up" data-aos-delay="100">
          Built for a clearer trading workflow
        </p>
        <h1 className="hero-title" data-aos="fade-up" data-aos-delay="200">
          Navigate digital markets with more clarity
          <img src={star_focus} alt="" aria-hidden="true" className="rotating-star" />
        </h1>
        <p className="hero-description" data-aos="fade-up" data-aos-delay="300">
          Explore market information, educational content, and trading tools in one connected workspace.
        </p>
        <div className="hero-buttons" data-aos="zoom-in" data-aos-delay="400">
          <button type="button" className="hero-btn filled" onClick={() => scrollToSection('market-discovery')}>
            Explore live markets
          </button>
          <button
            className="hero-btn outlined"
            onClick={() => scrollToSection('tutorials')}
          >
            Tutorial videos
          </button>
          <button
            className="hero-btn outlined"
            onClick={() => setIsModalOpen(true)}
          >
            Live commentary
          </button>
        </div>
      </div>

      <div className="hero-bottom">
        <div className="hero-left" data-aos="fade-right">
          <div className="video-container" id="tutorials">
            {!showVideoInline ? (
              <>
                <img
                  src={people_trust_video}
                  alt="Market education video preview"
                  className="video-image"
                />
                <button
                  type="button"
                  className="play-button"
                  onClick={() => setShowVideoInline(true)}
                  aria-label="Play market education video"
                >
                  <img src={play_spin_icon} alt="" className="spin-round" />
                </button>
              </>
            ) : (
              <div className="video-wrapper">
                <iframe
                  src="https://www.youtube.com/embed/s4g1XFU8Gto?autoplay=1"
                  title="YouTube video player"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  allowFullScreen
                ></iframe>
              </div>
            )}
          </div>
        </div>

        <div className="hero-right" data-aos="fade-left">
          <p className="info-text" data-aos="fade-left" data-aos-delay="100">
            Follow market developments with useful context and a focused view of the tools available to you.
          </p>

          <div className="bullet-points" data-aos="fade-up" data-aos-delay="200">
            <ul>
              <li>Market discovery</li>
              <li>Portfolio visibility</li>
            </ul>
            <ul>
              <li>Account controls</li>
              <li>Educational resources</li>
            </ul>
          </div>

          <div className="stats" data-aos="fade-up" data-aos-delay="300">
            <div className="stat">
              <h2>Market data</h2>
              <p>Explore supported assets</p>
            </div>
            <div className="stat">
              <h2>One workspace</h2>
              <p>Research and account tools</p>
            </div>
          </div>
        </div>
      </div>

      {/* Modal Video Popup */}
      {isModalOpen && (
        <div className="video-modal" onClick={() => setIsModalOpen(false)}>
          <div className="video-modal-content" onClick={(e) => e.stopPropagation()}>
            <iframe
              src="https://www.youtube.com/embed/s4g1XFU8Gto?autoplay=1"
              title="YouTube video player"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
            ></iframe>
          </div>
        </div>
      )}
    </section>
  );
};

export default HeroSection;
