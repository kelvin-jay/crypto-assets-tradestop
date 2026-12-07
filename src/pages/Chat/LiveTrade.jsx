import { useCallback, useEffect, useMemo, useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { toast, ToastContainer } from 'react-toastify';
import { FaArrowLeft, FaBolt, FaChartLine, FaHistory, FaMinus, FaPlus, FaShieldAlt, FaSyncAlt } from 'react-icons/fa';
import { getAuthToken } from '../../lib/mongoCompat/shared';
import { tradingAccountLabel } from '../../lib/tradingLabels';
import TradingViewWidget from './TradingViewWidget';
import './LiveTrade.css';

const API_BASE = (import.meta.env.VITE_BACKEND_URL || 'http://localhost:5000').replace(/\/$/, '');

const api = async (path, options = {}) => {
  const token = getAuthToken();
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
  });
  let payload = {};
  try { payload = await response.json(); } catch { /* empty response */ }
  if (!response.ok) throw new Error(payload.error || `Request failed (${response.status})`);
  return payload;
};

const money = (value, digits = 2) => new Intl.NumberFormat('en-US', {
  style: 'currency', currency: 'USD', minimumFractionDigits: digits, maximumFractionDigits: digits,
}).format(Number(value || 0));

const number = (value, digits = 6) => new Intl.NumberFormat('en-US', {
  maximumFractionDigits: digits,
}).format(Number(value || 0));

