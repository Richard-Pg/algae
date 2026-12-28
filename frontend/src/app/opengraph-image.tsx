import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

export const alt = "AlgaeAI: identify algae and diatoms from a photo";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const dynamic = "force-static";

const font = (path: string) => readFile(join(process.cwd(), "node_modules/@fontsource", path));

export default async function OpenGraphImage() {
  const [serif, italic, sans] = await Promise.all([
    font("instrument-serif/files/instrument-serif-latin-400-normal.woff"),
    font("instrument-serif/files/instrument-serif-latin-400-italic.woff"),
    font("instrument-sans/files/instrument-sans-latin-500-normal.woff"),
  ]);
  // Drawn cells in the brand colours: a field of view with a few colonies.
  const cells = Array.from({ length: 34 }, (_, i) => {
    const angle = i * 2.399963;
    const radius = 30 * Math.sqrt(i + 0.6);
    return { x: 200 + radius * Math.cos(angle), y: 200 + radius * Math.sin(angle), r: 9 + ((i * 7) % 6) };
  });
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: "#0e1714", color: "#e8efeb", padding: 72, alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", flexDirection: "column", width: 640 }}>
          <div style={{ fontFamily: "Sans", fontSize: 34, color: "#9fd18b" }}>AlgaeAI</div>
          <div style={{ display: "flex", flexWrap: "wrap", fontFamily: "Serif", fontSize: 92, lineHeight: 1.02, marginTop: 28, color: "#ffffff" }}>
            <span>What’s under your&nbsp;</span>
            <span style={{ fontFamily: "SerifItalic" }}>microscope</span>
            <span>?</span>
          </div>
          <div style={{ fontFamily: "Sans", fontSize: 31, lineHeight: 1.4, marginTop: 30, color: "#a9b8b0" }}>
            Identify algae and diatoms from a photo, and check whether they can be harmful.
          </div>
        </div>
        <svg width="400" height="400" viewBox="0 0 400 400">
          <circle cx="200" cy="200" r="196" fill="#16231d" stroke="#2c3b34" strokeWidth="4" />
          {cells.map((c, i) => (
            <circle key={i} cx={c.x} cy={c.y} r={c.r} fill="#9fd18b" opacity={0.45 + (i % 4) * 0.15} />
          ))}
        </svg>
      </div>
    ),
    {
      ...size,
      fonts: [
        { name: "Serif", data: serif },
        { name: "SerifItalic", data: italic },
        { name: "Sans", data: sans },
      ],
    },
  );
}
