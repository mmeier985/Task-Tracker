import { ImageResponse } from "next/og";

export const runtime = "edge";

export const size = {
  width: 512,
  height: 512,
};

export const contentType = "image/png";

export default function Icon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background:
            "radial-gradient(circle at 30% 30%, #7bf1ff 0%, #63b1ff 26%, #121a31 72%, #09111f 100%)",
          color: "#f7fbff",
          fontFamily:
            'SF Pro Display, SF Pro Text, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
        }}
      >
        <div
          style={{
            width: 340,
            height: 340,
            borderRadius: 88,
            border: "16px solid rgba(255, 255, 255, 0.18)",
            background: "rgba(7, 15, 31, 0.32)",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            boxShadow: "0 40px 120px rgba(0, 0, 0, 0.35)",
          }}
        >
          <div style={{ fontSize: 126, lineHeight: 1, fontWeight: 800 }}>D</div>
          <div
            style={{
              marginTop: 8,
              fontSize: 28,
              letterSpacing: 8,
              fontWeight: 700,
            }}
          >
            STREAK
          </div>
        </div>
      </div>
    ),
    size,
  );
}
