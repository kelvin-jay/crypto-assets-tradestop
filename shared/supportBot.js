const normalizeQuestion = (message) =>
  String(message || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const replyRules = [
  {
    match: /^(hi|hello|hey|good morning|good afternoon|good evening)\b/,
    answer: (name) => `Hello ${name}! 👋 Welcome to Crypto Assets Tradestop support. What can I help you with today?`,
  },
  {
    match: /\b(what can you do|how can you help|what features|what does the platform offer)\b/,
    answer: () => 'I can guide you through account and profile settings, KYC, deposits, withdrawals, crypto purchases, markets, portfolio tools, trading, copy trading, upgrade requests, and support. I can’t view private account records here, but I can connect you with Support for account-specific help.',
  },
  {
    match: /\b(deposit|funding|payment)\b.*\b(not received|missing|not showing|pending too long|wrong|incorrect)\b|\b(missing|uncredited|delayed)\b.*\b(deposit|payment|funds)\b/,
    answer: () => 'Check the deposit status in your account’s Deposit area and compare the transaction details with the instructions shown for that request. Processing times vary by payment method. If it is still missing or the amount is wrong, request a human agent and share the transaction reference—never share passwords or verification codes.',
  },
  {
    match: /\b(how|where|when|can i)\b.*\b(deposit|add funds|add money|fund my account)\b|\b(deposit address|deposit instructions|bitcoin deposit|deposit with bitcoin)\b/,
    answer: () => 'Open Deposit from your dashboard and follow the current instructions for the payment method shown. For a crypto transfer, verify the network and address carefully before sending; transfers sent to the wrong network or address may not be recoverable.',
  },
  {
    match: /\b(deposit|funding|payment)\b/,
    answer: () => 'Open Deposit from your dashboard to review the available payment methods and instructions. If you have already sent funds, check the deposit status; ask Support to review missing or incorrect payments.',
  },
  {
    match: /\b(withdrawal|withdraw|payout|cashout|cash out)\b.*\b(rejected|declined|fail(?:ed|s)?|cancelled|canceled)\b|\b(rejected|declined|fail(?:ed|s)?)\b.*\b(withdrawal|payout)\b/,
    answer: () => 'Open Withdraw to review the request status and any instructions. A declined request may need correction or review; I can’t see the private reason from chat. Request a human agent to check it. Never send a withdrawal authorization code or password here.',
  },
  {
    match: /\b(withdrawal|withdraw|payout|cashout)\b.*\b(pending|delayed|not received|missing|status)\b/,
    answer: () => 'Check the Withdraw area for the latest request status. Processing can depend on review and the selected payout method. If it remains pending beyond the displayed estimate or is missing, ask Support to review the withdrawal reference.',
  },
  {
    match: /\b(how|where|can i)\b.*\b(withdraw|cash out|payout)\b|\bwithdraw funds\b/,
    answer: () => 'Use Withdraw from your dashboard, enter the requested payout details, and review the confirmation steps before submitting. Account verification or an authorization step may be required. Do not share authorization codes in chat.',
  },
  {
    match: /\b(withdrawal|withdraw|payout|cashout|cash out)\b/,
    answer: () => 'Open Withdraw from your dashboard to submit a request or review its status. Processing and eligibility can vary. For a specific request, ask Support to review it; do not share passwords or authorization codes.',
  },
  {
    match: /\b(kyc|identity|verification)\b.*\b(rejected|declined|resubmit|submit again|reapply|status)\b|\b(rejected|declined)\b.*\b(kyc|identity|verification)\b/,
    answer: () => 'Open KYC & Verification to view the current status and any reviewer note. If your submission was rejected, the note explains what to correct; you can submit the corrected documents again from the verification page. Upload identity documents only through the secure form.',
  },
  {
    match: /\b(kyc|identity|verification)\b/,
    answer: () => 'Open KYC & Verification from your dashboard to submit documents or check your review status. Use clear, current documents and upload them only through the platform’s secure form—not in chat.',
  },
  {
    match: /\b(2fa|two factor|authenticator|otp|one time password|verification code|recovery code)\b/,
    answer: () => 'Never share an OTP, 2FA secret, recovery code, or authorization code in chat. Use the security verification flow on the platform. If you are locked out or a code is not arriving, request a human agent for a secure account review.',
  },
  {
    match: /\b(hacked|unauthorized|unauthorised|account takeover|account compromised|stolen|fraud|phishing|phished|scam)\b/,
    answer: () => 'If you suspect unauthorized access, stop sharing information, secure your email and account credentials, and contact a human support agent immediately. Do not post passwords, OTPs, recovery codes, or wallet secrets here.',
  },
  {
    match: /\b(security|safe|secure|protect|privacy)\b/,
    answer: () => 'Use a unique password, enable two-factor authentication where available, and never share OTPs, recovery codes, or authorization codes. If you suspect unauthorized access, request a human agent immediately.',
  },
  {
    match: /\b(password|forgot password|reset password|change password|login|log in|sign in|locked account|account locked)\b/,
    answer: () => 'Use “Forgot password?” on the sign-in page to start a reset. To change a password while signed in, open Profile & Security. If you still can’t access your account, request a human agent. Never send your current password in chat.',
  },
  {
    match: /\b(update|change|edit)\b.*\b(profile|name|phone|address|personal details|email)\b|\b(profile settings|personal information)\b/,
    answer: () => 'Open Profile from your dashboard to manage your personal details. Your sign-in email is managed by your account and may not be editable from the profile form. Some changes can require identity re-verification.',
  },
  {
    match: /\b(notification|notifications|announcement|announcements|account update)\b/,
    answer: () => 'Account notifications and platform announcements are available in your dashboard. If you’re expecting a specific account update and it isn’t shown, ask Support to review it.',
  },
  {
    match: /\b(buy crypto|purchase crypto|buy bitcoin|buy btc|buy ethereum|buy eth|purchase trade|crypto purchase|pay with card|crypto checkout)\b/,
    answer: () => 'Open Purchase Trade from your dashboard, choose a supported asset, enter a USD amount, and review the live estimate. Continue to the secure checkout to see the provider’s final rate, fees, and payment instructions before approving.',
  },
  {
    match: /\b(bitcoin price|btc price|ethereum price|eth price|crypto price|market price|coin price|market data|market quote)\b/,
    answer: () => 'Live market quotes are available on the Markets page and in the dashboard market panels. Quotes move continuously, so check the current price again before placing an order.',
  },
  {
    match: /\b(market news|crypto news|latest news|trending assets|top performers|market trend|market outlook|market analysis|forecast|price prediction|bull market|bear market|volatility|volatile)\b/,
    answer: () => 'Use the Markets page and dashboard market panels to review current asset prices and market movements. Prices can change quickly; this assistant cannot predict future prices or provide personalized investment advice.',
  },
  {
    match: /\b(copy trading|copy a trader|copy trader|follow a trader|trader profile|trader review|trader rating|trader testimonial)\b/,
    answer: () => 'Open Copy Trading to browse available trader profiles and review the details before connecting. Preview profiles are illustrative and can’t be copied; real profile availability and eligibility are shown in the app. Copy-trading results are not guaranteed.',
  },
  {
    match: /\b(fee|fees|commission|spread|charge|charged)\b/,
    answer: () => 'Review the fee and payment details shown before confirming a transaction. Costs can vary by action and payment provider; I can’t verify account-specific charges here. If you see a duplicate or unexpected charge, ask Support to investigate.',
  },
  {
    match: /\b(live trade|trading|place an order|market order|limit order|open a position|close a position|leverage|margin)\b/,
    answer: () => 'Open Live Trade to review available markets, account balance, order details, and risk controls. Confirm the symbol, direction, size, and leverage before submitting. Platform trading uses the internal execution engine and does not send orders to an external exchange.',
  },
  {
    match: /\b(trade history|order history|transaction history|transaction statement|account activity|past orders|past trades)\b/,
    answer: () => 'Use Trade History for submitted and completed trading orders. Deposit and withdrawal requests have their own status views in the Funds areas. If an entry looks incorrect or is missing, ask Support to review it.',
  },
  {
    match: /\b(portfolio|portfolio balance|asset balance|account balance|account equity|available balance|current balance|my balance)\b/,
    answer: () => 'Your dashboard shows your account equity and available balances. Portfolio and position values can change with market prices. If a balance looks incorrect, contact Support rather than sharing account credentials here.',
  },
  {
    match: /\b(upgrade|account tier|account plan|upgrade request|upgrade payment|premium|vip)\b/,
    answer: () => 'Open Upgrade Account to review the available tiers and submit a request. Follow the payment instructions displayed for that request, then wait for the payment to be reviewed; don’t assume an upgrade is active until it is confirmed in your account.',
  },
  {
    match: /\b(copy|attach|attachment|image|screenshot|document|file)\b.*\b(chat|support|message|upload|send)\b|\b(send|upload|attach)\b.*\b(image|screenshot|document|file)\b/,
    answer: () => 'You can attach supported images or documents in the secure Support chat. Avoid sending passwords, payment-card details, OTPs, or recovery codes. For identity verification documents, use the dedicated KYC form.',
  },
  {
    match: /\b(human|real person|live agent|support agent|representative|contact support|escalate)\b/,
    answer: () => 'Use “Need a human agent? Connect me” below the chat to notify Support. Include a short description and a transaction reference if relevant, but never include passwords or verification codes.',
  },
  {
    match: /\b(referral|cashback|bonus|reward|promotion|promo|staking|api key|developer api|investment plan)\b/,
    answer: () => 'I can’t confirm that feature or eligibility for your account from chat. Check the current dashboard and official announcements for what is available, or ask Support to confirm before taking action.',
  },
  {
    match: /\b(delete account|close account|remove my account)\b/,
    answer: () => 'Account-closure requests need a human review. Use “Need a human agent? Connect me” below the chat and ask Support about the account-closure process.',
  },
  {
    match: /\b(hi|hello|hey|help|support)\b/,
    answer: (name) => `Hi ${name}! I can help with your profile, KYC, deposits, withdrawals, crypto purchases, markets, trading, copy trading, account upgrades, and transaction history. What would you like to know?`,
  },
];

export const getSupportBotReply = (message, userName = 'there') => {
  const question = normalizeQuestion(message);
  if (!question || question.length < 4) {
    return 'Could you share a little more detail so I can point you to the right part of the platform?';
  }

  const matchedRule = replyRules.find((rule) => rule.match.test(question));
  if (matchedRule) {
    const name = String(userName || 'there').trim() || 'there';
    return matchedRule.answer(name);
  }

  return `Thanks for your message, ${String(userName || 'there').trim() || 'there'}. I don’t have enough information to answer that confidently. I can help with profiles, KYC, funds, crypto purchases, trading, copy trading, and account services. Use “Need a human agent? Connect me” below if you need an account-specific review.`;
};
