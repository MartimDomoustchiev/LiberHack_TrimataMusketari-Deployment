import { ImageResponse } from "next/og";

export const alt = "OneForAll: your progress is your CV";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Share image for links (Viber, Messenger, LinkedIn…). */
export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: 80,
          background: "linear-gradient(135deg, #264653 0%, #1f5d5a 60%, #2a9d8f 100%)",
          color: "#fbf6ec",
          fontFamily: "serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <div style={{ display: "flex", position: "relative", width: 72, height: 72 }}>
            <div style={{ position: "absolute", left: 0, top: 4, width: 44, height: 44, borderRadius: 999, background: "#e76f51" }} />
            <div style={{ position: "absolute", left: 26, top: 4, width: 44, height: 44, borderRadius: 999, background: "#f4a261" }} />
            <div style={{ position: "absolute", left: 13, top: 26, width: 44, height: 44, borderRadius: 999, background: "#e9c46a" }} />
          </div>
          <div style={{ fontSize: 44, fontWeight: 700 }}>OneForAll</div>
        </div>
        <div style={{ fontSize: 92, fontWeight: 700, lineHeight: 1.05, marginTop: 40, display: "flex", flexWrap: "wrap" }}>
          Your&nbsp;<span style={{ color: "#f4a261" }}>progress</span>&nbsp;is your CV.
        </div>
        <div style={{ fontSize: 32, marginTop: 28, color: "#e9dfcf", fontFamily: "sans-serif" }}>
          Career paths · Achievement log · AI CV · Get found by employers
        </div>
      </div>
    ),
    size,
  );
}
