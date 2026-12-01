export const footerSections = [
  {
    title: 'Platform',
    links: [
      { label: 'Platform Overview', slug: 'platform-overview' },
      { label: 'Advanced Trading', slug: 'advanced-trading' },
      { label: 'Staking & Rewards', slug: 'staking-rewards' },
      { label: 'API & Integrations', slug: 'api-integrations' },
      { label: 'Security Center', slug: 'security-center' },
    ],
  },
  {
    title: 'Resources',
    links: [
      { label: 'Markets', slug: 'markets' },
      { label: 'Academy', slug: 'academy' },
      { label: 'Fees & Limits', slug: 'fees-limits' },
      { label: 'System Status', slug: 'system-status' },
      { label: 'Help Center', slug: 'help-center' },
    ],
  },
  {
    title: 'Company',
    links: [
      { label: 'About Us', slug: 'about-us' },
      { label: 'Careers', slug: 'careers' },
      { label: 'Press Kit', slug: 'press-kit' },
      { label: 'Partners', slug: 'partners' },
      { label: 'Contact', slug: 'contact' },
    ],
  },
  {
    title: 'Legal',
    links: [
      { label: 'Terms of Service', slug: 'terms-of-service' },
      { label: 'Privacy Policy', slug: 'privacy-policy' },
      { label: 'Risk Disclosure', slug: 'risk-disclosure' },
      { label: 'AML & KYC Policy', slug: 'aml-kyc-policy' },
      { label: 'Cookie Policy', slug: 'cookie-policy' },
    ],
  },
];

