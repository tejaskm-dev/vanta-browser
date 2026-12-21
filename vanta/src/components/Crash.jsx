// When a window's page fails, say so the way a desktop does, instead of
// leaving a black window.
import { Component } from 'react';

export class CrashGuard extends Component {
  constructor(props) { super(props); this.state = { error: null, open: false }; }
  static getDerivedStateFromError(error) { return { error }; }
  componentDidCatch(error, info) { console.error('[vanta] window crashed', error, info?.componentStack); }
  render() {
    const { error, open } = this.state;
    if (!error) return this.props.children;
    return (
      <div className="crash" role="alert">
        <b>{this.props.name || 'VANTA'} quit unexpectedly</b>
        <span>Reopen it to carry on. Nothing on your disk was changed.</span>
        <div className="crash-act">
          <button type="button" className="f-btn suggested" onClick={() => location.reload()}>Reopen</button>
          <button type="button" className="f-btn" onClick={() => this.setState({ open: !open })}>{open ? 'Hide details' : 'Details'}</button>
        </div>
        {open && <pre>{String(error?.stack || error)}</pre>}
      </div>
    );
  }
}
