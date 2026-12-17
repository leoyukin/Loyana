export default function NotFoundScreen({ pathname, onGoHome }) {
    return (
        <div className="page-center not-found-page">
            <div className="tui-modal not-found-card">
                <div className="not-found-code">404</div>
                <div className="not-found-title">signal_lost · not found</div>
                <p className="not-found-text">
                    <code className="not-found-path">{pathname}</code>
                </p>
                <div className="not-found-actions">
                    <button type="button" className="enter-btn" onClick={onGoHome}>
                        [return to loyana]
                    </button>
                </div>
            </div>
        </div>
    );
}
