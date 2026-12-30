import { Component } from 'react'

// Catches render errors in a page so the whole app never goes to a blank screen.
export default class ErrorBoundary extends Component {
  constructor(p) { super(p); this.state = { err: null } }
  static getDerivedStateFromError(err) { return { err } }
  componentDidUpdate(prev) { if (prev.routeKey !== this.props.routeKey && this.state.err) this.setState({ err: null }) }
  render() {
    if (this.state.err) {
      return (
        <div className="card empty">
          <h3>Something went wrong on this page</h3>
          <p>This section hit an error. Try reloading, or switch to another section from the menu.</p>
          <button className="primary" style={{ marginTop: 14 }} onClick={() => location.reload()}>Reload</button>
        </div>
      )
    }
    return this.props.children
  }
}
