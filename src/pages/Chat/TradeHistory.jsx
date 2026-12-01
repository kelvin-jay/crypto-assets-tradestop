import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FaArrowLeft, FaHistory, FaSyncAlt } from 'react-icons/fa';
import { toast, ToastContainer } from 'react-toastify';
import { getAuthToken } from '../../lib/mongoCompat/shared';
import './TradeHistory.css';

const API_BASE = (import.meta.env.VITE_BACKEND_URL || 'http://localhost:5000').replace(/\/$/, '');
const money = (value, digits = 2) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: digits, maximumFractionDigits: digits }).format(Number(value || 0));

const TradeHistory = () => {
  const navigate = useNavigate();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const run = async () => {
      try {
        const response = await fetch(`${API_BASE}/api/trading/orders?limit=200`, { headers: { Authorization: `Bearer ${getAuthToken()}` } });
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error || 'Unable to load trade history.');
        setOrders(payload.orders || []);
      } catch (error) {
        toast.error(error.message);
        if (/authentication|token|expired/i.test(error.message || '')) navigate('/login');
      } finally { setLoading(false); }
    };
    run();
  }, [navigate]);

  return <div className="history-page">
    <ToastContainer position="top-right" autoClose={2800} />
    <header className="history-header"><button onClick={() => navigate('/live-trade')}><FaArrowLeft /></button><div><span>Broker Terminal</span><h1>Trade History</h1></div><FaHistory className="history-icon" /></header>
    <main className="history-content">
      <div className="history-card">
        <div className="history-card-head"><div><span>Execution Ledger</span><h2>Orders</h2></div>{loading && <FaSyncAlt className="spin" />}</div>
        {orders.length ? <div className="history-table-wrap"><table><thead><tr><th>Date</th><th>Symbol</th><th>Side</th><th>Quantity</th><th>Filled Price</th><th>Notional</th><th>Fee</th><th>Status</th></tr></thead><tbody>{orders.map((order) => <tr key={order._id}><td>{order.createdAt ? new Date(order.createdAt).toLocaleString() : '—'}</td><td><strong>{order.symbol}</strong></td><td><span className={`history-side ${order.side}`}>{order.side}</span></td><td>{Number(order.filledQuantity || order.quantity || 0).toLocaleString('en-US', { maximumFractionDigits: 8 })}</td><td>{order.filledPrice ? money(order.filledPrice, order.filledPrice < 10 ? 5 : 2) : '—'}</td><td>{money(order.notional)}</td><td>{money(order.fee)}</td><td><span className={`history-status ${order.status}`}>{order.status}</span></td></tr>)}</tbody></table></div> : <div className="history-empty"><FaHistory /><h3>{loading ? 'Loading history…' : 'No trades yet'}</h3><p>Your completed demo orders will appear here.</p></div>}
      </div>
    </main>
  </div>;
};

export default TradeHistory;
