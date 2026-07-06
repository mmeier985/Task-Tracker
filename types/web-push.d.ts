declare module "web-push" {
  type WebPushSubscription = {
    endpoint: string;
    keys: {
      p256dh: string;
      auth: string;
    };
  };

  type WebPushPayload = string | Buffer;

  const webpush: {
    setVapidDetails(subject: string, publicKey: string, privateKey: string): void;
    sendNotification(subscription: WebPushSubscription | string, payload?: WebPushPayload): Promise<void>;
  };

  export default webpush;
}
