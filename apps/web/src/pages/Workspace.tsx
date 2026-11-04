import { Link } from 'react-router-dom';
import { BrandMark, Icon } from '../components/ui';
import { ThemeToggle } from '../components/Shell';
import { WorkspaceView } from '../workspace/WorkspaceView';

/** Free-form access to the whole personal workspace (every lab folder, capstone…). */
export default function WorkspacePage() {
  return (
    <div className="lab-page ws-theme">
      <header className="lab-top">
        <Link to="/app" aria-label="Dashboard"><BrandMark size={26} /></Link>
        <Link to="/app" style={{ fontSize: 13 }}><Icon name="back" size={14} /> Dashboard</Link>
        <span className="muted">/</span>
        <span className="title">My workspace</span>
        <div style={{ flex: 1 }} />
        <span className="muted" style={{ fontSize: 12 }}>Every lab lives in <code>labs/&lt;lab-id&gt;</code></span>
        <ThemeToggle />
      </header>
      <div style={{ minHeight: 0 }}><WorkspaceView root="" environment="dbt Lab Workspace" /></div>
    </div>
  );
}
