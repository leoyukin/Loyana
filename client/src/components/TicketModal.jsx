import { useState } from 'react';

export default function TicketModal({ isOpen, onClose, onSubmitTicket }) {
    const [subject, setSubject] = useState('');
    const [description, setDescription] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState('');

    if (!isOpen) return null;

    async function handleSubmit(e) {
        e.preventDefault();
        setError('');
        setSubmitting(true);
        try {
            await onSubmitTicket({ subject, description });
            setSubject('');
            setDescription('');
            onClose();
        } catch (err) {
            setError(err.message || 'Failed to submit bug report');
        } finally {
            setSubmitting(false);
        }
    }

    return (
        <div className="modal-backdrop" onClick={onClose}>
            <form
                className="tui-modal"
                onClick={(e) => e.stopPropagation()}
                onSubmit={handleSubmit}
            >
                <div className="tui-pane-header">
                    <span className="tui-pane-title">// report_bug_ticket</span>
                    <button
                        type="button"
                        className="tui-close-btn"
                        onClick={onClose}
                        title="Close"
                    >
                        [x]
                    </button>
                </div>

                <div className="tui-modal-body">
                    <div className="field-group">
                        <label className="field-label">subject (max 100 chars)</label>
                        <input
                            type="text"
                            className="retro-input"
                            maxLength={100}
                            placeholder="e.g. stream audio muted after refresh"
                            value={subject}
                            onChange={(e) => setSubject(e.target.value)}
                            required
                        />
                    </div>

                    <div className="field-group">
                        <label className="field-label">description (steps to reproduce)</label>
                        <textarea
                            className="retro-input modal-bio-textarea"
                            rows={4}
                            maxLength={1000}
                            placeholder="describe what happened and what you expected..."
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            required
                        />
                    </div>

                    {error && <div className="error-banner">[! ERROR]: {error}</div>}

                    <div className="modal-footer">
                        <button type="button" className="switch-mode-btn" onClick={onClose}>
                            [cancel]
                        </button>
                        <button type="submit" className="enter-btn" disabled={submitting}>
                            {submitting ? 'sending...' : '[submit ticket]'}
                        </button>
                    </div>
                </div>
            </form>
        </div>
    );
}
