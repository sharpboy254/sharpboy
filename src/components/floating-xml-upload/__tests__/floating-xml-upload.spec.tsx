import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import FloatingXmlUpload from '../floating-xml-upload';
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
jest.mock('@deriv/quill-icons/LabelPaired', () => ({
    LabelPairedFolderOpenMdRegularIcon: () => null,
}));
jest.mock('@/components/shared_ui/button', () => {
    const React = require('react');
    return {
        __esModule: true,
        default: ({ text, onClick, ...props }: { text: string; onClick: () => void; [key: string]: unknown }) =>
            React.createElement('button', { onClick, 'aria-label': props['aria-label'] }, text),
    };
});

const mockDashboard = {
    setActiveTab: jest.fn(),
};

const mockLoadModal = {
    is_load_modal_open: false,
    setActiveTabIndex: jest.fn(),
    toggleTourLoadModal: jest.fn(),
    handleLocalFile: jest.fn(() => true),
};

describe('FloatingXmlUpload', () => {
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

    it('opens the local strategy import when a file is selected', () => {
        render(<FloatingXmlUpload />);
        const file = new File(['<xml></xml>'], 'strategy.xml', { type: 'application/xml' });

        fireEvent.change(screen.getByTestId('floating-xml-upload-input'), {
            target: { files: [file] },
        });

        expect(mockDashboard.setActiveTab).toHaveBeenCalledWith(DBOT_TABS.BOT_BUILDER);
        expect(mockLoadModal.setActiveTabIndex).toHaveBeenCalledWith(1);
        expect(mockLoadModal.toggleTourLoadModal).toHaveBeenCalledWith(true);
        expect(mockLoadModal.handleLocalFile).toHaveBeenCalledWith(file, null);
    });

    it('shows a page-wide drop target and imports a dropped XML file', () => {
        render(<FloatingXmlUpload />);
        const file = new File(['<xml></xml>'], 'strategy.xml', { type: 'application/xml' });

        fireEvent.dragOver(window, { dataTransfer: { types: ['Files'] } });
        expect(screen.getByRole('status')).toHaveTextContent('Drop your XML file to upload it');

        fireEvent.drop(window, { dataTransfer: { files: [file], types: ['Files'] } });

        expect(mockLoadModal.handleLocalFile).toHaveBeenCalledWith(file, expect.objectContaining({ type: 'drop' }));
        expect(mockLoadModal.toggleTourLoadModal).toHaveBeenCalledWith(true);
    });

    it('shows an error notification when the dropped file is not XML', () => {
        mockLoadModal.handleLocalFile.mockReturnValueOnce(false);
        render(<FloatingXmlUpload />);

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
