import React, { useContext, useEffect, useState } from 'react';
import './Home.css';
import Navbar from '../../components/Navbar/Navbar'
import { CoinContext } from '../../context/coinContext';
import { Link } from 'react-router-dom';
import { FiArrowDown, FiArrowUpRight, FiSearch } from 'react-icons/fi';
import Testimonies from './Testimonies';
import "react-responsive-carousel/lib/styles/carousel.min.css";
import Preloader from './Preloader';
import Tradewithus from './Tradewithus';
import Hero from './Hero';
import HeroReview from './HeroReview';
import CryptoAsset from './CryptoAsset';
import { Line } from 'react-chartjs-2';
import { Chart as ChartJS, CategoryScale, LinearScale, PointElement, LineElement, Title, Tooltip, Legend } from 'chart.js';
import GlobalTrade from './GlobalTrade';
import Cards from './Cards';
import PromoBanner from './PromoBanner';
import HeroSection from './HeroSection';

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend
);

function Home() {
  const { allCoin, currency } = useContext(CoinContext);
  const [displayCoin, setDisplayCoin] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCoin, setSelectedCoin] = useState(null);
  const [coinData, setCoinData] = useState({});

  const handleCoinClick = (coin) => {
    setSelectedCoin(coin);
    fetchCoinData(coin.id, coin.name);
  };

  const handleCoinChange = (e) => {
    const selectedCoinName = e.target.value;
    const selectedCoin = allCoin.find((coin) => coin.name === selectedCoinName);
    if (selectedCoin) {
      handleCoinClick(selectedCoin);
    }
  };

  const fetchCoinData = async (id, name) => {
    try {
      const response = await fetch(`https://api.coingecko.com/api/v3/coins/${id}/market_chart?vs_currency=usd&days=30`);
      const data = await response.json();
      setCoinData({
        labels: data.prices.map((price) => new Date(price[0]).toLocaleDateString()),
        datasets: [{
          label: name,
          data: data.prices.map((price) => price[1]),
          borderColor: 'rgb(75, 192, 192)',
          tension: 0.1
        }]
      });
    } catch (error) {
      console.error('Error fetching data:', error);
    }
  };

  const searchHandler = async (event) => {
    event.preventDefault();
    const coins = allCoin.filter((item) => {
      return item.name.toLowerCase().includes(searchTerm.toLowerCase())
    });
    setDisplayCoin(coins);
    // Optionally, auto-select the first coin if only one result
    if (coins.length === 1) {
      handleCoinClick(coins[0]);
    }
  };

  const scrollToMarkets = () => {
    document.getElementById('market-discovery')?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    if (searchTerm === '') {
      setDisplayCoin(allCoin.slice(0, 10));
    } else {
      const coins = allCoin.filter((item) => {
        return item.name.toLowerCase().includes(searchTerm.toLowerCase())
      });
      setDisplayCoin(coins);
    }
  }, [searchTerm, allCoin]);

  useEffect(() => {
    setDisplayCoin(allCoin);
  }, [allCoin]);

  return (
    <div className="landing-page">
      <Navbar />
      <div>
        <Preloader />
      </div>
      <main className="home">
        <section className="home-hero" aria-labelledby="home-hero-title">
          <div className="home-hero-copy">
            <p className="home-eyebrow"><span className="eyebrow-dot" /> A clearer view of digital assets</p>
            <h1 id="home-hero-title">Know the market.<br /><span>Move with intention.</span></h1>
            <p className="home-hero-description">
              Explore crypto prices, follow market moves, and manage your account from one focused trading workspace.
            </p>
            <div className="home-hero-actions">
              <Link to="/signup" className="home-primary-action">
                Create your account <FiArrowUpRight aria-hidden="true" />
              </Link>
              <button type="button" className="home-secondary-action" onClick={scrollToMarkets}>
                Explore markets <FiArrowDown aria-hidden="true" />
              </button>
            </div>
            <div className="home-hero-highlights" aria-label="Platform features">
              <span><i /> Market discovery</span>
              <span><i /> Portfolio dashboard</span>
              <span><i /> Account controls</span>
            </div>
          </div>

          <aside className="market-preview" aria-label="Market snapshot">
            <div className="market-preview-heading">
              <div>
                <p className="market-preview-kicker">Market pulse</p>
                <h2>Popular assets</h2>
              </div>
              <span className="market-feed-label">Market snapshot</span>
            </div>
            <div className="market-preview-list">
              {allCoin.slice(0, 4).map((coin) => {
                const change = Number(coin.price_change_percentage_24h);
                const hasChange = Number.isFinite(change);
                const price = Number(coin.current_price);

                return (
                  <button
                    type="button"
                    className="market-preview-row"
                    key={coin.id}
                    onClick={() => handleCoinClick(coin)}
                    aria-label={`View ${coin.name} market details`}
                  >
                    <span className="market-preview-asset">
                      <img src={coin.image} alt="" />
                      <span><strong>{coin.name}</strong><small>{coin.symbol.toUpperCase()}</small></span>
                    </span>
                    <span className="market-preview-quote">
                      <strong>{Number.isFinite(price) ? `${currency.symbol}${price.toLocaleString(undefined, { maximumSignificantDigits: 8 })}` : 'Updating'}</strong>
                      <small className={hasChange ? (change >= 0 ? 'market-positive' : 'market-negative') : ''}>
                        {hasChange ? `${change > 0 ? '+' : ''}${change.toFixed(2)}%` : 'Updating'}
                      </small>
                    </span>
                  </button>
                );
              })}
              {allCoin.length === 0 && (
                <p className="market-preview-loading">Market data is currently unavailable.</p>
              )}
            </div>
            <button type="button" className="market-preview-link" onClick={scrollToMarkets}>
              View market overview <FiArrowUpRight aria-hidden="true" />
            </button>
          </aside>
        </section>

        <section className="market-explorer" id="market-discovery" aria-labelledby="market-explorer-title">
          <div className="market-explorer-heading">
            <div>
              <p className="home-eyebrow">Market overview</p>
              <h2 id="market-explorer-title">Find your next market</h2>
            </div>
            <form className="market-search" onSubmit={searchHandler}>
              <FiSearch aria-hidden="true" />
              <input
                type="text"
                placeholder="Search crypto assets"
                aria-label="Search crypto assets"
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  handleCoinChange(e);
                }}
                list="coins"
              />
              <datalist id="coins">
                {allCoin.filter((item) => {
                  return item.name.toLowerCase().includes(searchTerm.toLowerCase())
                }).map((item) => (
                  <option key={item.id} value={item.name}>{item.name}</option>
                ))}
              </datalist>
              <button type="submit">Search</button>
            </form>
          </div>

          {selectedCoin && coinData.labels && (
            <div className="coin-info-card">
              <button
                className="coin-info-close"
                onClick={() => setSelectedCoin(null)}
                aria-label="Close market details"
                type="button"
              >
                ×
              </button>
              <div className="coin-info-header">
                <img src={selectedCoin.image} alt="" width={40} height={40} />
                <div>
                  <h2>
                    {selectedCoin.name}
                    <span>({selectedCoin.symbol.toUpperCase()})</span>
                  </h2>
                  <p>
                    Current Price: <b>{currency.symbol}{selectedCoin.current_price.toLocaleString()}</b>
                  </p>
                  <p>
                    Market Cap: {currency.symbol}{selectedCoin.market_cap.toLocaleString()}
                  </p>
                  <p>
                    24h Change:{' '}
                    <span className={selectedCoin.price_change_percentage_24h > 0 ? 'green' : 'red'}>
                      {Math.floor(selectedCoin.price_change_percentage_24h * 100) / 100}%
                    </span>
                  </p>
                </div>
              </div>
              <div className="coin-chart">
                <Line data={coinData} />
              </div>
            </div>
          )}

          <div className="crypto-table">
            <div className="table-layout table-heading">
              <p>#</p>
              <p>Asset</p>
              <p>Price</p>
              <p className="change-heading">24H Change</p>
              <p className="market-cap">Market Cap</p>
            </div>
            {displayCoin.slice(0, 10).map((item, index) => (
              <button
                className="table-layout market-table-row"
                key={item.id || index}
                onClick={() => handleCoinClick(item)}
                type="button"
              >
                <span>{item.market_cap_rank}</span>
                <span className="table-asset">
                  <img src={item.image} alt="" />
                  <span><strong>{item.name}</strong><small>{item.symbol.toUpperCase()}</small></span>
                </span>
                <span>{currency.symbol} {item.current_price.toLocaleString()}</span>
                <span className={item.price_change_percentage_24h > 0 ? 'green' : 'red'}>
                  {Math.floor(item.price_change_percentage_24h * 100) / 100}%
                </span>
                <span className="market-cap">{currency.symbol} {item.market_cap.toLocaleString()}</span>
              </button>
            ))}
            {displayCoin.length === 0 && (
              <p className="market-empty-state">
                {searchTerm.trim() ? 'No matching assets found. Try another search.' : 'Market data is currently unavailable.'}
              </p>
            )}
          </div>
          <p className="market-data-note">Market prices can change quickly. Review current information before making a trading decision.</p>
        </section>
      </main>
      <Hero />
      <div>
        <HeroReview />
      </div>
      <div>
        <CryptoAsset />
      </div>
      <div>
        <GlobalTrade />
      </div>
      <div>
        <Cards />
      </div>
      <div>
        <HeroSection />
      </div>
      <div>
        {/* Other components */}
        <Testimonies />
      </div>
      <div>
        <Tradewithus />
      </div>
      <div>
        <PromoBanner />
      </div>
    </div>
  );
}

export default Home;