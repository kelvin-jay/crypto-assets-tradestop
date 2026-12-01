import * as webpush from 'web-push';
import AdminAlert from '../models/AdminAlert.js';
import AdminPushSubscription from '../models/AdminPushSubscription.js';

const getVapidConfiguration = () => ({
  publicKey: process.env.VAPID_PUBLIC_KEY || '',
  privateKey: process.env.VAPID_PRIVATE_KEY || '',
  subject: process.env.VAPID_SUBJECT || '',
});

const configureWebPush = () => {
  const { publicKey, privateKey, subject } = getVapidConfiguration();
  if (!publicKey || !privateKey || !subject) return false;
  webpush.setVapidDetails(subject, publicKey, privateKey);
  return true;
};

export const isAllowedAdminPushEndpoint = (endpoint) => {
  try {
    const url = new URL(endpoint);
    if (url.protocol !== 'https:' || url.username || url.password || (url.port && url.port !== '443')) {
      return false;
    }
    const hostname = url.hostname.toLowerCase();
    return [
      'fcm.googleapis.com',
      'mozilla.com',
      'windows.com',
      'apple.com',
    ].some((domain) => hostname === domain || hostname.endsWith(`.${domain}`));
  } catch {
    return false;
  }
};

export const isAdminPushConfigured = () => {
  try {
    return configureWebPush();
  } catch {
    return false;
  }
};

export const createAdminAlert = async ({ type, title, message, metadata = {} }) => {
  const alert = await AdminAlert.create({
    type,
    title: String(title).slice(0, 120),
    message: String(message).slice(0, 500),
    metadata,
  });

  let pushConfigured = false;
  try {
    pushConfigured = configureWebPush();
  } catch (error) {
    console.error('Admin Web Push configuration is invalid:', error.message);
  }
  if (!pushConfigured) return alert;

  const subscriptions = await AdminPushSubscription.find()
    .select('_id endpoint keys')
    .lean();
  const payload = JSON.stringify({
    id: String(alert._id),
    title: alert.title,
    body: alert.message,
    type: alert.type,
    url: '/admin',
  });

  await Promise.all(
    subscriptions.map(async (subscription) => {
      try {
        if (!isAllowedAdminPushEndpoint(subscription.endpoint)) {
          await AdminPushSubscription.deleteOne({ _id: subscription._id });
          return;
        }
        await webpush.sendNotification(
          {
            endpoint: subscription.endpoint,
            keys: subscription.keys,
          },
          payload,
          { TTL: 60 * 60 }
        );
      } catch (error) {
        if (error.statusCode === 404 || error.statusCode === 410) {
          await AdminPushSubscription.deleteOne({ _id: subscription._id });
          return;
        }
        console.error('Admin push delivery failed:', error.message);
      }
    })
  );
  return alert;
};
