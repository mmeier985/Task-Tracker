import { ImageResponse } from "next/og";

export const runtime = "edge";

export const size = {
  width: 180,
  height: 180,
};

export const contentType = "image/png";

export default function AppleIcon() {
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
            "linear-gradient(160deg, #7bf1ff 0%, #60b2ff 30%, #10203f 100%)",
          color: "#f7fbff",
          fontFamily:
            'SF Pro Display, SF Pro Text, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
        }}
      >
        <div
          style={{
            width: 150,
            height: 150,
            borderRadius: 42,
            border: "8px solid rgba(255, 255, 255, 0.18)",
            background: "rgba(8, 15, 31, 0.3)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: 72,
            fontWeight: 800,
          }}
        >
          D
        </div>
      </div>
    ),
    size,
  );
}
