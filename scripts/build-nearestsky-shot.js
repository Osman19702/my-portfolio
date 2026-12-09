/**
 * Rebuilds img/nearestsky.png, the picture on the Nearest Sky card of the
 * Projects tab, from three of the app's App Store screenshots.
 *
 *   node scripts/build-nearestsky-shot.js            the screenshots as nearestsky.com serves them
 *   node scripts/build-nearestsky-shot.js <folder>   the same three files from a folder on disk
 *
 * The screenshots are the ones the app's website shows (assets/ in the
 * nearestsky-site repository): 660 x 1434 each, a headline above a phone.
 * The card wants what the other cards have, the screens themselves side by
 * side, so each phone is cut out of its screenshot and the three are set on
 * the app's night blue, 1200 x 750 like every picture on that tab.
 *
 * Run it again when the app's screenshots change, then check the picture's
 * alt text in index.html against the new screens: it describes them.
 * This is a development tool; the site itself has no build step.
 */
const fs = require('fs');
const path = require('path');
const { chromium } = require('@playwright/test');

const ROOT = path.resolve(__dirname, '..');
const OUTPUT = path.join(ROOT, 'img', 'nearestsky.png');
const SOURCE = 'https://nearestsky.com/assets/';

// Left to right: choosing the weather, a result nearby, a starry result far away.
const SHOTS = ['shot-choose.jpg', 'shot-sunshine.jpg', 'shot-stargazing.jpg'];
const SHOT = { width: 660, height: 1434 };

// Where the phone is in a screenshot, measured on the files (9 Dec 2026): its
// outer edge is a rounded rectangle from (78.5, 317.7) to (581.5, 1377.6)
// with a corner radius of 72.5. The cut is taken 1.5 px inside that edge, so
// that none of the screenshot's own background comes along at the rim.
const PHONE = { x: 80, y: 319.2, width: 500, height: 1057, radius: 71 };

const PICTURE = { width: 1200, height: 750, phoneHeight: 670, gap: 65 };
const BACKGROUND = 'radial-gradient(130% 150% at 78% -10%, #3a3476 0%, #1c1b47 42%, #0b0e28 100%)';

function fail(message) {
    console.error(message);
    process.exit(1);
}

async function read(name, folder) {
    if (folder) {
        const file = path.join(folder, name);
        if (!fs.existsSync(file)) fail(`No ${name} in ${folder}.`);
        return fs.readFileSync(file);
    }
    const response = await fetch(SOURCE + name);
    if (!response.ok) fail(`${SOURCE}${name} answered ${response.status}.`);
    return Buffer.from(await response.arrayBuffer());
}

(async () => {
    const folder = process.argv[2] ? path.resolve(process.argv[2]) : null;
    const scale = PICTURE.phoneHeight / PHONE.height;
    const phoneWidth = Math.round(PHONE.width * scale);
    const left = Math.round((PICTURE.width - SHOTS.length * phoneWidth - (SHOTS.length - 1) * PICTURE.gap) / 2);
    const top = (PICTURE.height - PICTURE.phoneHeight) / 2;

    // The screenshots go into the page as data, so the page itself asks for nothing.
    const phones = [];
    for (const [i, name] of SHOTS.entries()) {
        const data = (await read(name, folder)).toString('base64');
        phones.push(`<div class="phone" style="left: ${left + i * (phoneWidth + PICTURE.gap)}px"><img src="data:image/jpeg;base64,${data}" alt=""></div>`);
    }

    const html = `<!doctype html>
<meta charset="utf-8">
<style>
    html, body { margin: 0; }
    body { position: relative; overflow: hidden; width: ${PICTURE.width}px; height: ${PICTURE.height}px; background: ${BACKGROUND}; }
    .phone {
        position: absolute; top: ${top}px; width: ${phoneWidth}px; height: ${PICTURE.phoneHeight}px; overflow: hidden;
        border-radius: ${(PHONE.radius * scale).toFixed(2)}px;
        box-shadow: 0 0 0 1.5px rgba(255, 255, 255, .16), 0 26px 50px rgba(0, 0, 0, .5);
    }
    .phone img {
        position: absolute; display: block;
        left: ${(-PHONE.x * scale).toFixed(3)}px; top: ${(-PHONE.y * scale).toFixed(3)}px;
        width: ${(SHOT.width * scale).toFixed(3)}px; height: ${(SHOT.height * scale).toFixed(3)}px;
    }
</style>
${phones.join('')}`;

    const browser = await chromium.launch();
    try {
        const page = await browser.newPage({ viewport: { width: PICTURE.width, height: PICTURE.height }, deviceScaleFactor: 1 });
        await page.setContent(html, { waitUntil: 'load' });
        // A screenshot of another size would be cut in the wrong place without any error.
        const sizes = await page.evaluate(() => [...document.images].map((img) => `${img.naturalWidth} x ${img.naturalHeight}`));
        for (const [i, size] of sizes.entries()) {
            if (size !== `${SHOT.width} x ${SHOT.height}`) fail(`${SHOTS[i]} is ${size}, not ${SHOT.width} x ${SHOT.height}: measure the phone again (PHONE above).`);
        }
        await page.screenshot({ path: OUTPUT, type: 'png' });
    } finally {
        await browser.close();
    }
    console.log(`Wrote ${path.relative(ROOT, OUTPUT)} (${PICTURE.width} x ${PICTURE.height}) from ${folder || SOURCE}.`);
})().catch((error) => fail(error.stack || String(error)));
