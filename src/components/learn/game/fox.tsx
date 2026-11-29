import type { Theme } from "@/lib/learn/game";

/**
 * The OneForAll fox, drawn the same way as in the phone app (mobile/src/components/art/Mascot.tsx): the outfit and
 * headwear follow the learner's dream job. Plain SVG, so it scales and needs no image files.
 */

function FoxHead() {
  return (
    <g>
      <path d="M32 48 L34 14 L53 30 Q67 25 79 30 L95 16 L94 51 Q98 70 81 81 L61 87 Q39 83 30 68 Z" fill="#ec7000" />
      <path d="M38 37 L38 22 L48 32 Z M83 32 L91 23 L90 39 Z" fill="#9e4d27" />
      <path d="M31 58 Q42 65 54 62 Q66 68 79 61 L95 55 Q94 75 76 81 L61 85 Q39 81 31 68 Z" fill="#f9e8d3" />
      <path d="M70 68 Q78 72 85 67" fill="none" stroke="#493a39" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M89 59 L96 57 Q97 62 91 63 Z" fill="#493a39" />
      <g className="fox-eyes">
        <circle cx="53" cy="54" r="2.3" fill="#34313c" />
        <circle cx="77" cy="52" r="2.3" fill="#34313c" />
        <circle cx="53.7" cy="53.3" r="0.6" fill="#fff" />
        <circle cx="77.7" cy="51.3" r="0.6" fill="#fff" />
      </g>
    </g>
  );
}

const COATS: Record<Theme, string> = {
  tech: "#424650", design: "#c99b42", architecture: "#a8cbd6", health: "#4a9992",
  culinary: "#f1ede6", business: "#39465c", science: "#f3f3ef", education: "#9b8978",
  law: "#424650", media: "#66869a", general: "#0c45b0",
};

function Outfit({ theme }: { theme: Theme }) {
  return (
    <g>
      <path d="M13 120 Q16 96 40 86 L53 81 L71 81 L87 87 Q107 96 110 120 Z" fill={COATS[theme]} stroke={theme === "culinary" ? "#cfc8bc" : "none"} strokeWidth="1.5" />
      <path d="M48 83 L61 96 L74 83 L70 110 L56 110 Z" fill="#f8e8d7" />
      {(theme === "business" || theme === "law") && <path d="M42 87 L54 108 L60 97 L49 84 M79 87 L70 108 L64 97 L73 84" fill="#303b4d" />}
      {(theme === "science" || theme === "health") && <path d="M36 88 L49 83 L55 112 L48 120 L24 120 Z M79 85 L91 91 L103 120 L73 120 L68 112 Z" fill="#f1ede6" stroke="#cfc8bc" strokeWidth="1.5" />}
      {(theme === "culinary" || theme === "science" || theme === "health") && <path d="M33 105 L30 115 M89 104 L94 115" fill="none" stroke="#cfc8bc" strokeWidth="1" />}
      {theme === "tech" && <g><path d="M61 98 V120 M43 88 L53 98 M79 88 L70 98" stroke="#c0c4c6" strokeWidth="1.5" /><rect x="78" y="105" width="19" height="12" rx="2" fill="#adb9ba" /><path d="M84 110 L87 108 L85 113" fill="none" stroke="#4e5b62" strokeWidth="1" /></g>}
      {theme === "design" && <path d="M53 84 Q61 90 71 84 L72 96 Q61 102 52 96 Z" fill="#b38537" />}
      {theme === "architecture" && <g><path d="M46 84 L54 98 L61 93 L68 98 L77 84" fill="#d4e7e9" /><path d="M83 105 L104 97 L108 107 L87 115 Z" fill="#e5eef0" stroke="#88a5af" strokeWidth="1" /><circle cx="105" cy="102" r="4" fill="#c5dadd" /></g>}
      {theme === "health" && <g><path d="M49 88 Q47 105 61 106 Q74 105 73 88 M61 106 V111" fill="none" stroke="#536b70" strokeWidth="1.5" /><circle cx="61" cy="113" r="2" fill="#536b70" /></g>}
      {theme === "culinary" && <g><path d="M61 90 V120" stroke="#c9c9c4" strokeWidth="1" />{[96, 104, 112].map((y) => <g key={y}><circle cx="56" cy={y} r="1" fill="#888e91" /><circle cx="67" cy={y} r="1" fill="#888e91" /></g>)}</g>}
      {theme === "education" && <g><rect x="68" y="100" width="26" height="20" rx="2" fill="#697e86" /><path d="M80 102 V119" stroke="#dce5dc" strokeWidth="1" /></g>}
      {theme === "law" && <path d="M80 94 V102 M75 97 H85 M76 97 L74 100 H78 Z M84 97 L82 100 H86 Z" stroke="#d3b66e" strokeWidth="1" fill="none" />}
      {theme === "business" && <rect x="75" y="101" width="23" height="17" rx="2" fill="#687d89" />}
      {theme === "media" && <g><path d="M39 88 L74 120" stroke="#3f5663" strokeWidth="3" /><rect x="70" y="106" width="20" height="13" rx="2" fill="#3f5663" /><circle cx="80" cy="112" r="4" fill="#a9c0c5" /></g>}
      {theme === "general" && <path d="M40 87 L57 120" stroke="#4d6259" strokeWidth="7" />}
    </g>
  );
}

