import React from 'react';
import { observer } from 'mobx-react-lite';
import { botNotification } from '@/components/bot-notification/bot-notification';
import { notification_message } from '@/components/bot-notification/bot-notification-utils';
import { DBOT_TABS } from '@/constants/bot-contents';
import { useStore } from '@/hooks/useStore';
import { localize } from '@deriv-com/translations';
import { useDevice } from '@deriv-com/ui';

const isFileDrag = (event: DragEvent) => Array.from(event.dataTransfer?.types ?? []).includes('Files');

const XmlUploadBridge = observer(() => {
    const { dashboard, load_modal } = useStore();
    const { isDesktop } = useDevice();
    const [isDraggingFile, setIsDraggingFile] = React.useState(false);

    const openLocalImport = React.useCallback(() => {
        dashboard.setActiveTab(DBOT_TABS.BOT_BUILDER);
        load_modal.setActiveTabIndex(isDesktop ? 1 : 0);
        load_modal.toggleTourLoadModal(true);
    }, [dashboard, isDesktop, load_modal]);

    const importFile = React.useCallback(
        (file: File, dropEvent: DragEvent | null = null) => {
            openLocalImport();
            if (!load_modal.handleLocalFile(file, dropEvent)) {
                botNotification(notification_message().xml_import_error, undefined, {
                    className: 'error-toast',
                });
            }
        },
        [load_modal, openLocalImport]
    );

    React.useEffect(() => {
        const handlePaste = (event: ClipboardEvent) => {
            const xml = event.clipboardData?.getData('text/plain') || event.clipboardData?.getData('text') || '';
            if (!/<xml\b/i.test(xml)) return;

            event.preventDefault();
            event.stopPropagation();
            importFile(new File([xml], 'uploaded-strategy.xml', { type: 'application/xml' }));
        };

        const handleDragOver = (event: DragEvent) => {
            if (!isFileDrag(event)) return;
            event.preventDefault();
            setIsDraggingFile(true);
        };

        const handleDragLeave = (event: DragEvent) => {
            if (event.relatedTarget === null) setIsDraggingFile(false);
        };

        const handleDrop = (event: DragEvent) => {
            setIsDraggingFile(false);

            const file = event.dataTransfer?.files[0];
            if (!file) return;

            const target = event.target;
            if (target instanceof Element && target.closest('.load-strategy__local-dropzone-area')) return;

            event.preventDefault();
            event.stopPropagation();
            importFile(file, event);
        };

        window.addEventListener('dragenter', handleDragOver);
        window.addEventListener('dragover', handleDragOver);
        window.addEventListener('dragleave', handleDragLeave);
        window.addEventListener('drop', handleDrop, true);
        window.addEventListener('paste', handlePaste, true);

        return () => {
            window.removeEventListener('dragenter', handleDragOver);
            window.removeEventListener('dragover', handleDragOver);
            window.removeEventListener('dragleave', handleDragLeave);
            window.removeEventListener('drop', handleDrop, true);
        window.removeEventListener('paste', handlePaste, true);
        };
    }, [importFile]);

    return (
        <>
            {isDraggingFile && (
            <div className='xml-upload-bridge__drop-overlay' role='status' aria-live='polite'>
                <div className='xml-upload-bridge__drop-message'>{localize('Drop your XML file to upload it')}</div>
                </div>
            )}
        </>
    );
});

export default XmlUploadBridge;
