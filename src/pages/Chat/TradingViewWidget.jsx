import { useEffect, useId, useState } from "react";
import './TradingViewWidget.css';

const TradingViewWidget = ({ symbol = "AAPL" }) => {
  const [scriptLoaded, setScriptLoaded] = useState(false);
  const [error, setError] = useState(null);
  const widgetId = `tradingview_${useId().replace(/:/g, '')}`;
  const symbolMap = {
    BTCUSD: 'COINBASE:BTCUSD',
    ETHUSD: 'COINBASE:ETHUSD',
    EURUSD: 'FX:EURUSD',
    XAUUSD: 'OANDA:XAUUSD',
    SPX500: 'FOREXCOM:SPXUSD',
  };
  const widgetSymbol = symbolMap[symbol] || symbol;

  useEffect(() => {
    let active = true;
    const script = document.createElement('script');
    script.src = 'https://s3.tradingview.com/tv.js';
    script.async = true;
    script.onload = () => {
      if (active) setScriptLoaded(true);
    };
    script.onerror = () => {
      if (active) setError("Failed to load TradingView script");
    };
    document.body.appendChild(script);
    return () => {
      active = false;
      document.body.removeChild(script);
    };
  }, []);

  useEffect(() => {
    if (scriptLoaded && window.TradingView) {
      try {
        const container = document.getElementById(widgetId);
        if (!container) return undefined;
        container.replaceChildren();
        new window.TradingView.widget({
          height: 500,
          width: "100%",
          symbol: widgetSymbol,
          interval: "D",
          timezone: "Etc/UTC",
          theme: "dark",
          style: "1",
          locale: "en",
          toolbar_bg: "#0f1b2b",
          withdateranges: true,
          hide_side_toolbar: false,
          allow_symbol_change: true,
          show_popup_button: true,
          popup_width: "1000",
          popup_height: "650",
          container_id: widgetId,
        });
      } catch {
        setError("Failed to create TradingView widget");
      }
    }
    return undefined;
  }, [scriptLoaded, widgetId, widgetSymbol]);

  if (error) {
    return <div>Error: {error}</div>;
  }

  return (
    <div className="tradingview-widget-container">
      <div id={widgetId}></div>
      <div className="tradingview-widget-copyright">
        <a href={`https://www.tradingview.com/symbols/${widgetSymbol.replace(':', '-')}/`} rel="noopener noreferrer" target="_blank">Charts by TradingView</a>
      </div>
    </div>
  )
}

export default TradingViewWidget;