export const footerPageContent = {
  'platform-overview': {
    title: 'Platform Overview',
    subtitle: 'Built for speed, trust, and global access to digital markets.',
    intro:
      'Our platform combines institutional-grade execution with a clean user experience for retail and pro traders. You get real-time pricing, multi-asset wallets, strong account controls, and a responsive dashboard that works from desktop to mobile.',
    sections: [
      {
        heading: 'Core Capabilities',
        body: 'Users can trade top crypto pairs, monitor portfolio growth, and manage account actions from one interface. The platform is optimized for low-latency market updates and transparent execution flow.',
        bullets: [
          'Unified spot trading and portfolio management',
          'Live market snapshots and watchlists',
          'Fast deposits and secure withdrawal controls',
          'Modern dashboard with role-based account experiences',
        ],
      },
      {
        heading: 'Why It Matters',
        body: 'We focus on practical reliability. Every key workflow was designed to reduce friction while preserving control, helping users react quickly when markets move.',
        bullets: [
          'Predictable order flow and straightforward UX',
          'Clear fee visibility before confirmations',
          'Reliable account notifications and status updates',
        ],
      },
    ],
  },
  'advanced-trading': {
    title: 'Advanced Trading',
    subtitle: 'Execution tools for traders who need precision in volatile markets.',
    intro:
      'Advanced trading combines richer charting context with faster decision tools. The goal is simple: let you define strategy clearly and execute with confidence.',
    sections: [
      {
        heading: 'Trading Toolkit',
        body: 'From intraday momentum to position-based trading, users can structure entries and exits around real-time conditions and clearer market context.',
        bullets: [
          'Enhanced chart panels and trend overlays',
          'Trade sizing support for risk-aware execution',
          'Order confirmation checks before submission',
          'Account history designed for strategy reviews',
        ],
      },
      {
        heading: 'Risk Discipline',
        body: 'Strong discipline is built through consistency and clear planning. We highlight account impact before and after each trade decision.',
        bullets: [
          'Pre-trade visibility on capital impact',
          'Post-trade review flow for performance analysis',
          'Structured session monitoring for active traders',
        ],
      },
    ],
  },
  'staking-rewards': {
    title: 'Staking & Rewards',
    subtitle: 'Grow holdings with transparent yield experiences and portfolio clarity.',
    intro:
      'Our rewards modules are designed to make passive growth easier to understand. Users can track participation status, expected returns, and performance over time.',
    sections: [
      {
        heading: 'Program Highlights',
        body: 'Flexible reward options support different timelines and liquidity preferences.',
        bullets: [
          'Clear annualized reward ranges',
          'Simple participation and unbonding workflows',
          'Asset-level reward tracking in one dashboard',
          'Notification reminders for reward milestones',
        ],
      },
      {
        heading: 'Portfolio Integration',
        body: 'Reward outcomes are presented alongside trading balance and account movement to keep total portfolio visibility in one place.',
        bullets: [
          'Combined view of active and reward balances',
          'Performance tracking by asset and timeframe',
          'Easy export for reporting and review',
        ],
      },
    ],
  },
  'api-integrations': {
    title: 'API & Integrations',
    subtitle: 'Connect trading infrastructure to your own workflows and applications.',
    intro:
      'Teams can build automations, portfolio systems, and analytics around our API-first model. Integration focuses on reliability, clarity, and predictable behavior.',
    sections: [
      {
        heading: 'Integration Areas',
        body: 'Use APIs for market data, account events, and operational flows with documented request patterns.',
        bullets: [
          'Market data streams for dashboards and bots',
          'Account and portfolio endpoints for reporting',
          'Secure key lifecycle and permission scopes',
          'Webhook support for event-driven systems',
        ],
      },
      {
        heading: 'Operational Confidence',
        body: 'Monitoring, status endpoints, and clear response handling make production deployments easier to maintain.',
        bullets: [
          'Consistent response structures for automation',
          'Observable service health and status events',
          'Developer-oriented references and examples',
        ],
      },
    ],
  },
  'security-center': {
    title: 'Security Center',
    subtitle: 'Security practices built into every layer of the customer journey.',
    intro:
      'Security is treated as continuous operations, not a one-time setup. From login to withdrawal requests, controls are designed to reduce risk and protect accounts.',
    sections: [
      {
        heading: 'Account Protection',
        body: 'User-level controls are the first line of defense for identity and funds.',
        bullets: [
          '2FA enrollment and verification workflows',
          'KYC checkpoints for sensitive account actions',
          'Login activity monitoring and alerts',
          'Protected account recovery pathways',
        ],
      },
      {
        heading: 'Platform Safeguards',
        body: 'Infrastructure and operational controls support secure service continuity.',
        bullets: [
          'Access policies with role boundaries',
          'Continuous monitoring and anomaly checks',
          'Controlled deployment and change management',
        ],
      },
    ],
  },
  markets: {
    title: 'Markets',
    subtitle: 'Actionable market coverage with data that is easy to trust and use.',
    intro:
      'The market experience helps users identify opportunities quickly while keeping context clear. Watch trends, compare assets, and react with confidence.',
    sections: [
      {
        heading: 'Market Visibility',
        body: 'Key metrics are prioritized so traders can read direction and momentum without clutter.',
        bullets: [
          'Top mover tracking across major assets',
          'Market-cap and volume context at a glance',
          'Intraday and multi-session trend views',
          'Headline feeds aligned with price action',
        ],
      },
    ],
  },
  academy: {
    title: 'Academy',
    subtitle: 'Structured learning paths for beginners, intermediates, and pros.',
    intro:
      'Our education framework helps users build strong fundamentals before scaling complexity. Lessons are practical, concise, and connected to real market behavior.',
    sections: [
      {
        heading: 'Learning Paths',
        body: 'Students can follow role-based tracks that match their level and goals.',
        bullets: [
          'Crypto fundamentals and market structure',
          'Risk management and position planning',
          'Technical reading and execution tactics',
          'Portfolio construction and long-term strategy',
        ],
      },
    ],
  },
  'fees-limits': {
    title: 'Fees & Limits',
    subtitle: 'Transparent pricing with clear account-level limits and thresholds.',
    intro:
      'Users should always understand trading costs before placing orders. Our fee and limit models are presented clearly to support confident decision-making.',
    sections: [
      {
        heading: 'Pricing Transparency',
        body: 'Cost visibility is embedded in relevant screens so there are no surprises at execution.',
        bullets: [
          'Trade fee previews during order flow',
          'Account-tier based limit visibility',
          'Deposit and withdrawal threshold guidance',
          'Volume-aware fee structures for active users',
        ],
      },
    ],
  },
  'system-status': {
    title: 'System Status',
    subtitle: 'Live service updates for trust, visibility, and operational awareness.',
    intro:
      'Status communication helps users stay informed about maintenance windows, incidents, and active resolutions across platform services.',
    sections: [
      {
        heading: 'Status Channels',
        body: 'We publish updates across key components so users can understand what is affected and when normal service returns.',
        bullets: [
          'Trading, wallet, and auth status summaries',
          'Incident timelines and mitigation updates',
          'Planned maintenance announcements',
          'Post-incident review and follow-up transparency',
        ],
      },
    ],
  },
  'help-center': {
    title: 'Help Center',
    subtitle: 'Fast, practical support guidance for account and platform workflows.',
    intro:
      'The help center brings together common solutions, troubleshooting steps, and escalation options to minimize downtime and confusion.',
    sections: [
      {
        heading: 'Support Coverage',
        body: 'Guides cover onboarding, security, payments, and account maintenance.',
        bullets: [
          'Step-by-step setup and verification guides',
          'Deposit/withdraw troubleshooting references',
          'Security and login issue playbooks',
          'Escalation paths for urgent account cases',
        ],
      },
    ],
  },
  'about-us': {
    title: 'About Us',
    subtitle: 'A mission-driven team building dependable crypto infrastructure.',
    intro:
      'We build products that simplify market access while preserving discipline, security, and transparency. Our work centers on long-term trust with users and partners.',
    sections: [
      {
        heading: 'What We Believe',
        body: 'Financial technology should be accessible without sacrificing quality standards.',
        bullets: [
          'Clarity before complexity',
          'Security before convenience shortcuts',
          'Product decisions grounded in user outcomes',
          'Continuous improvement through measurable feedback',
        ],
      },
    ],
  },
  careers: {
    title: 'Careers',
    subtitle: 'Join a team shaping practical and trusted digital finance products.',
    intro:
      'We are always interested in builders, operators, and product thinkers who care deeply about execution quality and user trust.',
    sections: [
      {
        heading: 'Work Environment',
        body: 'Our culture values ownership, iteration speed, and respectful collaboration.',
        bullets: [
          'Cross-functional product squads',
          'Clear goals with measurable outcomes',
          'Mentorship and growth opportunities',
          'Flexible ways of working across roles',
        ],
      },
    ],
  },
  'press-kit': {
    title: 'Press Kit',
    subtitle: 'Media resources for announcements, interviews, and company updates.',
    intro:
      'Our press materials are prepared to help journalists and partners report accurately. We provide brand assets, executive bios, and verified fact sheets.',
    sections: [
      {
        heading: 'Media Resources',
        body: 'Materials are organized to make newsroom use straightforward and accurate.',
        bullets: [
          'Company profile and leadership bios',
          'Brand logo usage and media guidelines',
          'Product screenshots and overview briefs',
          'Direct media contact and response expectations',
        ],
      },
    ],
  },
  partners: {
    title: 'Partners',
    subtitle: 'Strategic collaborations that extend utility, access, and trust.',
    intro:
      'Partnerships help expand payment rails, liquidity options, and ecosystem integrations. We prioritize partners aligned with reliability and compliance.',
    sections: [
      {
        heading: 'Partner Programs',
        body: 'We collaborate with infrastructure, fintech, and educational organizations to deliver stronger user outcomes.',
        bullets: [
          'Technology and infrastructure alliances',
          'Payment and settlement collaborations',
          'Community and education initiatives',
          'Co-marketing and joint launch support',
        ],
      },
    ],
  },
  contact: {
    title: 'Contact',
    subtitle: 'Reach the right team quickly for support, partnerships, or media.',
    intro:
      'Use our contact channels for support requests, business opportunities, and verified communications. We route requests to specialized teams for faster outcomes.',
    sections: [
      {
        heading: 'Contact Paths',
        body: 'Each channel is optimized for a different request type so users get accurate and timely responses.',
        bullets: [
          'General support: support@cryptoassets.app',
          'Business and partnerships: partners@cryptoassets.app',
          'Media inquiries: press@cryptoassets.app',
          'Response SLA guidance by request category',
        ],
      },
    ],
  },
  'terms-of-service': {
    title: 'Terms of Service',
    subtitle: 'The contractual framework governing platform access and usage.',
    intro:
      'Our terms explain user responsibilities, account obligations, and service boundaries. Reviewing these terms helps users understand rights and expected conduct.',
    sections: [
      {
        heading: 'Key Areas Covered',
        body: 'Terms are designed to be practical and enforceable while preserving operational safety.',
        bullets: [
          'Account creation and eligibility requirements',
          'Acceptable use and prohibited activity definitions',
          'Service availability and limitation clauses',
          'Dispute process and governing legal framework',
        ],
      },
    ],
  },
  'privacy-policy': {
    title: 'Privacy Policy',
    subtitle: 'How user data is collected, processed, protected, and retained.',
    intro:
      'We handle personal data with strict operational controls and clear disclosure principles. Users can understand what data is needed and why.',
    sections: [
      {
        heading: 'Privacy Principles',
        body: 'Data handling is governed by purpose limitation, minimization, and secure storage standards.',
        bullets: [
          'Collection categories and lawful processing purposes',
          'Retention periods and deletion pathways',
          'Third-party processors and data-sharing boundaries',
          'User rights for access, correction, and requests',
        ],
      },
    ],
  },
  'risk-disclosure': {
    title: 'Risk Disclosure',
    subtitle: 'Understanding market, operational, and technology risks in crypto.',
    intro:
      'Digital asset markets can involve significant volatility and rapid repricing. This disclosure helps users evaluate suitability before trading or holding positions.',
    sections: [
      {
        heading: 'Primary Risks',
        body: 'Risk literacy is essential for responsible participation in any high-volatility market.',
        bullets: [
          'Price volatility and liquidity variance',
          'Technology and infrastructure interruption risk',
          'Counterparty and custody-related considerations',
          'User-side security and credential protection duties',
        ],
      },
    ],
  },
  'aml-kyc-policy': {
    title: 'AML & KYC Policy',
    subtitle: 'Compliance controls for identity verification and financial integrity.',
    intro:
      'Our AML and KYC program supports lawful operations and helps prevent fraud, misuse, and financial crime. Controls are proportionate to risk and account activity.',
    sections: [
      {
        heading: 'Policy Scope',
        body: 'Verification and monitoring requirements vary by account profile and transaction behavior.',
        bullets: [
          'Identity verification and source checks',
          'Transaction monitoring and alert investigations',
          'Risk-based escalation and enhanced review tiers',
          'Reporting responsibilities under applicable frameworks',
        ],
      },
    ],
  },
  'cookie-policy': {
    title: 'Cookie Policy',
    subtitle: 'How cookies and tracking technologies are used across the platform.',
    intro:
      'Cookies help maintain secure sessions, improve performance, and personalize experience. Users can review usage categories and control preferences.',
    sections: [
      {
        heading: 'Cookie Categories',
        body: 'We differentiate required operational cookies from analytics and personalization categories.',
        bullets: [
          'Essential session and authentication cookies',
          'Performance monitoring for service stability',
          'Analytics usage for product improvement',
          'Preference controls for non-essential tracking',
        ],
      },
    ],
  },
};

export const footerSlugs = Object.keys(footerPageContent);
