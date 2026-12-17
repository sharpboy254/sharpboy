const fs = require('node:fs');
const path = require('node:path');

const webRoot = '/usr/share/novnc';
const htmlPath = path.join(webRoot, 'vnc.html');
const scriptPath = path.join(webRoot, 'sharpboy-upload-xml.js');
const sourcePath = path.join(__dirname, 'novnc-upload-xml.js');
const uiScript = '<script type="module" crossorigin="anonymous" src="app/ui.js"></script>';
const uploadScript = '<script type="module" crossorigin="anonymous" src="sharpboy-upload-xml.js"></script>';

if (!fs.existsSync(htmlPath) || !fs.existsSync(sourcePath)) {
    throw new Error('noVNC files or the XML upload module are missing.');
}

let html = fs.readFileSync(htmlPath, 'utf8');
if (!html.includes(uiScript)) {
    throw new Error('Could not locate the noVNC UI script in vnc.html.');
}

fs.copyFileSync(sourcePath, scriptPath);
if (!html.includes(uploadScript)) {
    html = html.replace(uiScript, `${uiScript}\n    ${uploadScript}`);
    fs.writeFileSync(htmlPath, html);
}

console.log('Installed the XML upload control in the noVNC drawer.');
