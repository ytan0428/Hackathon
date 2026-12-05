
import sharp from "sharp";
import { mkdir } from "node:fs/promises";

const svg = `
<svg xmlns="http://www.w3.org/2000/svg"
     width="512" height="512" viewBox="0 0 200 200">

  <rect width="200" height="200" fill="#0F766E"/>

  <path d="M48 95 L100 49 L152 95"
        fill="none"
        stroke="white"
        stroke-width="9"
        stroke-linecap="round"
        stroke-linejoin="round"/>

  <path d="M62 87 V144 H138 V87"
        fill="none"
        stroke="white"
        stroke-width="9"
        stroke-linejoin="round"/>

  <path d="M102 79 L86 105 L109 114 L93 139"
        fill="none"
        stroke="#99F6E4"
        stroke-width="8"
        stroke-linecap="round"
        stroke-linejoin="round"/>
</svg>
`;

async function main() {
  await mkdir("public", { recursive: true });

  const icons = [
    { size: 192, name: "icon-192.png" },
    { size: 512, name: "icon-512.png" },
    { size: 512, name: "icon-maskable.png" },
    { size: 180, name: "apple-touch-icon.png" },
  ];

  for (const icon of icons) {
    await sharp(Buffer.from(svg))
      .resize(icon.size, icon.size)
      .png()
      .toFile(`public/${icon.name}`);

    console.log(`Created public/${icon.name}`);
  }

  console.log("DefectAI app icons generated successfully.");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
