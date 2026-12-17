import React from 'react';
import { observer } from 'mobx-react-lite';
import { botNotification } from '@/components/bot-notification/bot-notification';
import { notification_message } from '@/components/bot-notification/bot-notification-utils';
import Button from '@/components/shared_ui/button';
import { DBOT_TABS } from '@/constants/bot-contents';
import { useStore } from '@/hooks/useStore';
import { LabelPairedFolderOpenMdRegularIcon } from '@deriv/quill-icons/LabelPaired';
import { localize } from '@deriv-com/translations';
import { useDevice } from '@deriv-com/ui';
import './floating-xml-upload.scss';

const isFileDrag = (event: DragEvent) => Array.from(event.dataTransfer?.types ?? []).includes('Files');

const FloatingXmlUpload = observer(() => {
    const { dashboard, load_modal } = useStore();
    const { isDesktop } = useDevice();
    const [isDraggingFile, setIsDraggingFile] = React.useState(false);
    const fileInputRef = React.useRef<HTMLInputElement>(null);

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

        return () => {
            window.removeEventListener('dragenter', handleDragOver);
            window.removeEventListener('dragover', handleDragOver);
            window.removeEventListener('dragleave', handleDragLeave);
            window.removeEventListener('drop', handleDrop, true);
        };
    }, [importFile]);

    const handleFileInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.currentTarget.files?.[0];
        event.currentTarget.value = '';
        if (file) importFile(file);
    };

    return (
        <div className='floating-xml-upload'>
            <input
                ref={fileInputRef}
                className='floating-xml-upload__input'
                type='file'
                accept='.xml,application/xml,text/xml'
                onChange={handleFileInputChange}
                data-testid='floating-xml-upload-input'
            />
            {!load_modal.is_load_modal_open && (
                <Button
                    className='floating-xml-upload__button'
                    type='button'
                    primary
                    medium
                    icon={<LabelPairedFolderOpenMdRegularIcon />}
                    text={localize('Upload XML')}
                    aria-label={localize('Upload XML')}
                    title={localize('Choose an XML file or drop it anywhere on this page')}
                    onClick={() => fileInputRef.current?.click()}
                />
            )}
            {isDraggingFile && (
                <div className='floating-xml-upload__drop-overlay' role='status' aria-live='polite'>
                    <div className='floating-xml-upload__drop-message'>
                        {localize('Drop your XML file to upload it')}
                    </div>
                </div>
            )}
        </div>
    );
});

export default FloatingXmlUpload;
