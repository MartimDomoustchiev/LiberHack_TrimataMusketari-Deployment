import { ImageResponse } from "next/og";

// Bulgarian, like the site's default language (the bundled Geist font has Cyrillic letters)
export const alt = "OneForAll: твоят напредък е твоето CV";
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
        <div style={{ fontSize: 84, fontWeight: 700, lineHeight: 1.08, marginTop: 40, display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex" }}>
            Твоят&nbsp;<span style={{ color: "#f4a261" }}>напредък</span>
          </div>
          <div style={{ display: "flex" }}>е твоето CV.</div>
        </div>
        <div style={{ fontSize: 32, marginTop: 28, color: "#e9dfcf", fontFamily: "sans-serif" }}>
          Кариерен път · Дневник на постиженията · CV с AI · Бъди открит
        </div>
      </div>
    ),
    size,
  );
}
