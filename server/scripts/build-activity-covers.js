const fs = require("fs");
const path = require("path");
const sharp = require("sharp");

const dir = path.join(__dirname, "../public/static/activities");

// Illustrations are composed at thumbnail size so their silhouettes also read on the feed.
const scenes = {
  "guandan.png": {
    paper: "#ece3f6", halo: "#e1d4ef", ink: "#71568b",
    art: `
      <g transform="translate(43 37) rotate(-19 29 42)">
        <rect x="-4" y="4" width="57" height="81" rx="7" fill="#c1aacf" stroke="none"/>
        <rect x="-4" width="57" height="81" rx="7" fill="#cdb7e4"/>
        <rect x="1" y="5" width="47" height="71" rx="4" fill="url(#hatch)" stroke-width="1"/>
      </g>
      <g transform="translate(66 32) rotate(12 28 41)">
        <rect x="2" y="4" width="56" height="81" rx="7" fill="#b39bc4" stroke="none"/>
        <rect width="56" height="81" rx="7" fill="#fffaf6"/>
        <path d="m28 23 12 17-12 17-12-17z" fill="#a681bc"/>
        <path d="m9 8 3.2 4.5L9 17l-3.2-4.5zM47 64l3.2 4.5L47 73l-3.2-4.5z" fill="#a681bc" stroke-width="1"/>
      </g>
      <path d="m29 43 1.5-5 1.5 5 4 1.5-4 1.5-1.5 5-1.5-5-4-1.5z" fill="#fffaf6" stroke-width="1"/>
      <path d="m125 100 5 1m-6 6 3 3" fill="none"/>`,
  },
  "run.png": {
    paper: "#e0eee8", halo: "#cce2d6", ink: "#47766c",
    art: `
      <g transform="rotate(-13 83 83)">
        <path d="M29 88c8 0 12-1 16-5m-11 13h10m-6 8h8" stroke="#79a796" fill="none"/>
        <path d="M43 89c2-9 4-20 9-29 5 0 6 12 14 12 7 0 10-7 12-13l15 18 18 7c10 4 20 7 23 14 1 6-4 11-12 12H54c-10 0-16-8-11-21z" fill="#98c2b2"/>
        <path d="M79 61c5 1 9 8 13 13l-15 9-9-10z" fill="#f7f6e9"/>
        <path d="m78 72 9-5m-5 10 10-5m-5 10 10-5" fill="none" stroke-width="2.8"/>
        <path d="M44 90c7 2 13 3 19 1l15-7-9 12 22-7-9 10-29 2z" fill="#faf8ed" stroke-width="1.4"/>
        <path d="M42 97c14 5 31 4 46 4 14 0 30-1 45-6 4 8-1 13-12 15-24 3-46 2-68 1-9-1-14-6-11-14z" fill="#fffbec"/>
        <path d="m54 105 1 5m8-5 1 6m8-5v5m38-7 1 6m7-7 1 6" fill="none" stroke="#98af9f" stroke-width="1.3"/>
      </g>
      <path d="m28 72 11-4m-16-2 10-4m77-22 4-5" fill="none" stroke="#8bb6a4"/>
      <circle cx="122" cy="48" r="3" fill="#fff8d9" stroke="none"/>`,
  },
  "movie.png": {
    paper: "#f6e8df", halo: "#eedacc", ink: "#8a6667",
    art: `
      <g transform="rotate(-7 78 82)">
        <rect x="40" y="61" width="82" height="57" rx="6" fill="#d3afa6" stroke="none"/>
        <rect x="38" y="58" width="82" height="56" rx="5" fill="#dbaaa7"/>
        <rect x="38" y="56" width="82" height="13" rx="1.8" fill="#826579"/>
        <path d="m46 57-6 11h10l7-11zm23 0-7 11h11l7-11zm24 0-7 11h11l7-11z" fill="#fff3db" stroke="none"/>
        <g transform="rotate(-13 40 56)">
          <rect x="38" y="43" width="82" height="13" rx="2" fill="#826579"/>
          <path d="m44 44 7 11h10l-7-11zm23 0 7 11h11l-7-11zm24 0 7 11h11l-7-11z" fill="#fff3db" stroke="none"/>
        </g>
        <circle cx="42" cy="60" r="2" fill="#ffeacb" stroke="none"/>
        <path d="m76 77 13 8-13 8z" fill="#fff4df"/>
        <path d="M49 104h57m-48-5h15m13 0h11" fill="none" stroke="#fff1db" stroke-width="1.6"/>
      </g>
      <path d="m126 52 5-3m-1 10 6-1" fill="none" stroke="#c29a87"/>`,
  },
  "recruit.png": {
    paper: "#e4eaf5", halo: "#d2dced", ink: "#586e94",
    art: `
      <g transform="rotate(-12 82 81)">
        <path d="m66 90 8 26c1 4-1 6-4 7l-7 1c-3 0-5-2-6-5l-5-26z" fill="#849ac3"/>
        <path d="M47 71h17v23H47c-7 0-10-4-10-11s3-12 10-12z" fill="#a8b8d8"/>
        <path d="M58 70c18-2 34-10 47-22v66C89 101 75 95 58 93z" fill="#f8f6f1"/>
        <ellipse cx="105" cy="81" rx="9" ry="33" fill="#a7b8d7"/>
        <ellipse cx="106" cy="81" rx="4" ry="23" fill="#778bb3" stroke="none"/>
        <rect x="50" y="70" width="9" height="24" rx="3" fill="#92a6ca"/>
        <path d="M65 74c11-2 23-7 30-11" fill="none" stroke="#c5cde1" stroke-width="1.4"/>
      </g>
      <path d="m122 48 4-6m2 15 8-3m-6 11 6 1" fill="none" stroke="#8196b5"/>
      <path d="m35 53 2-5 2 5 5 2-5 2-2 5-2-5-5-2z" fill="#fff7da" stroke-width="1.2"/>`,
  },
  "city.png": {
    paper: "#e9eee0", halo: "#dbe3cb", ink: "#697a5e",
    art: `
      <g transform="rotate(6 78 91)">
        <path d="m32 68 30-12 32 10 30-13v54l-30 15-32-10-30 13z" fill="#b2c29e" stroke="none" transform="translate(2 4)"/>
        <path d="m32 68 30-12 32 10 30-13v54l-30 15-32-10-30 13z" fill="#f9f4de"/>
        <path d="M62 56v56l32 10V66z" fill="#c9dabc"/>
        <path d="m33 83 28-10m4 0 27 9m6 0 25-13m-74 10 1 16m51 12 21-10" fill="none" stroke="#c1c5a3" stroke-width="2.5"/>
        <path d="M41 104c6-12 15-13 23-9s18 11 26 4 12-12 13-18" fill="none" stroke="#9f86ad" stroke-width="2.5" stroke-dasharray="4 4"/>
        <circle cx="40" cy="105" r="3" fill="#fff9e9"/>
      </g>
      <path d="M110 50c0 11-16 28-16 28S78 61 78 50a16 16 0 0 1 32 0z" fill="#ad94c2" stroke="#79658a"/>
      <circle cx="94" cy="50" r="5.4" fill="#fff9eb" stroke="#79658a" stroke-width="1.3"/>
      <path d="m40 46 2-5 2 5 4 1.5-4 1.5-2 5-2-5-4-1.5z" fill="#fff9e9" stroke-width="1.2"/>`,
  },
};

function coverSvg({ paper, halo, ink, art }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="640" viewBox="0 0 160 160">
    <defs><pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0v6" stroke="#fff8ff" stroke-width="2" opacity=".7"/></pattern></defs>
    <rect width="160" height="160" fill="${paper}"/>
    <ellipse cx="80" cy="84" rx="61" ry="52" transform="rotate(-15 80 84)" fill="${halo}"/>
    <g stroke="${ink}" stroke-width="2.1" stroke-linejoin="round" stroke-linecap="round">${art}</g>
  </svg>`;
}

async function main() {
  fs.mkdirSync(dir, { recursive: true });
  for (const [name, scene] of Object.entries(scenes)) {
    const dest = path.join(dir, name);
    await sharp(Buffer.from(coverSvg(scene))).png({ palette: true }).toFile(dest);
    console.log(name, fs.statSync(dest).size);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
