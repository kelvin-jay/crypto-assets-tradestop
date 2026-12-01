import dotenv from 'dotenv';
dotenv.config(); // 🔥 REQUIRED to load .env variables

import express from 'express';
import Stripe from 'stripe';

const router = express.Router();

const stripeSecretKey = process.env.STRIPE_SECRET_KEY;
const stripe = stripeSecretKey ? new Stripe(stripeSecretKey) : null;

router.post('/create-checkout-session', async (req, res) => {
  if (!stripe) {
    return res.status(500).json({
      error: 'Stripe is not configured. Set STRIPE_SECRET_KEY in your .env file.',
    });
  }

  const { coin, usdAmount } = req.body;
  if (!coin || !usdAmount || isNaN(usdAmount)) {
    return res.status(400).json({ error: 'Invalid coin or amount' });
  }

  try {
    const session = await stripe.checkout.sessions.create({
      payment_method_types: ['card'],
      line_items: [
        {
          price_data: {
            currency: 'usd',
            product_data: { name: `Buy ${coin}` },
            unit_amount: Math.round(Number(usdAmount) * 100),
          },
          quantity: 1,
        },
      ],
      mode: 'payment',
      success_url: 'http://localhost:3000/purchase-trade?success=1&coin=' + coin,
      cancel_url: 'http://localhost:3000/purchase-trade?canceled=1',
    });

    res.json({ url: session.url });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
