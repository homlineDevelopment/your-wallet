import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

export const size = { width: 64, height: 64 };
export const contentType = "image/png";

export default async function Icon() {
  const artwork = await readFile(join(process.cwd(), "public", "ente-bank-logo.png"));
  return new ImageResponse(
    <div style={{ display: "flex", position: "relative", width: "100%", height: "100%", overflow: "hidden", borderRadius: 16, background: "#03060d" }}>
      {/* Original artwork, framed tightly so it remains readable in browser tabs. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img alt="" src={`data:image/png;base64,${artwork.toString("base64")}`} width={112} height={112} style={{ position: "absolute", left: -24, top: -24 }} />
    </div>,
    size,
  );
}
