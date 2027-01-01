/**
 * Firebase Cloud Messaging Service Worker
 * Dynamic Configuration Version
 */

importScripts('https://www.gstatic.com/firebasejs/9.0.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/9.0.0/firebase-messaging-compat.js');

let messaging;

// Re-implementation of getNotificationRoute for the Service Worker context
const getWebNotificationRoute = (data) => {
  if (!data) return '/notifications';
  const type = data.type || '';
  if (!type) return '/notifications';

  const conversationId = data.conversationId;
  const targetId = data.targetId;
  const actorId = data.actorId;

  if (type === 'call') return '/chat/call';
  if (type === 'message' || (!targetId && conversationId)) {
    return conversationId ? `/conversations/${conversationId}` : '/notifications';
  }

  switch (type) {
    case 'friendship_request': return '/friends/requests';
    case 'friendship_accept':
    case 'friend': return '/friends';
    case 'follow': return actorId || targetId ? `/profile/${actorId || targetId}` : '/notifications';
    case 'comment':
    case 'reply_comment':
    case 'reaction':
    case 'share': return targetId ? `/posts/${targetId}` : '/notifications';
    case 'group_noti':
    case 'join_request_approved': return targetId ? `/groups/${targetId}` : '/groups';
    case 'group_invite': return '/groups/invites';
    default: return '/notifications';
  }
};

// Initialize Firebase synchronously on initial worker evaluation
// (required so Firebase's push / notificationclick listeners register synchronously)
const params = new URL(self.location.href).searchParams;
const firebaseConfig = {
  apiKey: params.get('apiKey') || '',
  authDomain: params.get('authDomain') || '',
  projectId: params.get('projectId') || '',
  storageBucket: params.get('storageBucket') || '',
  messagingSenderId: params.get('messagingSenderId') || '',
  appId: params.get('appId') || '',
};

if (
  firebaseConfig.apiKey &&
  firebaseConfig.projectId &&
  firebaseConfig.messagingSenderId &&
  firebaseConfig.appId
) {
  try {
    if (!firebase.apps.length) {
      firebase.initializeApp(firebaseConfig);
    }

    messaging = firebase.messaging();

    // Handle background messages
    messaging.onBackgroundMessage((payload) => {
      console.log('[firebase-messaging-sw.js] Background message received:', payload);

      const notificationTitle = payload.notification?.title || 'Sentimeta';
      const notificationOptions = {
        body: payload.notification?.body || 'Bạn có thông báo mới',
        icon: '/logo.svg',
        badge: '/logo.svg',
        sound: '/sounds/notification.mp3', // Note: Only some browsers/OS respect this property
        data: payload.data,
        tag: payload.data?.notificationId || 'general-notification',
        requireInteraction: true,
      };

      return self.registration.showNotification(notificationTitle, notificationOptions);
    });
  } catch (error) {
    console.error('[firebase-messaging-sw.js] Initialization error:', error);
  }
} else {
  console.warn('[firebase-messaging-sw.js] Missing Firebase config in SW URL params');
}

// Handle notification click
self.addEventListener('notificationclick', (event) => {
  console.log('[firebase-messaging-sw.js] Notification click received:', event);

  event.notification.close();

  // URL to navigate to
  const notificationData = event.notification.data;
  const targetUrl = getWebNotificationRoute(notificationData);

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      // If a window is already open at our origin, focus it and navigate
      for (const client of clientList) {
        if (client.url.includes(self.location.origin) && 'focus' in client) {
          return client.focus().then((focusedClient) => {
            if (targetUrl) {
              return focusedClient.navigate(targetUrl);
            }
            return focusedClient;
          });
        }
      }
      
      // Otherwise open new window
      if (clients.openWindow) {
        return clients.openWindow(targetUrl);
      }
    })
  );
});

// Claim existing clients immediately when the updated worker activates
self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});
