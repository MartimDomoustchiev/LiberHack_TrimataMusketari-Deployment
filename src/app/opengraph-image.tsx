import { ImageResponse } from "next/og";

// Bulgarian, like the site's default language (the bundled Geist font has Cyrillic letters)
export const alt = "OneForAll: намери точния стаж и стигни до работата, за която мечтаеш";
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
          background: "#2e2a40",
          color: "#ffffff",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <div style={{ display: "flex", position: "relative", width: 72, height: 72 }}>
            <div style={{ position: "absolute", left: 0, top: 4, width: 44, height: 44, borderRadius: 999, background: "#ec7000" }} />
            <div style={{ position: "absolute", left: 26, top: 4, width: 44, height: 44, borderRadius: 999, background: "#6d55f0" }} />
            <div style={{ position: "absolute", left: 13, top: 26, width: 44, height: 44, borderRadius: 999, background: "#ffb36b" }} />
          </div>
          <div style={{ fontSize: 44, fontWeight: 700 }}>OneForAll</div>
        </div>
        <div style={{ fontSize: 84, fontWeight: 700, lineHeight: 1.08, marginTop: 40, display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex" }}>
            Намери точния&nbsp;<span style={{ color: "#ff9a3d" }}>стаж</span>
          </div>
          <div style={{ display: "flex" }}>и стигни до мечтаната работа.</div>
        </div>
        <div style={{ fontSize: 32, marginTop: 28, color: "#c9c5d8" }}>
          Стажове · Кариерен път · Дневник на постиженията · CV с AI
        </div>
      </div>
    ),
    size,
  );
}
