import { ImageResponse } from "next/og";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

/** Home-screen icon for iPhone ("Add to Home Screen"): the three-circle logo on cream. */
export default function AppleIcon() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#ffffff" }}>
        <div style={{ display: "flex", position: "relative", width: 120, height: 120 }}>
          <div style={{ position: "absolute", left: 6, top: 10, width: 66, height: 66, borderRadius: 999, background: "#ec7000" }} />
          <div style={{ position: "absolute", left: 48, top: 10, width: 66, height: 66, borderRadius: 999, background: "#6d55f0", opacity: 0.9 }} />
          <div style={{ position: "absolute", left: 27, top: 46, width: 66, height: 66, borderRadius: 999, background: "#ffb36b", opacity: 0.92 }} />
        </div>
      </div>
    ),
    size,
  );
}
