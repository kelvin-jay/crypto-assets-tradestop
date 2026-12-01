import { useState, useEffect } from 'react';
import Loader from './pages/Loader';
import { Routes, Route, useLocation, useNavigate } from 'react-router-dom';
import Home from './pages/Home/Home';
import Features from './pages/Features/Features';
import Coin from './pages/Coin/Coin';
import Footer from './components/Footer/Footer';
import NotFound from './pages/NoteFound/NoteFound';
import Pricing from './pages/Pricing/Pricing';
import Company from './pages/Company/Company';
import Trading from './pages/Trading/Trading';
import Market from './pages/Market/Market';
import Team from './pages/Team/Team';
import MongoSupportChat from './pages/Chat/MongoSupportChat';
import Login from './pages/Chat/Login';
import Signup from './pages/Chat/Signup';
import Dashboard from './pages/Chat/Dashboard';
import { getCurrentUser } from './lib/mongoCompat/shared';
import AdminDashboard from './pages/Chat/AdminDashboard';
import EarnPopUp from './pages/Home/EarnPopUp';
import Deposit from './pages/chat/Deposit';
import AOS from 'aos';
import 'aos/dist/aos.css';
import UpgradeAccount from './pages/Chat/UpgradeAccount';
import PurchaseTrade from './pages/Chat/PurchaseTrade';
import FundsWithdrawal from './pages/Chat/FundsWithdrawal';
import KYC from './pages/Chat/KYC';
import KYCStatus from './pages/Chat/KYCStatus';
import Account from './pages/Chat/Account';
import Profile from './pages/Chat/Profile';
import LiveTrade from './pages/Chat/LiveTrade';
import TradeHistory from './pages/Chat/TradeHistory';
import CopyTradingPage from './pages/Chat/CopyTradingPage';
import CopyTradingLanding from './pages/CopyTrading/CopyTradingLanding';
import FooterPage from './pages/Footer/FooterPage';
import { apiRequest } from './lib/mongoCompat/shared';

const reportedVisitSessions = new Set();

const CopyTradingEntry = () =>
  getCurrentUser() ? <CopyTradingPage /> : <CopyTradingLanding />;

const App = () => {
  const navigate = useNavigate();
  const location = useLocation();

  const [loading, setLoading] = useState(true);

  // Initialize AOS for animations
  useEffect(() => {
    AOS.init({ duration: 900, once: true });
  }, []);

  useEffect(() => {
    if (location.pathname.toLowerCase().startsWith('/admin')) return;
    const visitKey = 'site-visit-alert-reported';
    try {
      if (sessionStorage.getItem(visitKey)) return;
    } catch {
      if (reportedVisitSessions.has(visitKey)) return;
    }
    reportedVisitSessions.add(visitKey);
    try {
      sessionStorage.setItem(visitKey, 'pending');
    } catch {
      // The in-memory marker still prevents duplicate requests in this page session.
    }

    apiRequest('/api/site-visits/visit', {
      method: 'POST',
      body: JSON.stringify({ path: location.pathname }),
    })
      .then(() => {
        try {
          sessionStorage.setItem(visitKey, 'true');
        } catch {
          // The server also applies a visitor cooldown.
        }
      })
      .catch((error) => {
        reportedVisitSessions.delete(visitKey);
        try {
          sessionStorage.removeItem(visitKey);
        } catch {
          // The request can be retried after navigating to another route.
        }
        console.error('Unable to report website visit:', error.message);
      });
  }, [location.pathname]);

  // Define public routes that do not require authentication.
  // These routes can be accessed without being logged in.

  // Check if the user is authenticated and redirect if not.
  // This effect runs on every route change
  // If the user is not authenticated and the route is not public, redirect to login
  // If the user is authenticated, allow access to the route
  // This effect runs on every route change
  // If the user is not authenticated and the route is not public, redirect to login
  // If the user is authenticated, allow access to the route

  useEffect(() => {
    const publicRoutes = new Set([
      '/login',
      '/signup',
      '/',
      '/features',
      '/pricing',
      '/company',
      '/trading',
      '/team',
      '/market',
      '/copy-trading',
      '/admin',
      '/deposit',
    ]);

    const user = getCurrentUser();
    const currentPath = window.location.pathname.toLowerCase();
    const isPublicRoute =
      publicRoutes.has(currentPath) ||
      currentPath.startsWith('/info/') ||
      currentPath.startsWith('/coin/');
    if (!user && !isPublicRoute) {
      navigate('/login');
    }
  }, [navigate, location.pathname]);

  useEffect(() => {
    setTimeout(() => {
      setLoading(false);
    }, 2000);
  }, []);

  if (loading) {
    return <Loader />;
  }

  const appShellRoutes = [
    '/dashboard',
    '/admin',
    '/copy-trading',
    '/deposit',
    '/upgrade',
    '/purchase',
    '/withdraw',
    '/kyc',
    '/account',
    '/profile',
    '/live-trade',
    '/trade-history',
  ];
  const currentPath = location.pathname.toLowerCase();
  const isPublicCopyTradingPage = currentPath === '/copy-trading' && !getCurrentUser();
  const showMarketingFooter =
    isPublicCopyTradingPage || !appShellRoutes.some((route) => currentPath.startsWith(route));

  return (
    <div className="app">
      <EarnPopUp />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/Features" element={<Features />} />
        <Route path="/Pricing" element={<Pricing />} />
        <Route path="/Company" element={<Company />} />
        <Route path="/Trading" element={<Trading />} />
        <Route path="/Market" element={<Market />} />
        <Route path="/Team" element={<Team />} />
        <Route path="/info/:slug" element={<FooterPage />} />
        <Route path="/coin/:coinId" element={<Coin />} />
        <Route path="*" element={<NotFound />} />
        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<Signup />} />
        <Route path="/Dashboard" element={<Dashboard />} />
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/copy-trading" element={<CopyTradingEntry />} />
        <Route path="/admin" element={<AdminDashboard />} />
        <Route path="/deposit" element={<Deposit />} />
        <Route path="/upgrade" element={<UpgradeAccount />} />
        <Route path="/purchase" element={<PurchaseTrade />} />
        <Route path="/withdraw" element={<FundsWithdrawal />} />
        <Route path="/kyc" element={<KYC />} />
        <Route path="/kyc/status/:email" element={<KYCStatus />} />
        <Route path="/account" element={<Account />} />
        <Route path="/profile" element={<Profile />} />
        <Route path="/live-trade" element={<LiveTrade />} />
        <Route path="/trade-history" element={<TradeHistory />} />
      </Routes>
      <MongoSupportChat />
      {showMarketingFooter && <Footer />}
    </div>
  );
};

export default App;
