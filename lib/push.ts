export function hasPushEnv() {
  return Boolean(
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY &&
      process.env.VAPID_PRIVATE_KEY &&
      process.env.VAPID_SUBJECT,
  );
}

export function getPushPublicKey() {
  return process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";
}

export function getVapidSubject() {
  return process.env.VAPID_SUBJECT ?? "mailto:admin@example.com";
}

export function urlBase64ToUint8Array(base64String: string) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = atob(base64);
  const outputArray = new Uint8Array(rawData.length);

  for (let index = 0; index < rawData.length; index += 1) {
    outputArray[index] = rawData.charCodeAt(index);
  }

  return outputArray;
}

export function getPushPayload(
  title: string,
  body: string,
  url = "/",
): string {
  return JSON.stringify({
    title,
    body,
    url,
  });
}

export function getDeviceLabel() {
  if (typeof navigator === "undefined") {
    return "Unknown device";
  }

  return navigator.userAgent.slice(0, 120);
}
