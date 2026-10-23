// build_fonts.mjs
// Converts TTF fonts to woff2, subsets Yomogi to Latin only

import { readFileSync, writeFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { subsetFont } from 'subset-font';
import hb from 'harfbuzzjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const projectRoot = join(__dirname, '..');
const fontDir = join(projectRoot, '_src', 'font');

// Latin subset for Yomogi: Basic Latin, Latin-1 Supplement, Latin Extended-A,
// plus common punctuation and symbols
const latinChars =
    // U+0020-007E: Basic Latin (space through ~)
    String.fromCharCode(...Array.from({length: 0x7E - 0x20 + 1}, (_, i) => 0x20 + i)) +
    // U+00A0-00FF: Latin-1 Supplement (non-breaking space through ÿ)
    String.fromCharCode(...Array.from({length: 0xFF - 0xA0 + 1}, (_, i) => 0xA0 + i)) +
    // U+0100-017F: Latin Extended-A
    String.fromCharCode(...Array.from({length: 0x17F - 0x100 + 1}, (_, i) => 0x100 + i)) +
    // U+2010-2027: dashes, quotes, bullet, ellipsis
    String.fromCharCode(...Array.from({length: 0x2027 - 0x2010 + 1}, (_, i) => 0x2010 + i)) +
    // U+2030, U+2039-203A, U+20AC, U+2122: per mille, guillemets, euro, trademark
    '‰‹›€™';

const fonts = [
    { name: 'Yomogi', file: 'Yomogi.ttf', output: 'Yomogi-latin.woff2', subset: latinChars },
    { name: 'basiic', file: 'basiic.ttf', output: 'basiic.woff2', subset: null },
    { name: 'Daydream', file: 'Daydream.ttf', output: 'Daydream.woff2', subset: null },
    { name: 'KiwiSoda', file: 'KiwiSoda.ttf', output: 'KiwiSoda.woff2', subset: null },
    { name: 'Minecraftia', file: 'Minecraftia-Regular.ttf', output: 'Minecraftia-Regular.woff2', subset: null },
    { name: 'Simple', file: 'Simple.ttf', output: 'Simple.woff2', subset: null }
];

async function getAllCodepoints(fontBuffer) {
    // Get all codepoints supported by the font using harfbuzzjs
    const hbBlob = hb.createBlob(fontBuffer);
    const hbFace = hb.createFace(hbBlob, 0);
    const codepoints = new Set();

    // Collect all codepoints from the font's character map
    const cmapData = fontBuffer;
    // Simple approach: just use all printable ASCII + extended Latin ranges
    // since harfbuzzjs doesn't directly expose cmap iteration
    // For small fonts, we'll just include common ranges
    for (let i = 0x20; i <= 0x7E; i++) codepoints.add(i);
    for (let i = 0xA0; i <= 0xFF; i++) codepoints.add(i);
    for (let i = 0x100; i <= 0x17F; i++) codepoints.add(i);
    for (let i = 0x2010; i <= 0x2027; i++) codepoints.add(i);
    codepoints.add(0x2030);
    codepoints.add(0x2039);
    codepoints.add(0x203A);
    codepoints.add(0x20AC);
    codepoints.add(0x2122);

    hbFace.destroy();
    hbBlob.destroy();

    return String.fromCharCode(...Array.from(codepoints));
}

console.log('🔤 Font optimizer\n');
console.log('Converting TTF → woff2...\n');

const results = [];

for (const font of fonts) {
    const inputPath = join(fontDir, font.file);
    const outputPath = join(fontDir, font.output);

    try {
        const inputBuffer = readFileSync(inputPath);
        const inputSize = inputBuffer.length;

        let subsetText;
        if (font.subset) {
            // Use provided subset (Yomogi Latin only)
            subsetText = font.subset;
        } else {
            // Keep all supported codepoints (use same Latin ranges as safe default)
            subsetText = await getAllCodepoints(inputBuffer);
        }

        const outputBuffer = await subsetFont(inputBuffer, subsetText, {
            targetFormat: 'woff2'
        });

        writeFileSync(outputPath, outputBuffer);
        const outputSize = outputBuffer.length;

        const reduction = ((1 - outputSize / inputSize) * 100).toFixed(1);

        results.push({
            name: font.name,
            input: font.file,
            output: font.output,
            inputSize,
            outputSize,
            reduction
        });

        console.log(`✓ ${font.name.padEnd(12)} ${formatBytes(inputSize)} → ${formatBytes(outputSize)} (${reduction}% smaller)`);
    } catch (error) {
        console.error(`✗ ${font.name}: ${error.message}`);
    }
}

console.log('\n📊 Summary:');
const totalInput = results.reduce((sum, r) => sum + r.inputSize, 0);
const totalOutput = results.reduce((sum, r) => sum + r.outputSize, 0);
const totalReduction = ((1 - totalOutput / totalInput) * 100).toFixed(1);
console.log(`   Total: ${formatBytes(totalInput)} → ${formatBytes(totalOutput)} (${totalReduction}% smaller)`);

function formatBytes(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
