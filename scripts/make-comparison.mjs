import { writeFileSync } from "node:fs";

const outputDir = new URL("../docs/", import.meta.url);
const fontBody = "Avenir Next, Helvetica Neue, PingFang SC, sans-serif";
const fontMono = "SF Mono, Menlo, Monaco, monospace";

const copy = {
  en: {
    brand: "Foldable Content",
    kicker: "FOR OBSIDIAN",
    headline: "Keep the guide short. Keep the details.",
    sub: "Long command output belongs in the note — just not in the way.",
    beforeBadge: "WITHOUT A FOLD",
    afterBadge: "WITH FOLDABLE CONTENT",
    step2: "Step 2 · Build the service",
    desc2: "Run the build locally and check the exit code.",
    beforeHint: "↓  Step 3 is pushed far below the screen.",
    afterHint: "Click the fold header to expand it when needed.",
    hiddenLabel: "Full build output",
    meta: "bash · 19 lines",
    callout: "Build passed. Continue with Step 3.",
    step3: "Step 3 · Verify the service",
    desc3: "Make sure the service is ready.",
    stat: "19 lines of output  →  1 compact fold",
    tagline: "Same note. Same detail. A calmer tutorial.",
    foot: "Illustrative example · Foldable Content for Obsidian",
  },
  zh: {
    brand: "Foldable Content",
    kicker: "OBSIDIAN 插件",
    headline: "教程正文保持简短，细节随用随看。",
    sub: "把冗长的命令输出收进折叠单元：正文更清爽，信息一条不少。",
    beforeBadge: "没有折叠",
    afterBadge: "使用 FOLDABLE CONTENT",
    step2: "第 2 步 · 构建服务",
    desc2: "在本地构建并检查退出码。",
    beforeHint: "↓ 第 3 步被挤到了屏幕外。",
    afterHint: "需要细节时，点击折叠标题展开。",
    hiddenLabel: "完整构建输出",
    meta: "bash · 19 行",
    callout: "构建通过，可以继续第 3 步。",
    step3: "第 3 步 · 验证服务",
    desc3: "确认服务已经就绪。",
    stat: "19 行输出  →  1 个折叠单元",
    tagline: "同样内容，同样完整，阅读更清爽。",
    foot: "效果示意 · Foldable Content for Obsidian",
  },
};

const outputLines = [
  "> demo-api@0.4.2 build",
  "> tsc --noEmit && node scripts/bundle.mjs",
  "",
  "✓ TypeScript type check passed",
  "✓ Server entry bundled → server.js",
  "✓ Static assets manifest written",
  "✓ Build finished in 3.84s",
  "",
  "Build finished successfully.",
  "ok 1 — health endpoint",
  "ok 2 — database connection",
  "ok 3 — cache",
  "ok 4 — authentication",
  "ok 5 — route table",
  "ok 6 — response schema",
  "ok 7 — error format",
  "ok 8 — log output",
  "ok 9 — startup check",
  "ok 10 — exit code",
];

const esc = (value) =>
  String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");

const text = (x, y, value, attrs = "") =>
  `<text x="${x}" y="${y}" ${attrs}>${esc(value)}</text>`;

function codeLine(x, y, value, { fill = "#dedbea", size = 17, weight = 400 } = {}) {
  let color = fill;
  if (value.startsWith("$ ")) color = "#d7c7ff";
  if (value.startsWith("✓")) color = "#b4e4c9";
  if (value.startsWith("> ")) color = "#c8c3dc";
  if (/^\d+$/.test(value)) color = "#98d6c2";
  return text(x, y, value, `font-family="${fontMono}" font-size="${size}" font-weight="${weight}" fill="${color}"`);
}

function copyGlyph(x, y, color = "#8e8a9f") {
  return `
    <g fill="none" stroke="${color}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
      <rect x="${x + 3}" y="${y + 3}" width="11" height="12" rx="2"/>
      <path d="M ${x + 7} ${y + 3} v -2 a 2 2 0 0 1 2 -2 h 9 a 2 2 0 0 1 2 2 v 10 a 2 2 0 0 1 -2 2 h -2"/>
    </g>`;
}

function chevron(x, y, direction = "down", color = "#5f5a70") {
  const path =
    direction === "right"
      ? `M ${x} ${y} l 5 5 l -5 5`
      : `M ${x} ${y} l 5 5 l 5 -5`;
  return `<path d="${path}" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`;
}