const LiveTrade = () => {
  const navigate = useNavigate();
  const [assets, setAssets] = useState([]);
  const [account, setAccount] = useState(null);
  const [positions, setPositions] = useState([]);
  const [orders, setOrders] = useState([]);
  const [selectedSymbol, setSelectedSymbol] = useState('BTCUSD');
  const [side, setSide] = useState('buy');
  const [quantity, setQuantity] = useState('0.01');
  const [leverage, setLeverage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [placing, setPlacing] = useState(false);
  const [closingPositionId, setClosingPositionId] = useState('');
  const [lastUpdated, setLastUpdated] = useState(null);

  const selectedAsset = useMemo(
    () => assets.find((asset) => asset.symbol === selectedSymbol) || assets[0],
    [assets, selectedSymbol]
  );

  const loadTradingData = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const [assetPayload, accountPayload, positionPayload, orderPayload] = await Promise.all([
        api('/api/trading/assets'),
        api('/api/trading/account'),
        api('/api/trading/positions'),
        api('/api/trading/orders?limit=12'),
      ]);
      setAssets(assetPayload.assets || []);
      setAccount(accountPayload.account || null);
      setPositions(positionPayload.positions || []);
      setOrders(orderPayload.orders || []);
      setLastUpdated(new Date());
    } catch (error) {
      if (!silent) toast.error(error.message || 'Unable to load trading terminal.');
      if (/authentication|token|expired/i.test(error.message || '')) navigate('/login');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [navigate]);

  useEffect(() => {
    loadTradingData();
    const timer = window.setInterval(() => loadTradingData(true), 5000);
    return () => window.clearInterval(timer);
  }, [loadTradingData]);

  useEffect(() => {
    if (!selectedAsset) return;
    setLeverage((current) => Math.min(Math.max(Number(current) || 1, 1), selectedAsset.maxLeverage || 1));
    setQuantity((current) => {
      const value = Number(current);
      if (!Number.isFinite(value) || value <= 0) return String(selectedAsset.minQuantity || 0.000001);
      return String(Math.min(Math.max(value, selectedAsset.minQuantity || 0.000001), selectedAsset.maxQuantity || value));
    });
  }, [selectedAsset]);

  const requiredMargin = useMemo(() => {
    if (!selectedAsset) return 0;
    return (Number(selectedAsset.price || 0) * Number(quantity || 0)) / Math.max(Number(leverage || 1), 1);
  }, [selectedAsset, quantity, leverage]);

  const available = Number(account?.balance || 0);
  const totalUnrealized = positions.reduce((sum, position) => sum + Number(position.unrealizedPnl || 0), 0);

  const changeQuantity = (direction) => {
    const step = selectedAsset?.minQuantity && selectedAsset.minQuantity < 1 ? selectedAsset.minQuantity * 10 : 0.01;
    const current = Number(quantity || 0);
    const next = current + direction * step;
    const min = Number(selectedAsset?.minQuantity || step);
    const max = Number(selectedAsset?.maxQuantity || 1000000);
    setQuantity(String(Math.min(max, Math.max(min, Number(next.toFixed(8))))));
  };

  const placeOrder = async () => {
    if (!selectedAsset) return;
    const qty = Number(quantity);
    if (!Number.isFinite(qty) || qty <= 0) return toast.error('Enter a valid quantity.');
    if (requiredMargin > available) return toast.error('Insufficient trading account balance.');

    try {
      setPlacing(true);
      const payload = await api('/api/trading/orders/market', {
        method: 'POST',
        body: JSON.stringify({
          symbol: selectedAsset.symbol,
          side,
          quantity: qty,
          leverage: Number(leverage),
          clientOrderId: `WEB-${Date.now()}`,
        }),
      });
      toast.success(`${side === 'buy' ? 'Buy' : 'Sell'} order filled at ${money(payload.order?.filledPrice, selectedAsset.price < 10 ? 5 : 2)}`);
      if (payload.copySummary?.failed > 0) {
        toast.warn(
          `${payload.copySummary.failed} follower order(s) could not be copied. Check Copy Trading for details.`
        );
      } else if (payload.copySummary?.copied > 0) {
        toast.info(`${payload.copySummary.copied} follower order(s) copied successfully.`);
      } else if (payload.copySummary?.error) {
        toast.warn(payload.copySummary.error);
      }
      await loadTradingData(true);
    } catch (error) {
      toast.error(error.message || 'Order could not be placed.');
    } finally {
      setPlacing(false);
    }
  };

  const closePosition = async (position) => {
    try {
      setClosingPositionId(position._id);
      const payload = await api(`/api/trading/positions/${position._id}/close`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      toast.success(`${position.symbol} position closed.`);
      if (payload.copySummary?.failed > 0) {
        toast.warn(
          `${payload.copySummary.failed} follower position(s) could not be closed. Check Copy Trading for details.`
        );
      } else if (payload.copySummary?.copied > 0) {
        toast.info(`${payload.copySummary.copied} follower position(s) closed.`);
      } else if (payload.copySummary?.error) {
        toast.warn(payload.copySummary.error);
      }
      await loadTradingData(true);
    } catch (error) {
      toast.error(error.message || 'Unable to close position.');
    } finally {
      setClosingPositionId('');
    }
  };

  const formatPrice = (value) => money(value, selectedAsset?.price < 10 ? 5 : 2);

  if (loading && !assets.length) {
    return <div className="live-trade-loading"><FaSyncAlt className="spin" /> Loading trading terminal…</div>;
  }

  return (
    <div className="live-trade-page">
      <ToastContainer position="top-right" autoClose={2800} />
      <header className="trade-topbar">
        <div className="trade-topbar-left">
          <button className="trade-icon-button" onClick={() => navigate('/Dashboard')} aria-label="Back to dashboard">
            <FaArrowLeft />
          </button>
          <div>
            <span className="trade-eyebrow">Broker Terminal</span>
            <h1>Live Trade</h1>
          </div>
        </div>
        <div className="trade-top-actions">
          <NavLink to="/trade-history" className="trade-secondary-link"><FaHistory /> Trade History</NavLink>
          <span className="trade-status"><i /> Market Online</span>
        </div>
      </header>

      <main className="live-trade-content">
        <section className="trade-account-strip">
          <div><span>Trading Balance</span><strong>{money(account?.balance)}</strong></div>
          <div><span>Reserved Margin</span><strong>{money(account?.reservedMargin)}</strong></div>
          <div><span>Unrealized P/L</span><strong className={totalUnrealized >= 0 ? 'positive' : 'negative'}>{money(totalUnrealized)}</strong></div>
          <div><span>Account</span><strong>{tradingAccountLabel(account?.accountType)}</strong></div>
        </section>

        <div className="trade-terminal-grid">
          <section className="trade-chart-panel">
            <div className="trade-panel-head">
              <div className="market-tabs">
                {assets.map((asset) => (
                  <button
                    key={asset.symbol}
                    className={asset.symbol === selectedAsset?.symbol ? 'active' : ''}
                    onClick={() => setSelectedSymbol(asset.symbol)}
                  >
                    <strong>{asset.symbol}</strong>
                    <span>{formatPrice(asset.price)}</span>
                  </button>
                ))}
              </div>
              <span className="updated-label"><FaSyncAlt /> {lastUpdated ? lastUpdated.toLocaleTimeString() : '—'}</span>
            </div>
            <div className="chart-wrap">
              <TradingViewWidget symbol={selectedAsset?.symbol || 'BTCUSD'} />
            </div>
          </section>

          <aside className="order-panel">
            <div className="order-panel-head">
              <div><span>Order Ticket</span><h2>{selectedAsset?.symbol || 'Market'}</h2></div>
              <span className="asset-class">{selectedAsset?.assetClass || 'market'}</span>
            </div>

            <div className="quote-grid">
              <div><span>Bid</span><strong>{selectedAsset ? formatPrice(selectedAsset.bid) : '—'}</strong></div>
              <div><span>Ask</span><strong>{selectedAsset ? formatPrice(selectedAsset.ask) : '—'}</strong></div>
            </div>

            <div className="side-switch">
              <button className={side === 'buy' ? 'buy active' : ''} onClick={() => setSide('buy')}>Buy / Long</button>
              <button className={side === 'sell' ? 'sell active' : ''} onClick={() => setSide('sell')}>Sell / Short</button>
            </div>

            <label className="trade-field"><span>Quantity</span>
              <div className="quantity-control">
                <button onClick={() => changeQuantity(-1)}><FaMinus /></button>
                <input type="number" min={selectedAsset?.minQuantity} max={selectedAsset?.maxQuantity} step="any" value={quantity} onChange={(e) => setQuantity(e.target.value)} />
                <button onClick={() => changeQuantity(1)}><FaPlus /></button>
              </div>
            </label>

            <label className="trade-field"><span>Leverage <b>{leverage}x</b></span>
              <input type="range" min="1" max={selectedAsset?.maxLeverage || 1} step="1" value={leverage} onChange={(e) => setLeverage(Number(e.target.value))} />
              <small>Maximum allowed: {selectedAsset?.maxLeverage || 1}x</small>
            </label>

            <div className="order-estimate">
              <div><span>Estimated notional</span><strong>{selectedAsset ? formatPrice(Number(selectedAsset.price) * Number(quantity || 0)) : '—'}</strong></div>
              <div><span>Required margin</span><strong>{money(requiredMargin)}</strong></div>
              <div><span>Available balance</span><strong>{money(available)}</strong></div>
            </div>

            <button className={`place-order ${side}`} onClick={placeOrder} disabled={placing || !selectedAsset}>
              <FaBolt /> {placing ? 'Executing…' : `${side === 'buy' ? 'Buy' : 'Sell'} ${selectedAsset?.symbol || ''}`}
            </button>
            <p className="demo-notice"><FaShieldAlt /> Simulated execution. Orders use platform quotes and are not sent to an external exchange.</p>
          </aside>
        </div>

        <section className="trade-lower-grid">
          <article className="positions-panel">
            <div className="trade-panel-title"><div><span>Exposure</span><h2>Open Positions</h2></div><span>{positions.length} open</span></div>
            {positions.length ? <div className="trade-table-wrap"><table><thead><tr><th>Symbol</th><th>Side</th><th>Qty</th><th>Entry</th><th>Leverage</th><th>Unrealized P/L</th><th>Action</th></tr></thead><tbody>
              {positions.map((position) => <tr key={position._id}><td><strong>{position.symbol}</strong>{position.source === 'copy' && <small className="copy-position-tag">Copied</small>}</td><td><span className={`side-pill ${position.side}`}>{position.side}</span></td><td>{number(position.quantity)}</td><td>{money(position.averageEntryPrice, position.averageEntryPrice < 10 ? 5 : 2)}</td><td>{position.leverage}x</td><td className={Number(position.unrealizedPnl) >= 0 ? 'positive' : 'negative'}>{money(position.unrealizedPnl)}</td><td><button className="close-position-button" type="button" onClick={() => closePosition(position)} disabled={closingPositionId === position._id}>{closingPositionId === position._id ? 'Closing…' : 'Close'}</button></td></tr>)}
            </tbody></table></div> : <div className="empty-trade-state"><FaChartLine /><p>No open positions yet. Your filled orders will appear here.</p></div>}
          </article>

          <article className="orders-panel">
            <div className="trade-panel-title"><div><span>Activity</span><h2>Recent Orders</h2></div><NavLink to="/trade-history">View all</NavLink></div>
            {orders.length ? <div className="recent-orders">{orders.slice(0, 6).map((order) => <div className="recent-order" key={order._id}><div><strong>{order.symbol}</strong><span>{order.side.toUpperCase()} · {number(order.filledQuantity || order.quantity)} units</span></div><div><strong>{order.filledPrice ? money(order.filledPrice, order.filledPrice < 10 ? 5 : 2) : '—'}</strong><span className={`status ${order.status}`}>{order.status}</span></div></div>)}</div> : <div className="empty-trade-state"><FaHistory /><p>No orders have been placed yet.</p></div>}
          </article>
        </section>
      </main>
    </div>
  );
};

export default LiveTrade;
