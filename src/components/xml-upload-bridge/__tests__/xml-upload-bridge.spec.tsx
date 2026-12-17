import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import XmlUploadBridge from '../xml-upload-bridge';
import { botNotification } from '@/components/bot-notification/bot-notification';
import { DBOT_TABS } from '@/constants/bot-contents';
import { useStore } from '@/hooks/useStore';
import { useDevice } from '@deriv-com/ui';

jest.mock('@/hooks/useStore', () => ({ useStore: jest.fn() }));
jest.mock('@deriv-com/ui', () => ({ useDevice: jest.fn() }));
jest.mock('@/components/bot-notification/bot-notification', () => ({ botNotification: jest.fn() }));
jest.mock('@/components/bot-notification/bot-notification-utils', () => ({
    notification_message: () => ({ xml_import_error: 'Unsupported XML file' }),
}));

const mockDashboard = {
    setActiveTab: jest.fn(),
};

const mockLoadModal = {
    is_load_modal_open: false,
    setActiveTabIndex: jest.fn(),
    toggleTourLoadModal: jest.fn(),
    handleLocalFile: jest.fn((_file: File, _dropEvent: DragEvent | null) => true),
};

describe('XmlUploadBridge', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockLoadModal.is_load_modal_open = false;
        mockLoadModal.handleLocalFile.mockReturnValue(true);
        (useStore as jest.Mock).mockReturnValue({
            dashboard: mockDashboard,
            load_modal: mockLoadModal,
        });
        (useDevice as jest.Mock).mockReturnValue({ isDesktop: true });
    });

    it('imports XML pasted from the noVNC clipboard', () => {
        render(<XmlUploadBridge />);
        fireEvent.paste(window, {
            clipboardData: {
                getData: () => '<xml></xml>',
            },
        });

        expect(mockDashboard.setActiveTab).toHaveBeenCalledWith(DBOT_TABS.BOT_BUILDER);
        expect(mockLoadModal.setActiveTabIndex).toHaveBeenCalledWith(1);
        expect(mockLoadModal.toggleTourLoadModal).toHaveBeenCalledWith(true);
        const [file, dropEvent] = mockLoadModal.handleLocalFile.mock.calls[0];
        expect(file.name).toBe('uploaded-strategy.xml');
        expect(file.type).toBe('application/xml');
        expect(dropEvent).toBeNull();
    });

    it('shows a page-wide drop target and imports a dropped XML file', () => {
        render(<XmlUploadBridge />);
        const file = new File(['<xml></xml>'], 'strategy.xml', { type: 'application/xml' });

        fireEvent.dragOver(window, { dataTransfer: { types: ['Files'] } });
        expect(screen.getByRole('status')).toHaveTextContent('Drop your XML file to upload it');

        fireEvent.drop(window, { dataTransfer: { files: [file], types: ['Files'] } });

        expect(mockLoadModal.handleLocalFile).toHaveBeenCalledWith(file, expect.objectContaining({ type: 'drop' }));
        expect(mockLoadModal.toggleTourLoadModal).toHaveBeenCalledWith(true);
    });

    it('ignores pasted text that is not Blockly XML', () => {
        render(<XmlUploadBridge />);
        fireEvent.paste(window, {
            clipboardData: {
                getData: () => 'ordinary clipboard text',
            },
        });

        expect(mockLoadModal.handleLocalFile).not.toHaveBeenCalled();
    });

    it('shows an error notification when the dropped file is not XML', () => {
        mockLoadModal.handleLocalFile.mockReturnValueOnce(false);
        render(<XmlUploadBridge />);

        fireEvent.drop(window, {
            dataTransfer: {
                files: [new File(['not xml'], 'strategy.txt', { type: 'text/plain' })],
                types: ['Files'],
            },
        });

        expect(botNotification).toHaveBeenCalledWith('Unsupported XML file', undefined, {
            className: 'error-toast',
        });
    });
});
