import UI from './app/ui.js';

const uploadButton = document.createElement('button');
uploadButton.id = 'sharpboy_upload_xml_button';
uploadButton.type = 'button';
uploadButton.className = 'noVNC_button';
uploadButton.textContent = 'Upload';
uploadButton.title = 'Upload an XML strategy from this device';
uploadButton.setAttribute('aria-label', uploadButton.title);
Object.assign(uploadButton.style, {
    width: '50px',
    height: '42px',
    color: '#fff',
    backgroundColor: 'rgba(0, 0, 0, 0.2)',
    fontSize: '10px',
    fontWeight: 'bold',
    cursor: 'pointer',
});

const fileInput = document.createElement('input');
fileInput.type = 'file';
fileInput.accept = '.xml,application/xml,text/xml';
fileInput.hidden = true;
fileInput.setAttribute('aria-label', 'Choose an XML strategy file');
document.body.appendChild(fileInput);

const showStatus = (message, type = 'normal') => {
    UI.showStatus(message, type, 5000);
};

uploadButton.addEventListener('click', () => fileInput.click());
fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    fileInput.value = '';
    if (!file) return;

    try {
        if (!file.name.toLowerCase().endsWith('.xml')) {
            throw new Error('Choose an XML strategy file.');
        }

        const xml = await file.text();
        if (!/<xml\b/i.test(xml)) {
            throw new Error('The selected file does not contain a Blockly XML strategy.');
        }

        if (!UI.connected || !UI.rfb || UI.rfb.viewOnly) {
            throw new Error('Connect to the VNC desktop in interactive mode before uploading.');
        }

        const rfb = UI.rfb;
        rfb.clipboardPasteFrom(xml);
        window.setTimeout(() => {
            if (UI.rfb !== rfb) return;
            rfb.focus();
            rfb.sendKey(0xffe3, 'ControlLeft', true);
            rfb.sendKey(0x76, 'KeyV');
            rfb.sendKey(0xffe3, 'ControlLeft', false);
            showStatus('XML sent to Deriv Bot. The strategy preview should open.');
        }, 250);
    } catch (error) {
        showStatus(error instanceof Error ? error.message : 'The XML file could not be uploaded.', 'error');
    }
});

const clipboardButton = document.getElementById('noVNC_clipboard_button');
if (clipboardButton) {
    clipboardButton.insertAdjacentElement('afterend', uploadButton);
}