function Headwear({ theme }: { theme: Theme }) {
  return (
    <g>
      {theme === "architecture" && <><path d="M29 36 Q31 14 62 15 Q88 15 94 36 L99 39 L26 39 Z" fill="#f1ede6" stroke="#cfc8bc" strokeWidth="1.5" /><path d="M48 19 Q61 16 74 19" fill="none" stroke="#cfc8bc" strokeWidth="1" /></>}
      {theme === "culinary" && <path d="M38 34 L36 22 Q29 12 39 9 Q45 2 53 8 Q62 1 69 8 Q79 3 84 12 Q93 15 88 24 L86 34 Z" fill="#f1ede6" stroke="#cfc8bc" strokeWidth="1.5" />}
      {theme === "tech" && <g><path d="M34 49 Q29 24 60 25 Q86 23 92 42" fill="none" stroke="#434a53" strokeWidth="2" /><rect x="31" y="43" width="5" height="13" rx="2" fill="#434a53" /><path d="M34 55 Q35 64 44 64" fill="none" stroke="#434a53" strokeWidth="1.5" /></g>}
      {theme === "design" && <g><circle cx="53" cy="54" r="8" fill="none" stroke="#55505a" strokeWidth="1.5" /><circle cx="77" cy="52" r="8" fill="none" stroke="#55505a" strokeWidth="1.5" /><path d="M61 53 L69 52 M85 50 L92 46 M34 39 L43 17" stroke="#55505a" strokeWidth="1.5" /></g>}
      {theme === "science" && <g><path d="M37 39 Q61 31 89 37" fill="none" stroke="#61767c" strokeWidth="2" /><rect x="43" y="32" width="15" height="9" rx="3" fill="#d4e6e7" stroke="#61767c" strokeWidth="1" /><rect x="64" y="31" width="15" height="9" rx="3" fill="#d4e6e7" stroke="#61767c" strokeWidth="1" /></g>}
    </g>
  );
}

/**
 * `standing` draws the whole fox (legs, tail, paws); otherwise a bust. `cheer` raises both paws (the end of a level).
 * Decorative by default; pass `label` when the fox carries meaning.
 */
export function Fox({ theme, size = 120, standing = false, cheer = false, label, className = "" }: {
  theme: Theme;
  size?: number;
  standing?: boolean;
  cheer?: boolean;
  label?: string;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={standing ? size * 1.3 : size}
      viewBox={standing ? "0 0 120 156" : "0 0 120 120"}
      className={className}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
    >
      {standing && (
        <g>
          <ellipse cx="62" cy="150" rx="48" ry="3" fill="#493a39" opacity="0.14" />
          <path className="fox-tail" d="M32 125 C7 129 3 105 6 88 Q23 96 30 106 L47 116 Z" fill="#cc6021" />
          <path className="fox-tail" d="M6 88 Q17 92 22 99 L16 98 L16 103 L10 100 Z" fill="#f9e8d3" />
          <path d="M28 115 H98 L89 144 H70 L63 128 L56 144 H36 Z" fill="#494a55" />
          <path d="M35 140 H56 V149 H29 Q27 144 35 140 Z M70 140 H89 Q101 143 100 149 H70 Z" fill="#34313c" />
        </g>
      )}
      <Outfit theme={theme} />
      {standing && !cheer && (
        <g>
          <path d="M32 97 Q26 108 26 117 M91 98 Q99 110 98 117" stroke="#493a39" strokeOpacity="0.30" strokeWidth="1.8" fill="none" strokeLinecap="round" />
          <path d="M15 119 Q13 126 21 127 Q28 126 28 120 Z M96 120 Q98 128 106 124 L108 120 Z" fill="#a6572e" />
        </g>
      )}
      {cheer && (
        <g className="fox-cheer">
          <path d="M24 96 Q14 80 12 62 M98 96 Q108 80 110 62" stroke={COATS[theme]} strokeWidth="11" fill="none" strokeLinecap="round" />
          <circle cx="12" cy="58" r="7" fill="#a6572e" />
          <circle cx="110" cy="58" r="7" fill="#a6572e" />
        </g>
      )}
      {/* the head is its own group so it can lag behind the body when the fox bobs (see .fox-head in globals.css) */}
      <g className="fox-head">
        <FoxHead />
        <Headwear theme={theme} />
      </g>
    </svg>
  );
}