function makeSvg(locale) {
  const c = copy[locale];
  const zh = locale === "zh";
  const headlineSize = zh ? 56 : 49;
  const W = 1600;
  const H = 980;

  const panelX = [72, 840];
  const panelW = 688;
  const panelY = 208;
  const panelH = 638;

  const fadeStart = 700;
  const fadeEnd = 786;

  const svg = [];
  svg.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">`);
  svg.push(`
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#faf8ff"/>
      <stop offset="0.55" stop-color="#f8f5fb"/>
      <stop offset="1" stop-color="#f4eee5"/>
    </linearGradient>
    <filter id="shadow" x="-20%" y="-20%" width="140%" height="150%">
      <feDropShadow dx="0" dy="11" stdDeviation="18" flood-color="#2c1d50" flood-opacity="0.09"/>
    </filter>
    <linearGradient id="codeFade" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#1b1924" stop-opacity="0"/>
      <stop offset="0.55" stop-color="#1b1924" stop-opacity="0.92"/>
      <stop offset="1" stop-color="#1b1924" stop-opacity="1"/>
    </linearGradient>
    <clipPath id="leftCodeClip">
      <rect x="${panelX[0] + 24}" y="349" width="${panelW - 48}" height="440" rx="14"/>
    </clipPath>
    <linearGradient id="accent" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#7357c7"/>
      <stop offset="1" stop-color="#a083ec"/>
    </linearGradient>
    <radialGradient id="glowA" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0" stop-color="#b79df4" stop-opacity="0.23"/>
      <stop offset="1" stop-color="#b79df4" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="glowB" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0" stop-color="#f3c391" stop-opacity="0.25"/>
      <stop offset="1" stop-color="#f3c391" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="url(#bg)"/>
  <circle cx="1390" cy="90" r="320" fill="url(#glowA)"/>
  <circle cx="120" cy="920" r="310" fill="url(#glowB)"/>
  `);

  // Header / brand.
  svg.push(`
  <g>
    <rect x="76" y="41" width="30" height="30" rx="9" fill="#6e50c9"/>
    <path d="M 86 52 l 5 4.5 l -5 4.5" fill="none" stroke="#ffffff" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>
    <rect x="97" y="53" width="13" height="7" rx="3.5" fill="#d7c7ff"/>
    ${text(118, 63, c.brand, `font-family="${fontBody}" font-size="21" font-weight="700" fill="#25212f"`)}
    <rect x="1360" y="42" width="166" height="30" rx="15" fill="#ffffff" fill-opacity="0.72" stroke="#dcd4e8"/>
    ${text(1443, 63, c.kicker, `font-family="${fontBody}" font-size="12" font-weight="700" letter-spacing="1.8" text-anchor="middle" fill="#67508f"`)}
  </g>
  ${text(76, 132, c.headline, `font-family="${fontBody}" font-size="${headlineSize}" font-weight="700" letter-spacing="${zh ? -0.5 : -1.2}" fill="#201c2b"`)}
  ${text(77, 175, c.sub, `font-family="${fontBody}" font-size="21" fill="#5e5a70"`)}
  `);

  for (const [index, x] of panelX.entries()) {
    const isAfter = index === 1;
    svg.push(`<g filter="url(#shadow)"><rect x="${x}" y="${panelY}" width="${panelW}" height="${panelH}" rx="22" fill="#ffffff" stroke="${isAfter ? "#d6c9ef" : "#e9e2da"}" stroke-width="1.5"/></g>`);

    const badgeFill = isAfter ? "#eee8fd" : "#fff0e2";
    const badgeText = isAfter ? "#5d3cac" : "#9a4c17";
    const badgeWidth = zh ? (isAfter ? 232 : 150) : (isAfter ? 234 : 168);
    svg.push(`<rect x="${x + 24}" y="232" width="${badgeWidth}" height="30" rx="15" fill="${badgeFill}"/>`);
    svg.push(text(x + 24 + badgeWidth / 2, 252, isAfter ? c.afterBadge : c.beforeBadge, `font-family="${fontBody}" font-size="12.5" font-weight="700" letter-spacing="${zh ? 0.2 : 1.2}" text-anchor="middle" fill="${badgeText}"`));

    svg.push(text(x + 24, 305, isAfter ? c.step2 : c.step2, `font-family="${fontBody}" font-size="28" font-weight="700" fill="#272231"`));
    svg.push(text(x + 24, 337, c.desc2, `font-family="${fontBody}" font-size="17" fill="#666176"`));

    // Shared code block chrome.
    svg.push(`<rect x="${x + 24}" y="350" width="${panelW - 48}" height="${isAfter ? 184 : 440}" rx="14" fill="#1b1924"/>`);
    svg.push(text(x + 49, 392, "$ npm run build", `font-family="${fontMono}" font-size="18" fill="#d6c9ff"`));

    if (!isAfter) {
      svg.push(`<g clip-path="url(#leftCodeClip)">`);
      let y = 430;
      for (const line of outputLines) {
        svg.push(codeLine(x + 47, y, line, { size: 16.2 }));
        y += 25;
      }
      svg.push(`<rect x="${x + 24}" y="${fadeStart}" width="${panelW - 48}" height="${fadeEnd - fadeStart}" fill="url(#codeFade)"/>`);
      svg.push(text(x + 49, 780, zh ? "…还有 9 行" : "…9 more lines", `font-family="${fontBody}" font-size="16" font-style="italic" fill="#aaa4c1"`));
      svg.push(`</g>`);
      svg.push(text(x + 24, 821, c.beforeHint, `font-family="${fontBody}" font-size="16.5" font-weight="500" fill="#a25425"`));
    } else {
      // The collapsed fold bar is drawn as the in-code widget from the plugin.
      svg.push(`<rect x="${x + 45}" y="409" width="${panelW - 90}" height="48" rx="11" fill="#f3effc" stroke="#cbb8f2" stroke-width="1.3"/>`);
      svg.push(chevron(x + 64, 424, "right", "#5b4a7c"));
      svg.push(text(x + 91, 440, c.hiddenLabel, `font-family="${fontBody}" font-size="18" font-weight="650" fill="#291f3d"`));
      svg.push(text(x + panelW - 104, 438, c.meta, `font-family="${fontBody}" font-size="14" text-anchor="end" fill="#736988"`));
      svg.push(copyGlyph(x + panelW - 88, 426, "#766e8e"));
      svg.push(text(x + 49, 499, "$ echo $?", `font-family="${fontMono}" font-size="18" fill="#d6c9ff"`));
      svg.push(text(x + 49, 525, "0", `font-family="${fontMono}" font-size="18" fill="#98d6c2"`));

      svg.push(`<rect x="${x + 24}" y="545" width="${panelW - 48}" height="46" rx="12" fill="#ecf8f1" stroke="#c9ead8" stroke-width="1.2"/>`);
      svg.push(text(x + 48, 574, "✓", `font-family="${fontBody}" font-size="19" font-weight="700" fill="#207d5a"`));
      svg.push(text(x + 72, 574, c.callout, `font-family="${fontBody}" font-size="17" font-weight="550" fill="#215d48"`));

      svg.push(text(x + 24, 631, c.step3, `font-family="${fontBody}" font-size="27" font-weight="700" fill="#272231"`));
      svg.push(text(x + 24, 663, c.desc3, `font-family="${fontBody}" font-size="17" fill="#666176"`));
      svg.push(`<rect x="${x + 24}" y="683" width="${panelW - 48}" height="82" rx="12" fill="#f2f0f5" stroke="#e4dfea"/>`);
      svg.push(text(x + 46, 717, "$ systemctl is-active demo-api", `font-family="${fontMono}" font-size="17" fill="#655076"`));
      svg.push(text(x + 46, 746, "active", `font-family="${fontMono}" font-size="17" fill="#217b5b"`));
      svg.push(text(x + 24, 815, c.afterHint, `font-family="${fontBody}" font-size="16.5" font-weight="500" fill="#6950a9"`));
    }
  }

  // Comparison arrow between the two note states.
  svg.push(`
  <g filter="url(#shadow)">
    <circle cx="800" cy="503" r="29" fill="#6e50c9"/>
    <path d="M 786 503 h 26 M 802 491 l 12 12 l -12 12" fill="none" stroke="#ffffff" stroke-width="3.3" stroke-linecap="round" stroke-linejoin="round"/>
  </g>`);

  // Closing statement.
  svg.push(`<rect x="74" y="885" width="5" height="44" rx="2.5" fill="url(#accent)"/>`);
  svg.push(text(95, 918, c.stat, `font-family="${fontBody}" font-size="27" font-weight="700" fill="#302541"`));
  svg.push(text(1526, 916, c.tagline, `font-family="${fontBody}" font-size="19" fill="#5e5178" text-anchor="end"`));
  svg.push(text(76, 957, c.foot, `font-family="${fontBody}" font-size="13" fill="#8c8498"`));
  svg.push(`<rect x="0" y="976" width="${W}" height="4" fill="url(#accent)"/>`);
  svg.push(`</svg>`);
  return svg.join("\n");
}

for (const locale of ["en", "zh"]) {
  const filename = `before-after${locale === "zh" ? ".zh" : ""}.svg`;
  writeFileSync(new URL(filename, outputDir), makeSvg(locale));
  console.log(`wrote docs/${filename}`);
}
